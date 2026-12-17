import type { SQSBatchResponse, SQSEvent } from 'aws-lambda'

import { failDeadLetteredReceipt } from '../ticket/maintenance.ts'
import { loadWorkerSecrets } from '../ticket/secrets.ts'
import { createSupabaseMaintenance } from '../ticket/supabase-maintenance.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Receives the messages the worker could not process after every retry and marks their receipts failed with an approved
 * message, so the person is not left waiting. A message that throws stays in the dead-letter queue (14 days) for a person
 * to look at; the alarm on that queue already tells the team.
 */
export async function handler(event: SQSEvent): Promise<SQSBatchResponse> {
	const secrets = await loadWorkerSecrets()
	const database = createSupabaseMaintenance({ url: secrets.supabaseUrl, serviceKey: secrets.supabaseServiceKey })
	const failures: SQSBatchResponse['batchItemFailures'] = []

	for (const record of event.Records) {
		try {
			const ticketId = (JSON.parse(record.body) as { ticketId?: unknown }).ticketId
			if (typeof ticketId !== 'string' || !UUID.test(ticketId)) throw new Error('Message has no valid ticketId')
			const outcome = await failDeadLetteredReceipt(ticketId, database)
			console.log(JSON.stringify({ event: 'dead_letter_handled', ticket_id: ticketId, outcome }))
		} catch (error) {
			console.error(JSON.stringify({ event: 'dead_letter_failed', message_id: record.messageId, error: error instanceof Error ? error.message : 'unknown' }))
			failures.push({ itemIdentifier: record.messageId })
		}
	}
	return { batchItemFailures: failures }
}
