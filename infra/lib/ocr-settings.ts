// AWS sizing of the receipt pipeline. Only the CDK stack reads it; the limits it derives from belong to the worker.
import { assertOcrPipelineConfig, MINUTE, SECOND } from '../../src/lib/config/ocr-pipeline'
import { assertOcrWorkerConfig, OCR_TIMEOUTS } from '../../workers/ocr/src/config'

// SQS redelivers a message still in flight when this expires, so it must outlast every retry of one invocation.
const VISIBILITY_TIMEOUT_FACTOR = 6

export const OCR_QUEUE = {
	visibilityTimeoutMs: OCR_TIMEOUTS.workerMs * VISIBILITY_TIMEOUT_FACTOR,
	maxReceiveCount: 3,
} as const

export const OCR_CAPACITY = {
	// Aligned with provider quotas: more workers would only turn into 429s.
	workerMaxConcurrency: 20,
	workerBatchSize: 1,
} as const

export const OCR_RECONCILE = {
	scheduleEveryMs: 5 * MINUTE,
} as const

export const OCR_SLO = {
	p95ResultMs: 30 * SECOND,
	maxQueueAgeMs: 2 * MINUTE,
} as const

/** Throws on a configuration that would redeliver live work or cut off the fallback, before anything is deployed. */
export function assertOcrConfig(): void {
	assertOcrPipelineConfig()
	assertOcrWorkerConfig()

	if (OCR_QUEUE.visibilityTimeoutMs < OCR_TIMEOUTS.workerMs * VISIBILITY_TIMEOUT_FACTOR) {
		throw new Error('Invalid OCR settings: visibilityTimeoutMs must be at least 6 × workerMs')
	}
	if (OCR_TIMEOUTS.staleAfterMs <= OCR_QUEUE.visibilityTimeoutMs) {
		throw new Error('Invalid OCR settings: staleAfterMs must exceed visibilityTimeoutMs')
	}
}
