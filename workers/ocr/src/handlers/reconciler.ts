import { reconcileReceipts } from '../ticket/maintenance.ts'
import { loadWorkerSecrets } from '../ticket/secrets.ts'
import { createSqsQueue } from '../ticket/sqs-queue.ts'
import { createSupabaseMaintenance } from '../ticket/supabase-maintenance.ts'

/** Runs every few minutes from EventBridge Scheduler: re-sends stuck receipts, resumes paused ones, closes abandoned uploads. */
export async function handler(): Promise<void> {
	const queueUrl = process.env.QUEUE_URL
	if (!queueUrl) throw new Error('QUEUE_URL is not set')
	const secrets = await loadWorkerSecrets()

	const summary = await reconcileReceipts({
		database: createSupabaseMaintenance({ url: secrets.supabaseUrl, serviceKey: secrets.supabaseServiceKey }),
		queue: createSqsQueue(queueUrl),
	})
	console.log(JSON.stringify({ event: 'reconciled', ...summary }))
}
