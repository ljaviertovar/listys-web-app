/**
 * Single source of configuration for the asynchronous receipt-reading pipeline (S3 → SQS → Lambda).
 *
 * It lives in `_shared` because it has to be importable without dependencies by every runtime that reads receipts:
 * Next.js (through `src/lib/config`), Deno Edge Functions, the Lambda worker and the CDK stack that sizes the queue.
 *
 * The synchronous path still reads `ocr-policy.ts` and `src/lib/config/limits.ts`; those move here when it is retired.
 * Starting values are to be tuned with the golden-set evals and the load test, not trusted as measured.
 */

const SECOND = 1_000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const MB = 1024 * 1024

export type OcrPageRole = 'full' | 'start' | 'middle' | 'end'
export type OcrProviderName = 'gemini' | 'openai'
export type OcrFallbackReason = 'timeout' | 'rate_limited' | 'server_error' | 'invalid_output'
export type OcrRolloutMode = 'off' | 'shadow' | 'on'

// One receipt per ticket; the position of a photo, not its content, decides which part of the receipt it shows.
export const OCR_PAGES = {
  max: 3,
  rolesByCount: {
    1: ['full'],
    2: ['start', 'end'],
    3: ['start', 'middle', 'end'],
  },
} as const satisfies { max: number; rolesByCount: Record<number, readonly OcrPageRole[]> }

export const OCR_IMAGE = {
  maxBytes: 10 * MB,
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic'],
  // Receipts stay legible at this size, and it brings a 10 MB photo down to well under 1 MB before upload.
  resizeMaxSidePx: 2_000,
  jpegQuality: 0.8,
} as const

export const OCR_UPLOAD = {
  presignTtlMs: 5 * MINUTE,
  abandonAfterMs: 24 * HOUR,
} as const

// Each limit must leave room for the one inside it; assertOcrConfig enforces the order.
export const OCR_TIMEOUTS = {
  providerAttemptMs: 30 * SECOND,
  // Primary attempt + fallback attempt + parsing.
  pageBudgetMs: 70 * SECOND,
  // Leaves time to persist a terminal state after the page budget runs out.
  workerMs: 120 * SECOND,
  claimLeaseMs: 150 * SECOND,
  staleAfterMs: 15 * MINUTE,
} as const

// SQS redelivers a message still in flight when this expires, so it must outlast every retry of one invocation.
const VISIBILITY_TIMEOUT_FACTOR = 6

export const OCR_QUEUE = {
  visibilityTimeoutMs: OCR_TIMEOUTS.workerMs * VISIBILITY_TIMEOUT_FACTOR,
  maxReceiveCount: 3,
  retryBackoffMs: [30 * SECOND, 2 * MINUTE, 5 * MINUTE],
} as const

export const OCR_SLO = {
  p95ResultMs: 30 * SECOND,
  maxQueueAgeMs: 2 * MINUTE,
} as const

/**
 * Providers in the order they are asked. Prices are USD per million tokens and feed the budget guard: check them
 * against the provider's live pricing page before production (Gemini's figure is an introductory rate).
 */
export const OCR_PROVIDERS = [
  {
    name: 'gemini',
    model: 'gemini-3.5-flash',
    enabled: true,
    thinkingLevel: 'low',
    temperature: 0,
    maxOutputTokens: 4_000,
    imageDetail: 'high',
    estimatedInputTokensPerPage: 3_000,
    priceUsdPerMTokIn: 0.75,
    priceUsdPerMTokOut: 3.75,
  },
  {
    name: 'openai',
    model: 'gpt-4.1-mini',
    enabled: true,
    thinkingLevel: null,
    temperature: 0,
    maxOutputTokens: 4_000,
    imageDetail: 'high',
    estimatedInputTokensPerPage: 3_000,
    priceUsdPerMTokIn: 0.4,
    priceUsdPerMTokOut: 1.6,
  },
] as const satisfies readonly {
  name: OcrProviderName
  model: string
  enabled: boolean
  thinkingLevel: 'low' | null
  temperature: number
  maxOutputTokens: number
  imageDetail: 'high' | 'low'
  estimatedInputTokensPerPage: number
  priceUsdPerMTokIn: number
  priceUsdPerMTokOut: number
}[]

// Part of the idempotency key: a new prompt or schema version may read the same photo again.
export const OCR_EXTRACTOR = {
  promptVersion: 'v1',
  schemaVersion: 'v1',
} as const

export const OCR_RETRIES = {
  fallbackOn: ['timeout', 'rate_limited', 'server_error', 'invalid_output'],
  // SQS owns retries; a provider SDK retrying on its own would pay for the same page twice.
  providerInlineRetries: 0,
  qualityRetries: 1,
  userManualRetries: 3,
} as const satisfies { fallbackOn: readonly OcrFallbackReason[]; [key: string]: unknown }

export const OCR_CIRCUIT_BREAKER = {
  failureThreshold: 5,
  cooldownMs: 1 * MINUTE,
} as const

export const OCR_CAPACITY = {
  // Aligned with provider quotas: more workers would only turn into 429s.
  workerMaxConcurrency: 20,
  workerBatchSize: 1,
  pageParallelism: OCR_PAGES.max,
} as const

export const OCR_VALIDATION = {
  totalToleranceAbs: 0.02,
  totalToleranceRatio: 0.01,
  maxDateAgeDays: 365,
  // Covers a receipt read in a time zone that is already a day ahead.
  allowFutureDays: 1,
  minConfidence: 0.7,
  mergeOverlapWindowLines: 5,
  maxItemsPerTicket: 200,
} as const

export const OCR_BUDGET = {
  ticketsPerUserPerDay: 20,
  globalMonthlyUsd: 10,
  alertThresholds: [0.5, 0.8, 1],
} as const

export const OCR_RECONCILE = {
  scheduleEveryMs: 5 * MINUTE,
  maxRequeuePerRun: 100,
} as const

export const OCR_ROLLOUT = {
  mode: 'off',
  percent: 0,
} as const satisfies { mode: OcrRolloutMode; percent: number }

/** Highest USD a single page can cost with a provider, reserved before calling it so concurrent reads never overspend. */
export function worstCasePageCostUsd(provider: (typeof OCR_PROVIDERS)[number]): number {
  return (
    (provider.estimatedInputTokensPerPage * provider.priceUsdPerMTokIn +
      provider.maxOutputTokens * provider.priceUsdPerMTokOut) /
    1_000_000
  )
}

/** Throws on a configuration that would make the pipeline redeliver live work or cut off its own fallback. */
export function assertOcrConfig(): void {
  const problems: string[] = []
  const t = OCR_TIMEOUTS
  const enabled = OCR_PROVIDERS.filter(provider => provider.enabled)

  if (enabled.length === 0) problems.push('at least one provider must be enabled')
  if (t.providerAttemptMs * enabled.length > t.pageBudgetMs) problems.push('pageBudgetMs must fit one attempt per enabled provider')
  if (t.pageBudgetMs >= t.workerMs) problems.push('workerMs must exceed pageBudgetMs')
  if (t.claimLeaseMs <= t.workerMs) problems.push('claimLeaseMs must exceed workerMs')
  if (OCR_QUEUE.visibilityTimeoutMs < t.workerMs * VISIBILITY_TIMEOUT_FACTOR) problems.push('visibilityTimeoutMs must be at least 6 × workerMs')
  if (t.staleAfterMs <= OCR_QUEUE.visibilityTimeoutMs) problems.push('staleAfterMs must exceed visibilityTimeoutMs')
  if (OCR_RETRIES.providerInlineRetries !== 0) problems.push('providerInlineRetries must stay 0: SQS owns retries')
  if (OCR_ROLLOUT.percent < 0 || OCR_ROLLOUT.percent > 100) problems.push('rollout percent must be between 0 and 100')
  for (const [count, roles] of Object.entries(OCR_PAGES.rolesByCount)) {
    if (roles.length !== Number(count)) problems.push(`rolesByCount[${count}] must list ${count} roles`)
  }
  if (Object.keys(OCR_PAGES.rolesByCount).length !== OCR_PAGES.max) problems.push('rolesByCount must cover 1..max pages')

  if (problems.length) throw new Error(`Invalid OCR configuration: ${problems.join('; ')}`)
}
