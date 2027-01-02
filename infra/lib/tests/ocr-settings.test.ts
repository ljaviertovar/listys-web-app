// Protects: SQS never redelivers a receipt that a worker is still reading (the idempotency guarantee).
import { describe, expect, it } from 'vitest'

import { OCR_TIMEOUTS } from '../../../workers/ocr/src/config'
import { assertOcrConfig, OCR_QUEUE } from '../ocr-settings'

describe('OCR settings', () => {
	it('keeps the queue and worker timeouts consistent', () => {
		expect(() => assertOcrConfig()).not.toThrow()
		expect(OCR_QUEUE.visibilityTimeoutMs).toBeGreaterThanOrEqual(OCR_TIMEOUTS.workerMs * 6)
	})
})
