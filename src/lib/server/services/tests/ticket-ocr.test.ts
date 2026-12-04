import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSupabaseMock } from '@/test/helpers'
import { OCR_BUSY_MESSAGE, OCR_MODELS, OCR_REQUEST_TIMEOUT_MS, OCR_STALE_AFTER_MS, OCR_TIMEOUT_MESSAGE, OCR_UNAVAILABLE_MESSAGE } from '@/lib/config/ocr-policy'
import { expireTicketReads, requestTicketOcr } from '../ticket-ocr'

vi.mock('@/lib/config/ocr', () => ({ getOCRFunctionURL: () => 'https://functions.test/ocr' }))

const START = '2026-11-20T12:00:00.000Z'
const geminiAnswer = { candidates: [{ content: { parts: [{ text: JSON.stringify({ items: [{ name: 'Apples', quantity: 1, unit: 'unit', price: 2 }] }) }] } }] }

function setup() {
  const { supabase, fromMocks } = createSupabaseMock({ tables: { tickets: { data: { store_name: 'Market', purchase_date_by_user: false, ocr_attempts: 0 }, error: null } } })
  return { supabase: supabase as unknown as Parameters<typeof requestTicketOcr>[0], tickets: fromMocks.tickets }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('bounded receipt reading', () => {
  it('aborts an unresponsive server and persists a safe failed state for this attempt only', async () => {
    vi.useFakeTimers()
    vi.stubEnv('GEMINI_API_KEY', 'test-key')
    const { supabase, tickets } = setup()
    let signal: AbortSignal | undefined
    vi.stubGlobal('fetch', vi.fn((_url, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
      signal = init.signal as AbortSignal
      signal.addEventListener('abort', () => reject(new DOMException('private provider failure', 'AbortError')))
    })))
    const request = requestTicketOcr(supabase, 'user-1', 'ticket-1', ['https://signed.test'], START)
    const result = expect(request).rejects.toMatchObject({ status: 503, message: OCR_TIMEOUT_MESSAGE })
    await vi.advanceTimersByTimeAsync(OCR_REQUEST_TIMEOUT_MS)
    await result
    expect(signal?.aborted).toBe(true)
    expect(tickets.update).toHaveBeenCalledWith({ ocr_status: 'failed', ocr_error: OCR_TIMEOUT_MESSAGE })
    expect(tickets.eq).toHaveBeenCalledWith('user_id', 'user-1')
    expect(tickets.eq).toHaveBeenCalledWith('processed_at', START)
    expect(tickets.in).toHaveBeenCalledWith('ocr_status', ['pending', 'processing'])
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each(['network', 'rejected'])('does not expose provider errors on a %s failure', async kind => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key')
    const { supabase, tickets } = setup()
    const fetchMock = kind === 'network'
      ? vi.fn().mockRejectedValue(new Error('secret-bearing provider URL'))
      : vi.fn().mockResolvedValue(new Response('private upstream error', { status: 503 }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(requestTicketOcr(supabase, 'user-1', 'ticket-1', ['https://signed.test'], START))
      .rejects.toMatchObject({ status: 503, message: OCR_UNAVAILABLE_MESSAGE })
    expect(tickets.update).toHaveBeenCalledWith({ ocr_status: 'failed', ocr_error: OCR_UNAVAILABLE_MESSAGE })
  })

  it('returns a safe rate limit message when the provider remains busy', async () => {
    vi.useFakeTimers()
    vi.stubEnv('GEMINI_API_KEY', 'test-key')
    const { supabase, tickets } = setup()
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('image', { headers: { 'content-type': 'image/jpeg' } }))
      .mockResolvedValue(new Response('private upstream error', { status: 429 }))
    vi.stubGlobal('fetch', fetchMock)

    const request = requestTicketOcr(supabase, 'user-1', 'ticket-1', ['https://signed.test'], START)
    const failure = expect(request).rejects.toMatchObject({ status: 429, message: OCR_BUSY_MESSAGE })
    await vi.advanceTimersByTimeAsync(1500)
    await failure

    // Image, primary model once, fallback model and its single retry.
    expect(fetchMock).toHaveBeenCalledTimes(4)
    expect(fetchMock.mock.calls.slice(1).map(([url]) => String(url).match(/models\/([^:]+)/)?.[1]))
      .toEqual([OCR_MODELS[0].name, OCR_MODELS[1].name, OCR_MODELS[1].name])
    expect(tickets.update).toHaveBeenCalledWith({ ocr_status: 'failed', ocr_error: OCR_BUSY_MESSAGE })
  })

  it('falls back to the next model when the primary is overloaded, with low thinking and the key out of the URL', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key')
    const { supabase, tickets } = setup()
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('image', { headers: { 'content-type': 'image/jpeg' } }))
      .mockResolvedValueOnce(new Response('high demand', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(geminiAnswer)))
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    await requestTicketOcr(supabase, 'user-1', 'ticket-1', ['https://signed.test'], START)

    const [, [primaryUrl], [fallbackUrl, fallbackInit]] = fetchMock.mock.calls
    expect(primaryUrl).toContain(`models/${OCR_MODELS[0].name}:`)
    expect(fallbackUrl).toContain(`models/${OCR_MODELS[1].name}:`)
    expect(String(fallbackUrl)).not.toContain('test-key')
    expect(fallbackInit.headers).toMatchObject({ 'x-goog-api-key': 'test-key' })
    expect(JSON.parse(fallbackInit.body).generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'low' })
    expect(tickets.update).toHaveBeenCalledWith(expect.objectContaining({ ocr_status: 'completed' }))
  })

  it('falls back when the primary does not answer within its budget, inside the request deadline', async () => {
    vi.useFakeTimers()
    vi.stubEnv('GEMINI_API_KEY', 'test-key')
    const { supabase, tickets } = setup()
    let primarySignal: AbortSignal | undefined
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('image', { headers: { 'content-type': 'image/jpeg' } }))
      .mockImplementationOnce((_url, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
        primarySignal = init.signal as AbortSignal
        primarySignal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      }))
      .mockResolvedValueOnce(new Response(JSON.stringify(geminiAnswer)))
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    const request = requestTicketOcr(supabase, 'user-1', 'ticket-1', ['https://signed.test'], START)
    await vi.advanceTimersByTimeAsync(OCR_MODELS[0].budgetMs)
    await request

    expect(OCR_MODELS[0].budgetMs).toBeLessThan(OCR_REQUEST_TIMEOUT_MS)
    expect(primarySignal?.aborted).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(tickets.update).toHaveBeenCalledWith(expect.objectContaining({ ocr_status: 'completed' }))
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not fall back on an answer another model would also reject', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubEnv('GEMINI_API_KEY', 'test-key')
    const { supabase } = setup()
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('image', { headers: { 'content-type': 'image/jpeg' } }))
      .mockResolvedValue(new Response('bad request', { status: 400 }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(requestTicketOcr(supabase, 'user-1', 'ticket-1', ['https://signed.test'], START))
      .rejects.toMatchObject({ status: 503, message: OCR_UNAVAILABLE_MESSAGE })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('leaves a successful read untouched and releases its deadline', async () => {
    vi.useFakeTimers()
    vi.stubEnv('GEMINI_API_KEY', 'test-key')
    const { supabase, tickets } = setup()
    const geminiResponse = { candidates: [{ content: { parts: [{ text: JSON.stringify({ items: [{ name: 'Apples', quantity: 1, unit: 'unit', price: 2 }] }) }] } }] }
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response('image', { headers: { 'content-type': 'image/jpeg' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify(geminiResponse))))
    await requestTicketOcr(supabase, 'user-1', 'ticket-1', ['https://signed.test'], START)
    expect(tickets.update).toHaveBeenCalledWith(expect.objectContaining({ ocr_status: 'completed' }))
    expect(tickets.update).not.toHaveBeenCalledWith(expect.objectContaining({ ocr_status: 'failed' }))
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('interrupted receipt recovery', () => {
  it('expires active owned attempts using their start time, with a legacy upload-time fallback', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(START))
    const { supabase, tickets } = setup()
    await expireTicketReads(supabase, 'user-1', 'ticket-1')
    const cutoff = new Date(Date.now() - OCR_STALE_AFTER_MS).toISOString()
    expect(tickets.eq).toHaveBeenCalledWith('user_id', 'user-1')
    expect(tickets.eq).toHaveBeenCalledWith('id', 'ticket-1')
    expect(tickets.in).toHaveBeenCalledWith('ocr_status', ['pending', 'processing'])
    expect(tickets.or).toHaveBeenCalledWith(`processed_at.lt.${cutoff},and(processed_at.is.null,created_at.lt.${cutoff})`)
    expect(tickets.update).toHaveBeenCalledWith(expect.objectContaining({ ocr_status: 'failed', ocr_error: OCR_TIMEOUT_MESSAGE }))
  })

  it('returns a safe error when the recovery write fails', async () => {
    const { supabase, tickets } = setup()
    tickets._result.error = { message: 'private SQL error' }
    await expect(expireTicketReads(supabase, 'user-1')).rejects.toMatchObject({ status: 503, message: 'Unable to check receipt progress. Please try again.' })
  })
})
