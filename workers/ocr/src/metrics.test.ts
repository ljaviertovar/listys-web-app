// Protects: the alarms and the dashboard reading the right numbers (needs-review rate, fallback rate, cost, time to result), and a metric line never carrying receipt data.
import { describe, expect, it } from 'vitest'

import { buildMetricRecord, receiptMetrics } from './metrics.ts'

const read = { pages: 3, pagesWithFallback: 1, costUsd: 0.0123456789 }

describe('receiptMetrics', () => {
	it('counts one result per receipt and adds the time to result, the pages that fell back and the cost', () => {
		const metrics = receiptMetrics({ outcome: 'needs_review', sinceQueuedMs: 4_200.4, read })

		expect(metrics.ReceiptsNeedsReview.value).toBe(1)
		expect(metrics.ReceiptsCompleted.value + metrics.ReceiptsFailed.value + metrics.ReceiptsPaused.value + metrics.ReceiptsRetried.value).toBe(0)
		expect(metrics.TimeToResultMs).toEqual({ value: 4_200, unit: 'Milliseconds' })
		expect(metrics.PagesRead.value).toBe(3)
		expect(metrics.PagesWithFallback.value).toBe(1)
		expect(metrics.ReceiptCostUsd.value).toBe(0.012346)
	})

	it('leaves the time to result out of a retry, a pause and a skipped duplicate so they do not skew it', () => {
		for (const outcome of ['retry', 'paused', 'skipped'] as const) {
			expect(receiptMetrics({ outcome, sinceQueuedMs: 9_000, read: null }).TimeToResultMs).toBeUndefined()
		}
	})
})

describe('buildMetricRecord', () => {
	it('is an Embedded Metric Format line whose values sit next to their declaration', () => {
		const record = buildMetricRecord(receiptMetrics({ outcome: 'completed', sinceQueuedMs: 1_000, read: null }), { now: 1_700_000_000_000, properties: { ticket_id: 'abc' } })
		const declared = (record._aws as { CloudWatchMetrics: { Namespace: string; Dimensions: string[][]; Metrics: { Name: string }[] }[] }).CloudWatchMetrics[0]

		expect(declared.Namespace).toBe('Listys/Ocr')
		expect(declared.Dimensions).toEqual([[]])
		for (const { Name } of declared.Metrics) expect(typeof record[Name]).toBe('number')
		expect(record.ticket_id).toBe('abc')
	})

	it('adds a per-model view next to the aggregate one the alarms use', () => {
		const record = buildMetricRecord({ CircuitOpened: { value: 1, unit: 'Count' } }, { dimensions: { Model: 'gemini-x' } })

		expect((record._aws as { CloudWatchMetrics: { Dimensions: string[][] }[] }).CloudWatchMetrics[0].Dimensions).toEqual([[], ['Model']])
		expect(record.Model).toBe('gemini-x')
	})
})
