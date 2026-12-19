// The two jobs that keep receipts from being lost: the dead-letter consumer closes what the worker could not read, and
// the reconciler re-sends what got stuck. Both only move a receipt to a state it can already be in; neither deletes
// anything, and both are safe to repeat because the worker claims a receipt only when it is queued or its lease expired.

import { OCR_BUDGET, OCR_PAGES, OCR_UPLOAD } from '../../../../src/lib/config/ocr-pipeline.ts'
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
	/** Receipts left in `pending_upload` since before `olderThan`, with the stored photos they own. */
	findAbandonedUploads(olderThan: Date, limit: number): Promise<AbandonedUpload[]>
	/** Deletes the receipt row (its page rows go with it). `false` when it was no longer in `pending_upload`. */
	deleteAbandonedReceipt(ticketId: string): Promise<boolean>
}

export interface AbandonedUpload {
	ticketId: string
	storageKeys: string[]
}

export interface PhotoDeleter {
	/** Deletes the objects; a key that is already gone is not an error. */
	deleteAll(storageKeys: string[]): Promise<void>
}

export interface ReadQueue {
	send(ticketId: string): Promise<void>
}

// Shown to the person; free of provider names and internal detail.
export const DEAD_LETTER_MESSAGE = 'We could not read this receipt after several tries. Try again later.'

export async function failDeadLetteredReceipt(ticketId: string, database: MaintenanceDatabase): Promise<'failed' | 'already_final'> {
	const changed = await database.failReceipt(ticketId, DEAD_LETTER_MESSAGE)
	// A reservation nobody settles would stay held against the monthly budget forever.
	for (const attemptKey of await database.unsettledAttempts(ticketId)) await database.settleBudget(ticketId, attemptKey)
	return changed ? 'failed' : 'already_final'
}

export interface ReconcileSummary {
	abandonedUploads: number
	cleanupFailures: number
	requeuedStuck: number
	resumedPaused: number
	sendFailures: number
	/** Share of this month's budget already spent or reserved, 0 to 100. */
	budgetUsedPercent: number
}

export async function reconcileReceipts(deps: { database: MaintenanceDatabase; queue: ReadQueue; photos: PhotoDeleter; now?: () => Date }): Promise<ReconcileSummary> {
	const { database, queue, photos } = deps
	const now = deps.now?.() ?? new Date()
	const summary: ReconcileSummary = { abandonedUploads: 0, cleanupFailures: 0, requeuedStuck: 0, resumedPaused: 0, sendFailures: 0, budgetUsedPercent: 0 }
	let remaining: number = OCR_PROCESSING.maxRequeuePerRun

	// The photos go first: if S3 fails the receipt stays and the next run tries again, so a photo never outlives its receipt.
	// The card warned the person 48 hours earlier (`OCR_UPLOAD.warnAfterMs`).
	for (const upload of await database.findAbandonedUploads(new Date(now.getTime() - OCR_UPLOAD.abandonAfterMs), OCR_PROCESSING.maxCleanupPerRun)) {
		try {
			await photos.deleteAll(upload.storageKeys)
			if (await database.deleteAbandonedReceipt(upload.ticketId)) summary.abandonedUploads++
		} catch {
			summary.cleanupFailures++
		}
	}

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
	summary.budgetUsedPercent = Math.min(100, Math.max(0, Math.round((1 - room / OCR_BUDGET.globalMonthlyUsd) * 1000) / 10))
	const fits = Math.min(remaining, Math.floor(room / worstCaseTicketUsd(OCR_PAGES.max)))
	if (fits > 0) {
		for (const ticketId of await database.findPaused(fits)) {
			if (!(await database.resume(ticketId))) continue
			if (await send(ticketId)) summary.resumedPaused++
		}
	}

	return summary
}
