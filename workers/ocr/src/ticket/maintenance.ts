// The two jobs that keep receipts from being lost: the dead-letter consumer closes what the worker could not read, and
// the reconciler re-sends what got stuck. Both only move a receipt to a state it can already be in; neither deletes
// anything, and both are safe to repeat because the worker claims a receipt only when it is queued or its lease expired.

import { OCR_PAGES, OCR_UPLOAD } from '../../../../src/lib/config/ocr-pipeline.ts'
import { OCR_PROCESSING, OCR_TIMEOUTS } from '../config.ts'
import { worstCaseTicketUsd } from './process-ticket.ts'

export interface MaintenanceDatabase {
	/** Marks the receipt failed if it is still waiting or being read. `false` when it was already in a final state. */
	failReceipt(ticketId: string, message: string): Promise<boolean>
	/** Attempts of this receipt that reserved budget and were never settled. */
	unsettledAttempts(ticketId: string): Promise<string[]>
	settleBudget(ticketId: string, attemptKey: string): Promise<void>
	/** Receipts queued for longer than `olderThan`, or being read with an expired lease. */
	findStuck(olderThan: Date, now: Date, limit: number): Promise<string[]>
	findPaused(limit: number): Promise<string[]>
	/** Dollars of this month's budget not yet spent or reserved. */
	budgetRoomUsd(now: Date): Promise<number>
	/** Moves a paused receipt back to the queue. `false` when it was no longer paused. */
	resume(ticketId: string): Promise<boolean>
	/** Receipts whose upload was never completed. They are marked failed, not deleted. */
	failAbandonedUploads(olderThan: Date, message: string): Promise<number>
}

export interface ReadQueue {
	send(ticketId: string): Promise<void>
}

// Shown to the person; free of provider names and internal detail.
export const DEAD_LETTER_MESSAGE = 'We could not read this receipt after several tries. Try again later.'
export const ABANDONED_UPLOAD_MESSAGE = 'The photos were not uploaded. Add them again to read this receipt.'

export async function failDeadLetteredReceipt(ticketId: string, database: MaintenanceDatabase): Promise<'failed' | 'already_final'> {
	const changed = await database.failReceipt(ticketId, DEAD_LETTER_MESSAGE)
	// A reservation nobody settles would stay held against the monthly budget forever.
	for (const attemptKey of await database.unsettledAttempts(ticketId)) await database.settleBudget(ticketId, attemptKey)
	return changed ? 'failed' : 'already_final'
}

export interface ReconcileSummary {
	abandonedUploads: number
	requeuedStuck: number
	resumedPaused: number
	sendFailures: number
}

export async function reconcileReceipts(deps: { database: MaintenanceDatabase; queue: ReadQueue; now?: () => Date }): Promise<ReconcileSummary> {
	const { database, queue } = deps
	const now = deps.now?.() ?? new Date()
	const summary: ReconcileSummary = { abandonedUploads: 0, requeuedStuck: 0, resumedPaused: 0, sendFailures: 0 }
	let remaining: number = OCR_PROCESSING.maxRequeuePerRun

	summary.abandonedUploads = await database.failAbandonedUploads(new Date(now.getTime() - OCR_UPLOAD.abandonAfterMs), ABANDONED_UPLOAD_MESSAGE)

	const send = async (ticketId: string): Promise<boolean> => {
		try {
			await queue.send(ticketId)
			return true
		} catch {
			// The next run tries again; one failed send must not stop the rest.
			summary.sendFailures++
			return false
		}
	}

	// A duplicate message is harmless: the worker takes a receipt only while it is queued or its lease has expired.
	for (const ticketId of await database.findStuck(new Date(now.getTime() - OCR_TIMEOUTS.staleAfterMs), now, remaining)) {
		if (await send(ticketId)) summary.requeuedStuck++
	}
	remaining -= summary.requeuedStuck

	// Paused receipts come back only while the month's budget has room for them, so they do not loop in and out of the queue.
	const room = await database.budgetRoomUsd(now)
	const fits = Math.min(remaining, Math.floor(room / worstCaseTicketUsd(OCR_PAGES.max)))
	if (fits > 0) {
		for (const ticketId of await database.findPaused(fits)) {
			if (!(await database.resume(ticketId))) continue
			if (await send(ticketId)) summary.resumedPaused++
		}
	}

	return summary
}
