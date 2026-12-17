import { SendMessageCommand, SQSClient } from '@aws-sdk/client-sqs'

import type { ReadQueue } from './maintenance.ts'

export function createSqsQueue(queueUrl: string, client = new SQSClient({})): ReadQueue {
	return {
		async send(ticketId) {
			await client.send(new SendMessageCommand({ QueueUrl: queueUrl, MessageBody: JSON.stringify({ ticketId }) }))
		},
	}
}
