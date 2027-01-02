import { ApiServiceError, ErrorCode } from '@/lib/api/http'
import { OCR_BUSY_MESSAGE, OCR_MODELS, OCR_REQUEST_TIMEOUT_MS, OCR_STALE_AFTER_MS, OCR_TIMEOUT_MESSAGE, OCR_UNAVAILABLE_MESSAGE } from '@/lib/config/ocr-policy'
import type { createAuthenticatedClient } from '@/lib/api/auth'
import { extractGeminiText, generateWithModelFallback } from '../../../../supabase/functions/_shared/ocr-outcome'
import { groupReceiptPurchases, RECEIPT_LINE_ITEM_INSTRUCTIONS } from '../../../../supabase/functions/_shared/receipt-items'
import { agreeOnPurchaseDate, parseOcrPayload, purchaseDateToStore, receiptMetadataInstructions } from '../../../../supabase/functions/_shared/receipt-store'

type Supabase = Awaited<ReturnType<typeof createAuthenticatedClient>>['supabase']

class OcrProviderError extends Error {
	constructor(readonly status: number) {
		super('Receipt reading provider request failed')
	}
}

/** During an active read, processed_at records the attempt start; terminal writes replace it with the finish time. */
export async function expireTicketReads(supabase: Supabase, userId: string, ticketId?: string) {
  const cutoff = new Date(Date.now() - OCR_STALE_AFTER_MS).toISOString()
  let query = supabase.from('tickets')
    .update({ ocr_status: 'failed', ocr_error: OCR_TIMEOUT_MESSAGE, processed_at: new Date().toISOString() })
    .eq('user_id', userId)
    .in('ocr_status', ['pending', 'processing'])
    // The receipts of the S3 pipeline are recovered by the reconciler and the lease, never by this sweep.
    .eq('image_storage', 'supabase')
    .or(`processed_at.lt.${cutoff},and(processed_at.is.null,created_at.lt.${cutoff})`)
  if (ticketId) query = query.eq('id', ticketId)
  const { error } = await query
  if (error) throw new ApiServiceError(503, ErrorCode.INTERNAL_ERROR, 'Unable to check receipt progress. Please try again.')
}

export async function requestTicketOcr(supabase: Supabase, userId: string, ticketId: string, imageUrls: string[], attemptStartedAt: string) {
  const controller = new AbortController()
  // Explicit cancellation also releases the response body if a dependency stalls after sending headers.
  const timer = setTimeout(() => controller.abort(), OCR_REQUEST_TIMEOUT_MS)
  let message = OCR_UNAVAILABLE_MESSAGE
  let status = 503
  try {
    await runGeminiTicketOcr(supabase, userId, ticketId, imageUrls, attemptStartedAt, controller.signal)
    return
  } catch (error) {
    // The person only sees an approved message; the server log keeps the cause.
    console.error('[ocr] receipt read failed', { ticketId, timedOut: controller.signal.aborted, error: error instanceof OcrProviderError ? `HTTP ${error.status}` : error instanceof Error ? `${error.name}: ${error.message}` : String(error) })
    if (controller.signal.aborted) message = OCR_TIMEOUT_MESSAGE
    else if (error instanceof OcrProviderError && error.status === 429) {
			message = OCR_BUSY_MESSAGE
			status = 429
		}
  } finally {
    clearTimeout(timer)
  }

  const { error } = await supabase.from('tickets')
    .update({ ocr_status: 'failed', ocr_error: message })
    .eq('id', ticketId)
    .eq('user_id', userId)
    .eq('processed_at', attemptStartedAt)
    .in('ocr_status', ['pending', 'processing'])
  if (error) throw new ApiServiceError(503, ErrorCode.INTERNAL_ERROR, 'Unable to save receipt progress. Please refresh and try again.')
  throw new ApiServiceError(status, ErrorCode.INTERNAL_ERROR, message)
}

async function runGeminiTicketOcr(supabase: Supabase, userId: string, ticketId: string, imageUrls: string[], attemptStartedAt: string, signal: AbortSignal) {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new Error('OCR provider is not configured')
  const { data: ticket, error: ticketError } = await supabase.from('tickets').select('store_name, purchase_date_by_user, ocr_attempts').eq('id', ticketId).eq('user_id', userId).single()
  if (ticketError || !ticket) throw new Error('Receipt not found')
  const { data: processing, error: processingError } = await supabase.from('tickets').update({ ocr_status: 'processing', ocr_attempts: (ticket.ocr_attempts ?? 0) + 1 }).eq('id', ticketId).eq('user_id', userId).eq('processed_at', attemptStartedAt).eq('ocr_status', 'pending').select('id').maybeSingle()
  if (processingError || !processing) throw new Error('Receipt attempt is no longer current')
  const results = await Promise.all(imageUrls.map(async (imageUrl, index) => {
    const prompt = `You are a strict receipt extractor. Extract every product into JSON. RULES: Never use null for quantity/unit (default to 1 and "unit").\n${RECEIPT_LINE_ITEM_INSTRUCTIONS}\nITEM SCHEMA: {"name":"string","category":"string","quantity":number,"unit":"string","price":number|null,"product_code":"string"|null,"line_type":"purchase"|"discount"|"deposit"|"return"|null}\n${receiptMetadataInstructions(index, imageUrls.length)}`
    const imageResponse = await fetch(imageUrl, { signal })
    if (!imageResponse.ok) throw new Error('Could not load receipt image')
    const bytes = new Uint8Array(await imageResponse.arrayBuffer())
    let binary = ''
    for (const byte of bytes) binary += String.fromCharCode(byte)
    const contents = [{ parts: [{ text: prompt }, { inline_data: { mime_type: imageResponse.headers.get('content-type') ?? 'image/jpeg', data: btoa(binary) } }] }]
    // The key goes in a header, never in the URL, so it cannot leak through a logged request or error.
    const response = await generateWithModelFallback(OCR_MODELS, (model, attemptSignal) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model.name}:generateContent`, {
      method: 'POST', signal: attemptSignal, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({ contents, generationConfig: { temperature: 0, response_mime_type: 'application/json', media_resolution: 'MEDIA_RESOLUTION_HIGH', thinkingConfig: { thinkingLevel: model.thinkingLevel } } }),
    }), { signal, onFallback: (model, reason) => console.warn('[ocr] falling back from', model.name, { ticketId, image: index + 1, reason }) })
    if (!response.ok) throw new OcrProviderError(response.status)
    const answer = extractGeminiText(await response.json())
    if ('reason' in answer) throw new Error(answer.reason)
    return parseOcrPayload(answer.text)
  }),)
  const items = results.flatMap(result => result.items)
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object' && !Array.isArray(item))
    .map(item => ({
      name: typeof item.name === 'string' && item.name.trim() ? item.name : 'Unknown',
      quantity: Number(item.quantity) || 1,
      unit: typeof item.unit === 'string' && item.unit.trim() ? item.unit : 'unit',
      price: typeof item.price === 'number' && Number.isFinite(item.price) ? item.price : null,
      category: typeof item.category === 'string' ? item.category : null,
      productCode: item.product_code,
      lineType: item.line_type,
    }))
  if (!items.length) throw new Error('No receipt items were extracted')
  const rows = groupReceiptPurchases(items).map(({ name, quantity, unit, price, category }) => ({
    ticket_id: ticketId, name, quantity, unit, price, category,
  }))
  const { data: current } = await supabase.from('tickets').select('id').eq('id', ticketId).eq('user_id', userId).eq('processed_at', attemptStartedAt).eq('ocr_status', 'processing').maybeSingle()
  if (!current) throw new Error('Receipt attempt is no longer current')
  const { error: deleteError } = await supabase.from('ticket_items').delete().eq('ticket_id', ticketId)
  if (deleteError) throw deleteError
  const { error: insertError } = await supabase.from('ticket_items').insert(rows)
  if (insertError) throw insertError
  const date = purchaseDateToStore(agreeOnPurchaseDate(results.map(result => result.purchaseDate)), ticket?.purchase_date_by_user === true)
  const { error } = await supabase.from('tickets').update({ ocr_status: 'completed', total_items: rows.length, total_amount: results.at(-1)?.total ?? null, ocr_error: null, processed_at: new Date().toISOString(), ...(date ? { purchase_date: date } : {}), ...(!ticket.store_name && results[0]?.storeName ? { store_name: results[0].storeName } : {}) }).eq('id', ticketId).eq('user_id', userId).eq('processed_at', attemptStartedAt).eq('ocr_status', 'processing')
  if (error) throw error
}
