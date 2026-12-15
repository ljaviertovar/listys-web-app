/**
 * How the Lambda worker reads a receipt: time limits, providers, retries and validation. The CDK stack reads the
 * timeouts to size the queue. Rules shared with the app live in `src/lib/config/ocr-pipeline.ts`.
 */
import { MINUTE, OCR_PAGES, SECOND } from '../../../src/lib/config/ocr-pipeline'

export type OcrProviderName = 'gemini' | 'openai'
export type OcrFallbackReason = 'timeout' | 'rate_limited' | 'server_error' | 'invalid_output'

// Each limit must leave room for the one inside it; the assert functions enforce the order.
export const OCR_TIMEOUTS = {
	providerAttemptMs: 30 * SECOND,
	// Primary attempt + fallback attempt + parsing.
	pageBudgetMs: 70 * SECOND,
	// Leaves time to persist a terminal state after the page budget runs out.
	workerMs: 120 * SECOND,
	claimLeaseMs: 150 * SECOND,
	staleAfterMs: 15 * MINUTE,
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

/** Highest USD a single page can cost with a provider, reserved before calling it so concurrent reads never overspend. */
export function worstCasePageCostUsd(provider: (typeof OCR_PROVIDERS)[number]): number {
	return (
		(provider.estimatedInputTokensPerPage * provider.priceUsdPerMTokIn +
			provider.maxOutputTokens * provider.priceUsdPerMTokOut) /
		1_000_000
	)
}

/** Throws on a configuration that would cut off the worker's own fallback or release its claim too early. */
export function assertOcrWorkerConfig(): void {
	const problems: string[] = []
	const t = OCR_TIMEOUTS
	const enabled = OCR_PROVIDERS.filter(provider => provider.enabled)

	if (enabled.length === 0) problems.push('at least one provider must be enabled')
	if (t.providerAttemptMs * enabled.length > t.pageBudgetMs) problems.push('pageBudgetMs must fit one attempt per enabled provider')
	if (t.pageBudgetMs >= t.workerMs) problems.push('workerMs must exceed pageBudgetMs')
	if (t.claimLeaseMs <= t.workerMs) problems.push('claimLeaseMs must exceed workerMs')
	if (OCR_RETRIES.providerInlineRetries !== 0) problems.push('providerInlineRetries must stay 0: SQS owns retries')

	if (problems.length) throw new Error(`Invalid OCR worker configuration: ${problems.join('; ')}`)
}
