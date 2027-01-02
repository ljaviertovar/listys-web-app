import type { SQSBatchResponse, SQSEvent } from 'aws-lambda'

import { createPageReader } from '../router/index.ts'
import { emitMetrics, receiptMetrics } from '../metrics.ts'
import { createS3Storage } from '../ticket/s3-storage.ts'
import { loadWorkerSecrets } from '../ticket/secrets.ts'
import { createSupabaseDatabase } from '../ticket/supabase-database.ts'
import { processTicket, type ProcessDependencies, type ReadReport } from '../ticket/process-ticket.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Built once per Lambda instance so the circuit breakers remember what happened in the previous invocations.
const readPage = createPageReader({
	onCircuitOpen: model => {
		console.warn(JSON.stringify({ event: 'circuit_opened', model }))
		emitMetrics({ CircuitOpened: { value: 1, unit: 'Count' } }, { dimensions: { Model: model } })
	},
})
let dependencies: Promise<ProcessDependencies> | null = null

function loadDependencies(): Promise<ProcessDependencies> {
	dependencies ??= (async () => {
		const secrets = await loadWorkerSecrets()
		const bucket = process.env.RECEIPTS_BUCKET
		if (!bucket) throw new Error('RECEIPTS_BUCKET is not set')
		// The AI SDK's Google provider reads its key from this variable.
		process.env.GOOGLE_GENERATIVE_AI_API_KEY = secrets.geminiApiKey
		return {
			database: createSupabaseDatabase({ url: secrets.supabaseUrl, serviceKey: secrets.supabaseServiceKey }),
			storage: createS3Storage(bucket),
			readPage,
		}
	})().catch(error => {
		dependencies = null
		throw error
	})
	return dependencies
}

/**
 * One message per receipt. A message that throws is reported as failed so SQS redelivers it (up to `maxReceiveCount`, then
 * the dead-letter queue); every other outcome, including a receipt parked for budget, is acknowledged.
 */
export async function handler(event: SQSEvent): Promise<SQSBatchResponse> {
	const failures: SQSBatchResponse['batchItemFailures'] = []
	const deps = await loadDependencies()

	for (const record of event.Records) {
		const sentAt = Number(record.attributes?.SentTimestamp)
		const sinceQueuedMs = () => (Number.isFinite(sentAt) && sentAt > 0 ? Date.now() - sentAt : null)
		try {
			const ticketId = (JSON.parse(record.body) as { ticketId?: unknown }).ticketId
			// A malformed message can never succeed; it goes to the dead-letter queue after its retries.
			if (typeof ticketId !== 'string' || !UUID.test(ticketId)) throw new Error('Message has no valid ticketId')
			const reported: { read: ReadReport | null } = { read: null }
			const outcome = await processTicket(ticketId, { ...deps, report: report => { reported.read = report } })
			console.log(JSON.stringify({ event: 'ticket_processed', ticket_id: ticketId, outcome }))
			emitMetrics(receiptMetrics({ outcome, sinceQueuedMs: sinceQueuedMs(), read: reported.read }), { properties: { ticket_id: ticketId } })
		} catch (error) {
			// The error message holds no receipt data: only statuses and names.
			console.error(JSON.stringify({ event: 'ticket_failed', message_id: record.messageId, error: error instanceof Error ? error.message : 'unknown' }))
			emitMetrics(receiptMetrics({ outcome: 'retry', sinceQueuedMs: null, read: null }))
			failures.push({ itemIdentifier: record.messageId })
		}
	}
	return { batchItemFailures: failures }
}
