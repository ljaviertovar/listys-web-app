// Protects: a receipt is never read without quota and budget, a bad file or a provider outage never saves a half result, and every reserved budget is settled once the receipt reaches a final state.
import { createHash } from 'node:crypto'

import { describe, expect, it, vi } from 'vitest'

import type { PageResult } from '../router/index.ts'
import type { Claim, ReceiptDatabase, StoredPage } from './ports.ts'
import { processTicket, TransientReadError, type PageReader } from './process-ticket.ts'

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')
const TICKET = '11111111-1111-4111-8111-111111111111'

const reading = (overrides = {}) => ({
	notAReceipt: false,
	multipleReceipts: false,
	items: [{ name: 'Milk', category: 'dairy', quantity: 1, unit: 'unit', price: 4 }],
	storeName: 'Metro',
	purchaseDate: '2026-12-10',
	purchaseDateNearTimeOrTransaction: true,
	purchaseDateOrderAmbiguous: false,
	currency: 'CAD',
	subtotal: null,
	tax: null,
	discounts: null,
	total: 4,
	confidence: 0.9,
	...overrides,
})

const attempt = { model: 'm', outcome: 'ok' as const, latencyMs: 10, inputTokens: 1_000, outputTokens: 500, costUsd: 0.01 }
const okPage = (overrides = {}): PageResult => ({ ok: true, reading: reading(overrides), model: 'm', attempts: [attempt] })

function setup(options: { claim?: Claim; quota?: boolean; budget?: boolean; pages?: StoredPage[]; bytes?: Uint8Array; result?: PageResult } = {}) {
	const pages = options.pages ?? [{ pageIndex: 0, storageKey: 'tickets/a', sha256: sha(JPEG) }]
	const database = {
		claim: vi.fn(async () => options.claim ?? { claimed: true as const, attemptKey: 'key', attemptStatus: 'claimed', pageCount: pages.length }),
		consumeQuota: vi.fn(async () => options.quota ?? true),
		reserveBudget: vi.fn(async () => options.budget ?? true),
		settleBudget: vi.fn(async () => undefined),
		complete: vi.fn(async () => ({ applied: true })),
		getPages: vi.fn(async () => pages),
	} satisfies ReceiptDatabase
	const readPage = vi.fn<PageReader>(async () => options.result ?? okPage())
	const storage = { read: vi.fn(async () => options.bytes ?? JPEG) }
	return { database, readPage, storage, run: () => processTicket(TICKET, { database, storage, readPage, now: () => new Date('2026-12-16T12:00:00Z') }) }
}

describe('processTicket', () => {
	it('leaves a receipt alone when another worker holds it or it is already done', async () => {
		const held = setup({ claim: { claimed: false } })
		const done = setup({ claim: { claimed: true, attemptKey: 'key', attemptStatus: 'completed', pageCount: 1 } })

		expect(await held.run()).toBe('skipped')
		expect(await done.run()).toBe('skipped')
		expect(held.readPage).not.toHaveBeenCalled()
		expect(done.readPage).not.toHaveBeenCalled()
	})

	it('reads nothing when the person has no quota or the budget does not fit', async () => {
		const noQuota = setup({ quota: false })
		const noBudget = setup({ budget: false })

		expect(await noQuota.run()).toBe('paused')
		expect(await noBudget.run()).toBe('paused')
		expect(noQuota.database.reserveBudget).not.toHaveBeenCalled()
		for (const case_ of [noQuota, noBudget]) {
			expect(case_.storage.read).not.toHaveBeenCalled()
			expect(case_.readPage).not.toHaveBeenCalled()
			expect(case_.database.complete).not.toHaveBeenCalled()
		}
	})

	it('fails a receipt whose file is not the registered image without paying any model, and still settles the budget', async () => {
		const wrongBytes = setup({ bytes: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) })
		const altered = setup({ bytes: new Uint8Array([...JPEG, 9]) })

		expect(await wrongBytes.run()).toBe('failed')
		expect(await altered.run()).toBe('failed')
		for (const case_ of [wrongBytes, altered]) {
			expect(case_.readPage).not.toHaveBeenCalled()
			expect(case_.database.complete).toHaveBeenCalledWith(TICKET, 'key', expect.objectContaining({ status: 'failed', error_code: 'invalid_file' }))
			expect(case_.database.settleBudget).toHaveBeenCalledTimes(1)
		}
	})

	it('does not save anything when a model is down, so SQS can retry; credentials errors fail the receipt', async () => {
		const down = setup({ result: { ok: false, reason: 'server_error', attempts: [attempt] } })
		const rejected = setup({ result: { ok: false, reason: 'fatal', attempts: [attempt] } })

		await expect(down.run()).rejects.toBeInstanceOf(TransientReadError)
		expect(down.database.complete).not.toHaveBeenCalled()
		expect(down.database.settleBudget).not.toHaveBeenCalled()

		expect(await rejected.run()).toBe('failed')
		expect(rejected.database.settleBudget).toHaveBeenCalledWith(TICKET, 'key', expect.objectContaining({ actualUsd: 0.01 }))
	})

	it('saves the consolidated receipt and settles the real cost once', async () => {
		const { run, database } = setup()

		expect(await run()).toBe('completed')
		expect(database.complete).toHaveBeenCalledWith(TICKET, 'key', expect.objectContaining({ status: 'completed', total_amount: 4, currency: 'CAD', store_name: 'Metro' }))
		expect(database.settleBudget).toHaveBeenCalledTimes(1)
		expect(database.settleBudget).toHaveBeenCalledWith(TICKET, 'key', expect.objectContaining({ actualUsd: 0.01, inputTokens: 1_000, outputTokens: 500 }))
	})

	it('fails the receipt without saving lines when a photo is not a receipt', async () => {
		const { run, database } = setup({ result: okPage({ notAReceipt: true }) })

		expect(await run()).toBe('failed')
		expect(database.complete).toHaveBeenCalledWith(TICKET, 'key', expect.objectContaining({ status: 'failed', error_code: 'not_a_receipt' }))
		expect(database.complete).not.toHaveBeenCalledWith(TICKET, 'key', expect.objectContaining({ items: expect.anything() }))
	})
})
