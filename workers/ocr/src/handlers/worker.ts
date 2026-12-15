import type { SQSEvent } from 'aws-lambda'

/**
 * Placeholder until task 5.5. It fails on purpose: a handler that returned normally would delete the message, and the
 * receipt would never be read. Failing sends it through the retries into the dead-letter queue, where it is kept.
 */
export async function handler(event: SQSEvent): Promise<never> {
	throw new Error(`OCR worker is not implemented yet (${event.Records.length} message(s) left in the queue)`)
}
