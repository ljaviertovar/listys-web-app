// Protects: a receipt that exhausted its retries is closed and its reserved budget released, a stuck receipt is sent to the worker again, paused receipts return only while the month's budget has room, and an abandoned upload loses its photos before its receipt, never the other way round.
import { describe, expect, it, vi } from 'vitest'

import { DEAD_LETTER_MESSAGE, failDeadLetteredReceipt, reconcileReceipts, type MaintenanceDatabase, type PhotoDeleter, type ReadQueue } from './maintenance.ts'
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
		findAbandonedUploads: vi.fn(async () => [] as { ticketId: string; storageKeys: string[] }[]),
		deleteAbandonedReceipt: vi.fn(async () => true),
		...overrides,
	} satisfies MaintenanceDatabase
	const sent: string[] = []
	const queue: ReadQueue = { send: vi.fn(async (id: string) => void sent.push(id)) }
	const photos: PhotoDeleter = { deleteAll: vi.fn(async () => undefined) }
	return { database, queue, sent, photos }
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
	it('reports how much of the month’s budget is used, which the budget alarms read', async () => {
		const half = fakeDatabase({ budgetRoomUsd: vi.fn(async () => 5) })
		expect((await reconcileReceipts({ ...half, now: () => NOW })).budgetUsedPercent).toBe(50)

		const spent = fakeDatabase({ budgetRoomUsd: vi.fn(async () => 0) })
		expect((await reconcileReceipts({ ...spent, now: () => NOW })).budgetUsedPercent).toBe(100)

		const unused = fakeDatabase()
		expect((await reconcileReceipts({ ...unused, now: () => NOW })).budgetUsedPercent).toBe(0)
	})

	it('sends stuck receipts to the worker again and keeps going when one send fails', async () => {
		const { database, queue, sent, photos } = fakeDatabase({ findStuck: vi.fn(async () => ['a', 'b', 'c']) })
		queue.send = vi.fn(async (id: string) => {
			if (id === 'b') throw new Error('SQS down')
			sent.push(id)
		})

		const summary = await reconcileReceipts({ database, queue, photos, now: () => NOW })

		expect(sent).toEqual(['a', 'c'])
		expect(summary).toMatchObject({ requeuedStuck: 2, sendFailures: 1 })
	})

	it('resumes paused receipts only as many as the remaining budget can hold', async () => {
		const perReceipt = worstCaseTicketUsd(3)
		const { database, queue, sent, photos } = fakeDatabase({
			budgetRoomUsd: vi.fn(async () => perReceipt * 2.5),
			findPaused: vi.fn(async (limit: number) => ['p1', 'p2', 'p3'].slice(0, limit)),
		})

		const summary = await reconcileReceipts({ database, queue, photos, now: () => NOW })

		expect(database.findPaused).toHaveBeenCalledWith(2)
		expect(sent).toEqual(['p1', 'p2'])
		expect(summary.resumedPaused).toBe(2)
	})

	it('does not touch paused receipts when the budget is spent', async () => {
		const { database, queue, photos } = fakeDatabase({ budgetRoomUsd: vi.fn(async () => 0) })

		await reconcileReceipts({ database, queue, photos, now: () => NOW })

		expect(database.findPaused).not.toHaveBeenCalled()
		expect(database.resume).not.toHaveBeenCalled()
	})
})

describe('abandoned uploads', () => {
	it('deletes the photos before the receipt and only asks for uploads older than 7 days', async () => {
		const order: string[] = []
		const { database, queue, photos } = fakeDatabase({
			findAbandonedUploads: vi.fn(async () => [{ ticketId: 'old', storageKeys: ['tickets/a', 'tickets/b'] }]),
			deleteAbandonedReceipt: vi.fn(async () => {
				order.push('receipt')
				return true
			}),
		})
		photos.deleteAll = vi.fn(async () => void order.push('photos'))

		const summary = await reconcileReceipts({ database, queue, photos, now: () => NOW })

		expect(order).toEqual(['photos', 'receipt'])
		expect(photos.deleteAll).toHaveBeenCalledWith(['tickets/a', 'tickets/b'])
		expect(summary.abandonedUploads).toBe(1)
		const cutoff = vi.mocked(database.findAbandonedUploads).mock.calls[0][0]
		expect(NOW.getTime() - cutoff.getTime()).toBe(7 * 24 * 60 * 60 * 1000)
	})

	it('keeps the receipt when its photos cannot be deleted, and still cleans the next one', async () => {
		const { database, queue, photos } = fakeDatabase({
			findAbandonedUploads: vi.fn(async () => [
				{ ticketId: 'broken', storageKeys: ['tickets/x'] },
				{ ticketId: 'fine', storageKeys: ['tickets/y'] },
			]),
		})
		photos.deleteAll = vi.fn(async (keys: string[]) => {
			if (keys[0] === 'tickets/x') throw new Error('S3 down')
		})

		const summary = await reconcileReceipts({ database, queue, photos, now: () => NOW })

		expect(database.deleteAbandonedReceipt).toHaveBeenCalledTimes(1)
		expect(database.deleteAbandonedReceipt).toHaveBeenCalledWith('fine')
		expect(summary).toMatchObject({ abandonedUploads: 1, cleanupFailures: 1 })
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
		await database.findAbandonedUploads(NOW, 10)
		await database.deleteAbandonedReceipt(TICKET)

		expect(urls.length).toBeGreaterThanOrEqual(7)
		for (const url of urls) expect(url).toContain('image_storage=eq.s3')
		// Deleting a receipt is only ever allowed while it is still waiting for its photos.
		expect(urls.filter(url => url.includes('pending_upload')).length).toBeGreaterThanOrEqual(2)
	})

	it('measures the room left in the month against the configured limit, not the one stored with the month', async () => {
		const fetchImpl = vi.fn(async () => new Response(JSON.stringify([{ limit_usd: 1, actual_usd: 2, reserved_usd: 1 }]), { status: 200 })) as unknown as typeof fetch
		const database = createSupabaseMaintenance({ url: 'https://example.test', serviceKey: 'key', fetchImpl })

		// A stored limit of 1 would say there is no room; the configured limit (10) leaves 7 after 2 spent and 1 reserved.
		expect(await database.budgetRoomUsd(NOW)).toBe(7)
	})

	it('rejects a ticket id that is not a UUID before building any URL', async () => {
		const fetchImpl = vi.fn() as unknown as typeof fetch
		const database = createSupabaseMaintenance({ url: 'https://example.test', serviceKey: 'key', fetchImpl })

		await expect(database.failReceipt('1; drop table tickets', 'message')).rejects.toThrow('Invalid ticket id')
		expect(fetchImpl).not.toHaveBeenCalled()
	})
})
