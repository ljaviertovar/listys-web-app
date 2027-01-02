// CloudWatch Embedded Metric Format: one JSON line in the Lambda's log becomes metrics, with no extra call or permission.
// A line carries counts, durations and costs only; never photos, signed links or receipt text. `ticket_id` rides along as a
// plain property (not a dimension) so a metric can be traced back to its receipt in the logs.

import { OCR_METRICS } from './config.ts'

export type MetricUnit = 'Count' | 'Milliseconds' | 'Percent' | 'None'

export interface MetricValue {
	value: number
	unit: MetricUnit
}

export type MetricSet = Record<string, MetricValue>

export function buildMetricRecord(
	metrics: MetricSet,
	options: { now?: number; dimensions?: Record<string, string>; properties?: Record<string, string | number> } = {},
): Record<string, unknown> {
	const dimensions = options.dimensions ?? {}
	const dimensionNames = Object.keys(dimensions)
	return {
		_aws: {
			Timestamp: options.now ?? Date.now(),
			CloudWatchMetrics: [
				{
					Namespace: OCR_METRICS.namespace,
					// The set without dimensions is what the alarms use; the one with them is for looking at a single model.
					Dimensions: dimensionNames.length > 0 ? [[], dimensionNames] : [[]],
					Metrics: Object.entries(metrics).map(([Name, { unit }]) => ({ Name, Unit: unit })),
				},
			],
		},
		...dimensions,
		...options.properties,
		...Object.fromEntries(Object.entries(metrics).map(([name, { value }]) => [name, value])),
	}
}

export function emitMetrics(metrics: MetricSet, options?: Parameters<typeof buildMetricRecord>[1]): void {
	console.log(JSON.stringify(buildMetricRecord(metrics, options)))
}

const count = (value: number): MetricValue => ({ value, unit: 'Count' })

/** What one processed message says about the pipeline's health. */
export function receiptMetrics(input: {
	outcome: 'skipped' | 'paused' | 'completed' | 'needs_review' | 'failed' | 'retry'
	/** Milliseconds from the moment the message was queued to now. */
	sinceQueuedMs: number | null
	read: { pages: number; pagesWithFallback: number; costUsd: number } | null
}): MetricSet {
	const { outcome, sinceQueuedMs, read } = input
	const metrics: MetricSet = {
		ReceiptsCompleted: count(outcome === 'completed' ? 1 : 0),
		ReceiptsNeedsReview: count(outcome === 'needs_review' ? 1 : 0),
		ReceiptsFailed: count(outcome === 'failed' ? 1 : 0),
		ReceiptsPaused: count(outcome === 'paused' ? 1 : 0),
		ReceiptsRetried: count(outcome === 'retry' ? 1 : 0),
	}
	// Only a receipt that reached a result has a time to result; a skipped duplicate or a retry would skew it.
	if (sinceQueuedMs !== null && (outcome === 'completed' || outcome === 'needs_review' || outcome === 'failed')) {
		metrics.TimeToResultMs = { value: Math.max(0, Math.round(sinceQueuedMs)), unit: 'Milliseconds' }
	}
	if (read) {
		metrics.PagesRead = count(read.pages)
		metrics.PagesWithFallback = count(read.pagesWithFallback)
		metrics.ReceiptCostUsd = { value: Number(read.costUsd.toFixed(6)), unit: 'None' }
	}
	return metrics
}
