import type { SQSEvent } from 'aws-lambda'

/**
 * Placeholder until task 5.6. It fails on purpose so that dead-lettered messages stay in the queue instead of being
 * deleted before anything has marked their receipts as failed.
 */
export async function handler(event: SQSEvent): Promise<never> {
	throw new Error(`DLQ consumer is not implemented yet (${event.Records.length} message(s) kept)`)
}
