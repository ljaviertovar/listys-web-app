// Provider work stops first, leaving time for the web request to persist its terminal state.
export const OCR_PROCESSING_TIMEOUT_MS = 75_000
export const OCR_REQUEST_TIMEOUT_MS = 90_000
export const OCR_STALE_AFTER_MS = 3 * 60_000

/**
 * Gemini models in the order they are asked. The primary has a time budget so that, when it is overloaded or slow (it has
 * answered 503 and taken over two minutes), the fallback still has enough of the deadline to read the receipt.
 * `low` thinking keeps latency down: the default spends more tokens reasoning than writing the answer.
 */
export const OCR_MODELS = [
  { name: 'gemini-3.5-flash', thinkingLevel: 'low', budgetMs: 45_000 },
  { name: 'gemini-3.8-flash', thinkingLevel: 'low' },
] as const

export const OCR_TIMEOUT_MESSAGE = 'Reading took too long. The reading service may be busy or unavailable. Please try again in a few minutes.'
export const OCR_BUSY_MESSAGE = 'Receipt reading is handling more requests than usual. Please try again shortly.'
const OCR_LEGACY_UNAVAILABLE_MESSAGE = 'The reading service could not be reached or is temporarily unavailable. Please try again in a few minutes.'
export const OCR_UNAVAILABLE_MESSAGE = 'Receipt reading is temporarily unavailable. Please try again in a few minutes.'
export const OCR_FAILED_MESSAGE = 'We couldn’t read this receipt. Try again, or upload a clearer photo.'

/** Only approved messages cross the API boundary; historical provider errors can contain secrets. */
export function safeOcrError(error: string | null): string | null {
  if (!error) return null
  if (error === OCR_LEGACY_UNAVAILABLE_MESSAGE) return OCR_UNAVAILABLE_MESSAGE
  if (error === OCR_TIMEOUT_MESSAGE || error === OCR_BUSY_MESSAGE || error === OCR_UNAVAILABLE_MESSAGE || error === OCR_FAILED_MESSAGE) return error
  return OCR_FAILED_MESSAGE
}
