import { emitMetrics } from '../metrics.ts'
import { reconcileReceipts } from '../ticket/maintenance.ts'
import { loadWorkerSecrets } from '../ticket/secrets.ts'
import { createS3Deleter } from '../ticket/s3-storage.ts'
import { createSqsQueue } from '../ticket/sqs-queue.ts'
import { createSupabaseMaintenance } from '../ticket/supabase-maintenance.ts'

/** Runs every few minutes from EventBridge Scheduler: re-sends stuck receipts, resumes paused ones, deletes uploads abandoned for 7 days. */
export async function handler(): Promise<void> {
	const queueUrl = process.env.QUEUE_URL
	if (!queueUrl) throw new Error('QUEUE_URL is not set')
	const bucket = process.env.RECEIPTS_BUCKET
	if (!bucket) throw new Error('RECEIPTS_BUCKET is not set')
	const secrets = await loadWorkerSecrets()

	const summary = await reconcileReceipts({
		database: createSupabaseMaintenance({ url: secrets.supabaseUrl, serviceKey: secrets.supabaseServiceKey }),
		queue: createSqsQueue(queueUrl),
		photos: createS3Deleter(bucket),
	})
	console.log(JSON.stringify({ event: 'reconciled', ...summary }))
	// Measured here because only the database knows the month's total: a Lambda metric cannot add up a month.
	emitMetrics({ BudgetUsedPercent: { value: summary.budgetUsedPercent, unit: 'Percent' }, ReceiptsRequeued: { value: summary.requeuedStuck, unit: 'Count' } })
}
