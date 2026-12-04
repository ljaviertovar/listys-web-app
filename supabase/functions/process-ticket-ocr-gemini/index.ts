import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { encode as base64Encode } from 'https://deno.land/std@0.168.0/encoding/base64.ts'
import { decideOcrOutcome, extractGeminiText, generateWithModelFallback } from '../_shared/ocr-outcome.ts'
import { RECEIPT_LINE_ITEM_INSTRUCTIONS } from '../_shared/receipt-items.ts'
import { agreeOnPurchaseDate, parseOcrPayload, purchaseDateToStore, receiptMetadataInstructions } from '../_shared/receipt-store.ts'
import { OCR_MODELS, OCR_PROCESSING_TIMEOUT_MS, OCR_TIMEOUT_MESSAGE, OCR_UNAVAILABLE_MESSAGE } from '../_shared/ocr-policy.ts'

const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY')!
const SUPABASE_URL = Deno.env.get('NEXT_PUBLIC_SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

interface RequestBody {
  ticketId: string
  imageUrl?: string
  imageUrls?: string[]
}

interface ReceiptItem {
  name: string
  quantity: number
  unit: string
  price: number | null
  category: string | null
}

interface ImageResult {
  items: ReceiptItem[]
  storeName: string | null
  total: number | null
  purchaseDate: string | null
  /** Why this photo could not be read; null when it was. A photo that failed is not a photo with no items. */
  failure: string | null
}

/* --- HELPERS --- */

async function getBase64FromUrl(url: string, signal: AbortSignal): Promise<{ base64: string; mimeType: string }> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    console.error('[ERROR] Failed to fetch image:', response.status, response.statusText);
    throw new Error(`Failed to fetch image: ${response.status}`);
  }
  const blob = await response.blob();
  console.log('[DEBUG] Image blob size:', blob.size, 'bytes, type:', blob.type);
  const buffer = await blob.arrayBuffer();
  const base64 = base64Encode(new Uint8Array(buffer));
  console.log('[DEBUG] Base64 encoded, length:', base64.length);
  return {
    base64,
    mimeType: blob.type
  };
}

function toTitleCase(input: string | null): string | null {
  if (!input) return null;
  let cleaned = input.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  if (!cleaned) return null;
  // Strip leading department/aisle numbers (e.g. "27 PRODUCE" -> "PRODUCE")
  cleaned = cleaned.replace(/^\d+\s+/, '');
  if (!cleaned) return null;
  return cleaned.split(/\s+/).map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(' ');
}

/* --- PROCESAMIENTO OPTIMIZADO CON GEMINI 3 --- */

async function processImage(
  imageUrl: string,
  imageIndex: number,
  totalImages: number,
  signal: AbortSignal
): Promise<ImageResult> {
  const positionContext = totalImages > 1
    ? `Image ${imageIndex + 1}/${totalImages}. Section: ${imageIndex === 0 ? 'START' : imageIndex === totalImages - 1 ? 'END' : 'MIDDLE'}.`
    : '';

  const prompt = `You are a strict receipt extractor. Extract every product into JSON.
  RULES: Never use null for quantity/unit (default to 1 and "unit").
  ${RECEIPT_LINE_ITEM_INSTRUCTIONS}
  ITEM SCHEMA: {"name": "string", "category": "string", "quantity": number, "unit": "string", "price": number|null}
  ${positionContext}
  ${receiptMetadataInstructions(imageIndex, totalImages)}`;

  console.log(`[DEBUG] Processing image ${imageIndex + 1}/${totalImages}`);
  const { base64, mimeType } = await getBase64FromUrl(imageUrl, signal);

  console.log('[DEBUG] Sending request to Gemini API...');
  // A busy, down or slow primary model hands the photo to the fallback model; the last model is tried once more on a
  // busy answer or a dropped connection before the photo counts as failed. The key goes in a header, never in the URL.
  const ocrResponse = await generateWithModelFallback(OCR_MODELS, (model, attemptSignal) => fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model.name}:generateContent`,
    {
      method: 'POST',
      signal: attemptSignal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{
          parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: base64 } }]
        }],
        generationConfig: {
          temperature: 0,
          response_mime_type: "application/json", // Fuerza JSON puro
          media_resolution: "MEDIA_RESOLUTION_HIGH",
          thinkingConfig: { thinkingLevel: model.thinkingLevel },
        },
      }),
    }
  ), { signal, onFallback: (model, reason) => console.warn(`[WARN] Falling back from ${model.name} on image ${imageIndex + 1}:`, reason) });

  if (!ocrResponse.ok) {
    const errorText = await ocrResponse.text().catch(() => 'Unable to read error');
    console.error(`[ERROR] Gemini API error ${ocrResponse.status}:`, errorText);
    throw new Error(`Gemini Error: ${ocrResponse.status}`);
  }

  const ocrData = await ocrResponse.json();
  // An answer with no text (blocked, cut off, only reasoning) is a failure, not an empty receipt.
  const answer = extractGeminiText(ocrData);
  if ('reason' in answer) {
    console.error('[ERROR] Gemini gave no usable answer:', answer.reason);
    throw new Error(answer.reason);
  }
  const content = answer.text;

  try {
    const { items: parsed, storeName, total, purchaseDate } = parseOcrPayload(content);
    console.log('[DEBUG] JSON parsed successfully, items:', parsed.length, 'store name found:', storeName !== null);
    const mapped = (parsed as Array<Record<string, unknown> | null>).map(x => ({
      name: String(x?.name || 'Unknown'),
      category: typeof x?.category === 'string' && x.category ? x.category : null,
      quantity: isFinite(parseFloat(String(x?.quantity))) ? parseFloat(String(x?.quantity)) : 1,
      unit: x?.unit ? String(x.unit) : 'unit',
      price: typeof x?.price === 'number' ? x.price : null,
    }));
    console.log(`[DEBUG] Mapped ${mapped.length} items from image ${imageIndex + 1}`);
    return { items: mapped, storeName, total, purchaseDate, failure: null };
  } catch {
    console.error('[ERROR] Gemini answer was not valid JSON');
    return { items: [], storeName: null, total: null, purchaseDate: null, failure: 'Gemini answer was not valid JSON' };
  }
}

/* --- MERGE LOGIC --- */

function mergeItems(allItems: ReceiptItem[][]): ReceiptItem[] {
  const merged: ReceiptItem[] = [];
  const flat = allItems.flat();
  const seen = new Set();

  for (const item of flat) {
    const id = `${item.name.toLowerCase().replace(/\s/g, '')}-${item.price}`;
    if (!seen.has(id)) {
      merged.push(item);
      seen.add(id);
    }
  }
  return merged;
}

/* --- SERVIDOR --- */

serve(async (req) => {
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const signal = AbortSignal.timeout(OCR_PROCESSING_TIMEOUT_MS);
  let ticketId: string | undefined;

  try {
    const body: RequestBody = await req.json();
    ticketId = body.ticketId;
    const urls = body.imageUrls || (body.imageUrl ? [body.imageUrl] : []);

    console.log('[INFO] OCR request started - Ticket ID:', ticketId, 'Images:', urls.length);

    if (!ticketId || urls.length === 0) {
      console.error('[ERROR] Missing required data - ticketId:', ticketId, 'urls:', urls.length);
      return new Response("Missing data", { status: 400 });
    }

    const startedAt = Date.now();

    // Check current OCR attempts and enforce max limit
    console.log('[DEBUG] Fetching current ticket state...');
    const { data: ticket } = await supabase.from('tickets').select('ocr_attempts, store_name, purchase_date_by_user').eq('id', ticketId).single();
    const currentAttempts = ticket?.ocr_attempts || 0;
    const MAX_OCR_ATTEMPTS = 3;

    console.log('[DEBUG] Current ocr_attempts:', currentAttempts);

    // Check if max attempts exceeded
    if (currentAttempts >= MAX_OCR_ATTEMPTS) {
      console.error('[ERROR] Max OCR attempts exceeded:', currentAttempts, '>=', MAX_OCR_ATTEMPTS);
      await supabase.from('tickets').update({
        ocr_status: 'failed',
        ocr_error: `Maximum OCR retry attempts (${currentAttempts}/${MAX_OCR_ATTEMPTS}) exceeded. Please delete this receipt and try uploading again with a clearer image.`
      }).eq('id', ticketId);

      return new Response(
        JSON.stringify({
          error: 'Max OCR attempts exceeded',
          attempts: currentAttempts,
          max: MAX_OCR_ATTEMPTS
        }),
        { status: 429, headers: { "Content-Type": "application/json" } }
      );
    }

    // Mark as processing and increment attempts
    const { error: updateError } = await supabase.from('tickets').update({
      ocr_status: 'processing',
      ocr_attempts: currentAttempts + 1
    }).eq('id', ticketId);

    if (updateError) {
      console.error('[ERROR] Failed to update ticket to processing:', updateError);
      throw updateError;
    }
    console.log('[DEBUG] Ticket status updated to processing, attempt:', currentAttempts + 1);

    // PROCESAMIENTO EN PARALELO (Mucho más rápido)
    console.log('[INFO] Starting parallel image processing...');
    const allResults = await Promise.all(
      urls.map((url, i) => processImage(url, i, urls.length, signal).catch((e): ImageResult => {
        console.error(`[ERROR] Error en imagen ${i + 1}/${urls.length}:`, e);
        return { items: [], storeName: null, total: null, purchaseDate: null, failure: e instanceof Error ? e.message : String(e) };
      }))
    );

    signal.throwIfAborted();
    console.log('[DEBUG] All images processed. Results:', allResults.map(r => r.items.length));
    const mergedItems = mergeItems(allResults.map(r => r.items));
    // A name the ticket already has (sent by a client or read earlier) is never overwritten.
    // A date the person set stays; a new read only fills a missing or read one.
    const purchaseDate = purchaseDateToStore(agreeOnPurchaseDate(allResults.map(result => result.purchaseDate)), ticket?.purchase_date_by_user === true);
    const extractedStoreName = ticket?.store_name ? null : allResults[0]?.storeName ?? null;
    console.log('[INFO] Merged items count:', mergedItems.length);

    // Photos that failed with nothing found elsewhere is a failed read, not a receipt with no items.
    const outcome = decideOcrOutcome(allResults.map(r => ({ itemCount: r.items.length, failure: r.failure })), mergedItems.length);
    if (outcome.status === 'failed') {
      console.error('[ERROR] OCR failed with no items:', allResults.map(r => r.failure));
      await supabase.from('tickets').update({
        ocr_status: 'failed',
        ocr_error: outcome.error,
        ...(purchaseDate ? { purchase_date: purchaseDate } : {}),
        processed_at: new Date().toISOString(),
      }).eq('id', ticketId);
      return new Response(JSON.stringify({ error: outcome.error }), { status: 502, headers: { "Content-Type": "application/json" } });
    }
    if (outcome.partial) console.warn('[WARN] Some photos could not be read; the receipt may be missing lines:', allResults.map(r => r.failure));

    if (mergedItems.length > 0) {
      const rows = mergedItems.map(item => ({
        ticket_id: ticketId,
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        price: item.price,
        category: toTitleCase(item.category),
      }));
      console.log('[DEBUG] Inserting', rows.length, 'items into ticket_items...');
      const { error: insErr } = await supabase.from('ticket_items').insert(rows);
      if (insErr) {
        console.error('[ERROR] Failed to insert items:', insErr);
        throw insErr;
      }
      console.log('[DEBUG] Items inserted successfully');
    } else {
      console.log('[WARN] No items to insert');
    }

    // Actualización final
    console.log('[DEBUG] Updating ticket to completed...');
    const { error: updErr } = await supabase.from('tickets').update({
      ocr_status: 'completed',
      processed_at: new Date().toISOString(),
      total_items: mergedItems.length,
      total_amount: allResults[allResults.length - 1]?.total ?? null,
      ocr_error: null,
      ...(purchaseDate ? { purchase_date: purchaseDate } : {}),
      ...(extractedStoreName ? { store_name: extractedStoreName } : {}),
    }).eq('id', ticketId);

    if (updErr) {
      console.error('[ERROR] Failed to update ticket to completed:', updErr);
      throw updErr;
    }

    const elapsedMs = Date.now() - startedAt;
    console.log(`[SUCCESS] OCR Finalizado en ${elapsedMs}ms - Items: ${mergedItems.length}`);

    return new Response(JSON.stringify({ success: true, count: mergedItems.length }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });

  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error)
    console.error('[FATAL] Fatal Error:', error);
    if (error instanceof Error) console.error('[FATAL] Error stack:', error.stack)
    console.error('[FATAL] Error details:', message)

    if (ticketId) {
      console.log('[DEBUG] Updating ticket to failed state...');
      const { error: failError } = await supabase.from('tickets').update({
        ocr_status: 'failed',
        ocr_error: signal.aborted ? OCR_TIMEOUT_MESSAGE : OCR_UNAVAILABLE_MESSAGE,
        processed_at: new Date().toISOString(),
      }).eq('id', ticketId);

      if (failError) {
        console.error('[ERROR] Failed to update ticket to failed state:', failError);
      } else {
        console.log('[DEBUG] Ticket marked as failed');
      }
    }
    return new Response(JSON.stringify({ error: signal.aborted ? OCR_TIMEOUT_MESSAGE : OCR_UNAVAILABLE_MESSAGE }), { status: 503 });
  }
});
