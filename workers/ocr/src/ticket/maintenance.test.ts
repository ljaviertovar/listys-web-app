// Protects: a receipt that exhausted its retries is closed and its reserved budget released, a stuck receipt is sent to the worker again, and paused receipts return only while the month's budget has room for them.
import { describe, expect, it, vi } from 'vitest'

import { DEAD_LETTER_MESSAGE, failDeadLetteredReceipt, reconcileReceipts, type MaintenanceDatabase, type ReadQueue } from './maintenance.ts'
import { createSupabaseMaintenance } from './supabase-maintenance.ts'
import { worstCaseTicketUsd } from './process-ticket.ts'

const TICKET = '11111111-1111-4111-8111-111111111111'
const NOW = new Date('2026-12-16T12:00:00Z')

function fakeDatabase(overrides: Partial<MaintenanceDatabase> = {}) {
	const database = {
		failReceipt: vi.fn(async () => true),
		unsettledAttempts: vi.fn(async () => ['k1', 'k2']),
		settleBudget: vi.fn(async () => undefined),
		findStuck: vi.fn(async () => [] as string[]),
		findPaused: vi.fn(async () => [] as string[]),
		budgetRoomUsd: vi.fn(async () => 10),
		resume: vi.fn(async () => true),
		failAbandonedUploads: vi.fn(async () => 0),
		...overrides,
	} satisfies MaintenanceDatabase
	const sent: string[] = []
	const queue: ReadQueue = { send: vi.fn(async (id: string) => void sent.push(id)) }
	return { database, queue, sent }
}

describe('failDeadLetteredReceipt', () => {
	it('closes the receipt with the approved message and releases every unsettled reservation', async () => {
		const { database } = fakeDatabase()

		expect(await failDeadLetteredReceipt(TICKET, database)).toBe('failed')
		expect(database.failReceipt).toHaveBeenCalledWith(TICKET, DEAD_LETTER_MESSAGE)
		expect(database.settleBudget).toHaveBeenCalledTimes(2)
	})

	it('still releases the reservations when the receipt was already in a final state', async () => {
		const { database } = fakeDatabase({ failReceipt: vi.fn(async () => false) })

		expect(await failDeadLetteredReceipt(TICKET, database)).toBe('already_final')
		expect(database.settleBudget).toHaveBeenCalledTimes(2)
	})
})

describe('reconcileReceipts', () => {
	it('sends stuck receipts to the worker again and keeps going when one send fails', async () => {
		const { database, queue, sent } = fakeDatabase({ findStuck: vi.fn(async () => ['a', 'b', 'c']) })
		queue.send = vi.fn(async (id: string) => {
			if (id === 'b') throw new Error('SQS down')
			sent.push(id)
		})

		const summary = await reconcileReceipts({ database, queue, now: () => NOW })

		expect(sent).toEqual(['a', 'c'])
		expect(summary).toMatchObject({ requeuedStuck: 2, sendFailures: 1 })
	})

	it('resumes paused receipts only as many as the remaining budget can hold', async () => {
		const perReceipt = worstCaseTicketUsd(3)
		const { database, queue, sent } = fakeDatabase({
			budgetRoomUsd: vi.fn(async () => perReceipt * 2.5),
			findPaused: vi.fn(async (limit: number) => ['p1', 'p2', 'p3'].slice(0, limit)),
		})

		const summary = await reconcileReceipts({ database, queue, now: () => NOW })

		expect(database.findPaused).toHaveBeenCalledWith(2)
		expect(sent).toEqual(['p1', 'p2'])
		expect(summary.resumedPaused).toBe(2)
	})

	it('does not touch paused receipts when the budget is spent', async () => {
		const { database, queue } = fakeDatabase({ budgetRoomUsd: vi.fn(async () => 0) })

		await reconcileReceipts({ database, queue, now: () => NOW })

		expect(database.findPaused).not.toHaveBeenCalled()
		expect(database.resume).not.toHaveBeenCalled()
	})
})

describe('createSupabaseMaintenance', () => {
	it('limits every change to receipts of the new pipeline, so the old synchronous path is never touched', async () => {
		const urls: string[] = []
		const fetchImpl = vi.fn(async (url: string | URL | Request) => {
			urls.push(String(url))
			return new Response('[]', { status: 200 })
		}) as unknown as typeof fetch
		const database = createSupabaseMaintenance({ url: 'https://example.test', serviceKey: 'key', fetchImpl })

		await database.failReceipt(TICKET, 'message')
		await database.findStuck(NOW, NOW, 10)
		await database.findPaused(5)
		await database.resume(TICKET)
		await database.failAbandonedUploads(NOW, 'message')

		expect(urls.length).toBeGreaterThanOrEqual(6)
		for (const url of urls) expect(url).toContain('image_storage=eq.s3')
	})

	it('rejects a ticket id that is not a UUID before building any URL', async () => {
		const fetchImpl = vi.fn() as unknown as typeof fetch
		const database = createSupabaseMaintenance({ url: 'https://example.test', serviceKey: 'key', fetchImpl })

		await expect(database.failReceipt('1; drop table tickets', 'message')).rejects.toThrow('Invalid ticket id')
		expect(fetchImpl).not.toHaveBeenCalled()
	})
})
