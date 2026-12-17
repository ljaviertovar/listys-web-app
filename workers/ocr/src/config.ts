/**
 * How the Lambda worker reads a receipt: time limits, providers, retries and validation. The CDK stack reads the
 * timeouts to size the queue. Rules shared with the app live in `src/lib/config/ocr-pipeline.ts`.
 */
import { MINUTE, OCR_PAGES, SECOND } from '../../../src/lib/config/ocr-pipeline'

// OpenAI is left out of this iteration: its fallback key has no credit and its small model is being retired.
export type OcrProviderName = 'gemini'
export type OcrFallbackReason = 'timeout' | 'rate_limited' | 'server_error' | 'invalid_output'

// Each limit must leave room for the one inside it; the assert functions enforce the order.
export const OCR_TIMEOUTS = {
	// Every attempt on one page, whichever models it ends up trying. The router stops asking when it is spent; each model
	// has its own `attemptMs` in OCR_MODELS.
	pageBudgetMs: 70 * SECOND,
	// Leaves time to persist a terminal state after the page budget runs out.
	workerMs: 120 * SECOND,
	claimLeaseMs: 150 * SECOND,
	staleAfterMs: 15 * MINUTE,
} as const

/**
 * Models in the order they are asked for one page. The first is the primary; each next one is the fallback when the one
 * before it times out, is rate limited, fails on the server or returns invalid output. Prices are USD per million tokens
 * and feed the budget guard: check them against Google's pricing page before production.
 *
 * The order comes from reading the three test receipts with each model (`workers/ocr/evals/compare-models.ts`):
 * - Hydrogen read every field right, including `YY/MM/DD` dates the others misread, in about 9 s with low thinking.
 * - 3.5 Flash-Lite is the fast, cheap fallback (4–7 s, valid JSON) but misreads `YY/MM/DD` dates; the consolidation
 *   marks those dates for confirmation.
 * - 3.8 Flash and 3.5 Flash read well but took 25–55 s and often answered 503, so they come after the fast ones.
 * - 3.1 Flash-Lite is last: it broke the JSON of long receipts in 3 of 5 answers.
 * A 503 or 429 answers in about a second, so the slow tail still gets its turn inside the page budget when the first
 * models fail fast; after a timeout it usually does not, and SQS retries the receipt.
 */
export const OCR_MODELS = [
	{
		provider: 'gemini',
		model: 'gemini-4-hydrogen',
		enabled: true,
		attemptMs: 25 * SECOND,
		thinkingLevel: 'low',
		temperature: 0,
		maxOutputTokens: 4_000,
		estimatedInputTokensPerPage: 3_000,
		priceUsdPerMTokIn: 1.5,
		priceUsdPerMTokOut: 7.5,
	},
	{
		provider: 'gemini',
		model: 'gemini-3.5-flash-lite',
		enabled: true,
		attemptMs: 15 * SECOND,
		thinkingLevel: 'low',
		temperature: 0,
		maxOutputTokens: 4_000,
		estimatedInputTokensPerPage: 3_000,
		priceUsdPerMTokIn: 0.3,
		priceUsdPerMTokOut: 2.5,
	},
	{
		provider: 'gemini',
		model: 'gemini-3.8-flash',
		enabled: true,
		attemptMs: 30 * SECOND,
		thinkingLevel: 'low',
		temperature: 0,
		maxOutputTokens: 4_000,
		estimatedInputTokensPerPage: 3_000,
		// Half price until 2026-12-31; the standard rate is what the budget has to hold from January.
		priceUsdPerMTokIn: 1.5,
		priceUsdPerMTokOut: 7.5,
	},
	{
		provider: 'gemini',
		model: 'gemini-3.5-flash',
		enabled: true,
		attemptMs: 30 * SECOND,
		thinkingLevel: 'low',
		temperature: 0,
		maxOutputTokens: 4_000,
		estimatedInputTokensPerPage: 3_000,
		// Not on Google's pricing page; assumed equal to the other 3.x Flash models until it is confirmed.
		priceUsdPerMTokIn: 1.5,
		priceUsdPerMTokOut: 7.5,
	},
	{
		provider: 'gemini',
		model: 'gemini-3.1-flash-lite',
		enabled: true,
		attemptMs: 15 * SECOND,
		thinkingLevel: 'low',
		temperature: 0,
		maxOutputTokens: 4_000,
		estimatedInputTokensPerPage: 3_000,
		priceUsdPerMTokIn: 0.25,
		priceUsdPerMTokOut: 1.5,
	},
] as const satisfies readonly {
	provider: OcrProviderName
	model: string
	enabled: boolean
	attemptMs: number
	thinkingLevel: 'low' | null
	temperature: number
	maxOutputTokens: number
	estimatedInputTokensPerPage: number
	priceUsdPerMTokIn: number
	priceUsdPerMTokOut: number
}[]

// Part of the idempotency key: a new prompt or schema version may read the same photo again.
export const OCR_EXTRACTOR = {
	promptVersion: 'v2',
	schemaVersion: 'v1',
} as const

export const OCR_RETRIES = {
	fallbackOn: ['timeout', 'rate_limited', 'server_error', 'invalid_output'],
	// SQS owns retries; a provider SDK retrying on its own would pay for the same page twice.
	providerInlineRetries: 0,
	backoffMs: [30 * SECOND, 2 * MINUTE, 5 * MINUTE],
	qualityRetries: 1,
	userManualRetries: 3,
} as const satisfies { fallbackOn: readonly OcrFallbackReason[]; [key: string]: unknown }

export const OCR_CIRCUIT_BREAKER = {
	failureThreshold: 5,
	cooldownMs: 1 * MINUTE,
} as const

export const OCR_PROCESSING = {
	pageParallelism: OCR_PAGES.max,
	maxRequeuePerRun: 100,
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

/** Highest USD a single page can cost with a model, reserved before calling it so concurrent reads never overspend. */
export function worstCasePageCostUsd(model: (typeof OCR_MODELS)[number]): number {
	return (
		(model.estimatedInputTokensPerPage * model.priceUsdPerMTokIn +
			model.maxOutputTokens * model.priceUsdPerMTokOut) /
		1_000_000
	)
}

/** Throws on a configuration that would cut off the worker's own fallback or release its claim too early. */
export function assertOcrWorkerConfig(): void {
	const problems: string[] = []
	const t = OCR_TIMEOUTS
	const enabled = OCR_MODELS.filter(model => model.enabled)

	if (enabled.length === 0) problems.push('at least one model must be enabled')
	// Later fallbacks only run when the earlier ones fail fast, so the budget has to cover the primary and its first fallback.
	const firstTwoAttemptsMs = enabled.slice(0, 2).reduce((sum, model) => sum + model.attemptMs, 0)
	if (firstTwoAttemptsMs > t.pageBudgetMs) problems.push('pageBudgetMs must fit the primary model and its first fallback')
	if (t.pageBudgetMs >= t.workerMs) problems.push('workerMs must exceed pageBudgetMs')
	if (t.claimLeaseMs <= t.workerMs) problems.push('claimLeaseMs must exceed workerMs')
	if (OCR_RETRIES.providerInlineRetries !== 0) problems.push('providerInlineRetries must stay 0: SQS owns retries')

	if (problems.length) throw new Error(`Invalid OCR worker configuration: ${problems.join('; ')}`)
}
