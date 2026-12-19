// Reads one photo with a chain of models. One attempt per model, never in parallel, stopping when the page budget is
// spent. A failure that another model could fix (timeout, 429, 5xx, invalid output) moves on to the next model; one that
// no model could fix (bad credentials, a rejected request) ends the page.

import type { PageReading } from '../../../../supabase/functions/_shared/receipt-consolidation.ts'
import { OCR_CIRCUIT_BREAKER, OCR_MODELS, OCR_RETRIES, OCR_TIMEOUTS, type OcrFallbackReason } from '../config.ts'
import { classifyModelError, type ModelFailure } from './classify-error.ts'
import { CircuitBreaker } from './circuit-breaker.ts'
import { generateWithGoogle, type GenerateAnswer } from './google-model.ts'
import { isWithinBounds, toPageReading } from './page-schema.ts'

type ModelConfig = (typeof OCR_MODELS)[number]

export interface PageAttempt {
	model: string
	outcome: 'ok' | ModelFailure | 'circuit_open'
	latencyMs: number
	inputTokens: number
	outputTokens: number
	/** What the attempt cost at the configured prices; 0 when the model never answered. */
	costUsd: number
}

export type PageResult =
	| { ok: true; reading: PageReading; model: string; attempts: PageAttempt[] }
	| { ok: false; reason: ModelFailure | 'budget_exhausted' | 'no_model_available'; attempts: PageAttempt[] }

export interface PageReaderOptions {
	models?: readonly ModelConfig[]
	generate?: GenerateAnswer
	breaker?: CircuitBreaker
	/** Called when a model's circuit opens, so the worker can say so in its metrics. */
	onCircuitOpen?: (model: string) => void
	pageBudgetMs?: number
	now?: () => number
}

const costOf = (model: ModelConfig, inputTokens: number, outputTokens: number) =>
	(inputTokens * model.priceUsdPerMTokIn + outputTokens * model.priceUsdPerMTokOut) / 1_000_000

const canFallBack = (failure: ModelFailure): failure is OcrFallbackReason =>
	failure !== 'fatal' && (OCR_RETRIES.fallbackOn as readonly string[]).includes(failure)

/** The breaker lives for the whole Lambda instance, so build one reader and reuse it between invocations. */
export function createPageReader(options: PageReaderOptions = {}) {
	const models = options.models ?? OCR_MODELS
	const generate = options.generate ?? generateWithGoogle
	const now = options.now ?? Date.now
	const pageBudgetMs = options.pageBudgetMs ?? OCR_TIMEOUTS.pageBudgetMs
	const breaker = options.breaker ?? new CircuitBreaker({ ...OCR_CIRCUIT_BREAKER, now })

	return async function readPage(input: { prompt: string; image: Uint8Array; mediaType: string }): Promise<PageResult> {
		const startedAt = now()
		const attempts: PageAttempt[] = []
		let lastFailure: ModelFailure | null = null

		for (const model of models.filter(candidate => candidate.enabled)) {
			const remainingMs = pageBudgetMs - (now() - startedAt)
			if (remainingMs <= 0) return { ok: false, reason: 'budget_exhausted', attempts }

			if (breaker.isOpen(model.model)) {
				attempts.push({ model: model.model, outcome: 'circuit_open', latencyMs: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 })
				continue
			}

			const attemptStartedAt = now()
			try {
				const answer = await generate({
					model: model.model,
					prompt: input.prompt,
					image: input.image,
					mediaType: input.mediaType,
					signal: AbortSignal.timeout(Math.min(model.attemptMs, remainingMs)),
					thinkingLevel: model.thinkingLevel,
					temperature: model.temperature,
					maxOutputTokens: model.maxOutputTokens,
				})
				const attempt: PageAttempt = {
					model: model.model,
					outcome: 'ok',
					latencyMs: now() - attemptStartedAt,
					inputTokens: answer.inputTokens,
					outputTokens: answer.outputTokens,
					costUsd: costOf(model, answer.inputTokens, answer.outputTokens),
				}
				if (!isWithinBounds(answer.output)) {
					// The model answered and was billed, but with too many lines or a confidence outside 0..1.
					if (breaker.recordFailure(model.model)) options.onCircuitOpen?.(model.model)
					attempts.push({ ...attempt, outcome: 'invalid_output' })
					lastFailure = 'invalid_output'
					continue
				}
				breaker.recordSuccess(model.model)
				attempts.push(attempt)
				return { ok: true, reading: toPageReading(answer.output), model: model.model, attempts }
			} catch (error) {
				const failure = classifyModelError(error)
				// Credentials and rejected requests say nothing about the model's health, so they do not open its circuit.
				if (failure !== 'fatal' && breaker.recordFailure(model.model)) options.onCircuitOpen?.(model.model)
				// The provider billed the tokens of an invalid answer too, but the SDK error does not carry them: it is
				// recorded as free and the monthly reconciliation against the provider's invoice absorbs the gap.
				attempts.push({ model: model.model, outcome: failure, latencyMs: now() - attemptStartedAt, inputTokens: 0, outputTokens: 0, costUsd: 0 })
				lastFailure = failure
				if (!canFallBack(failure)) return { ok: false, reason: failure, attempts }
			}
		}

		return { ok: false, reason: lastFailure ?? 'no_model_available', attempts }
	}
}
