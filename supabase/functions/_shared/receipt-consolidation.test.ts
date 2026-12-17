// Protects: a receipt read from several photos is never saved with lines or totals that do not belong to it, and a doubtful date or sum is sent to the person instead of being saved silently.
import { describe, expect, it } from 'vitest'

import { consolidateReceipt, type ConsolidationOptions, type PageItem, type PageReading } from './receipt-consolidation.ts'

const options: ConsolidationOptions = {
	now: new Date('2026-12-16T12:00:00Z'),
	totalToleranceAbs: 0.02,
	totalToleranceRatio: 0.01,
	maxDateAgeDays: 365,
	allowFutureDays: 1,
	minConfidence: 0.7,
	mergeOverlapWindowLines: 5,
	expectedCurrency: 'CAD',
}

const item = (name: string, price: number | null): PageItem => ({ name, category: 'other', quantity: 1, unit: 'unit', price })

const page = (overrides: Partial<PageReading> = {}): PageReading => ({
	notAReceipt: false,
	multipleReceipts: false,
	items: [],
	storeName: 'Metro',
	purchaseDate: '2026-12-10',
	purchaseDateNearTimeOrTransaction: true,
	purchaseDateOrderAmbiguous: false,
	currency: 'CAD',
	subtotal: null,
	tax: null,
	discounts: null,
	total: null,
	confidence: 0.95,
	...overrides,
})

describe('consolidateReceipt', () => {
	it('fails the whole receipt when any photo is not a receipt or holds several', () => {
		const good = page({ items: [item('milk', 4)], total: 4 })

		expect(consolidateReceipt([good, page({ notAReceipt: true })], options)).toEqual({ status: 'failed', failure: 'not_a_receipt' })
		expect(consolidateReceipt([good, page({ multipleReceipts: true })], options)).toEqual({ status: 'failed', failure: 'multiple_receipts' })
	})

	it('drops only the lines two photos share at their border and keeps repeated purchases inside one photo', () => {
		const start = page({ items: [item('eggs', 3), item('milk', 4), item('milk', 4)] })
		const end = page({ items: [item('MILK', 4), item('bread', 2)], total: 13 })

		const result = consolidateReceipt([start, end], options)

		// Two milks were bought on the first photo; the third row is the same line printed again at the top of the second.
		expect(result.status === 'failed' ? [] : result.items.map(row => row.name)).toEqual(['eggs', 'milk', 'milk', 'bread'])
	})

	it('takes the total from the last photo', () => {
		const result = consolidateReceipt([page({ items: [item('a', 5)] }), page({ items: [item('b', 5)], total: 10 })], options)

		expect(result).toMatchObject({ status: 'completed', total: 10 })
	})

	it('sends photos in the wrong order to review before checking the sum', () => {
		const result = consolidateReceipt([page({ items: [item('a', 5)], total: 10 }), page({ items: [item('b', 5)] })], options)

		expect(result).toMatchObject({ status: 'needs_review', reviewReason: 'page_order' })
	})

	it('sends a receipt to review when the lines fall short of the total, and accepts the usual ways of adding up', () => {
		const lines = [item('a', 40), item('b', 40)]

		expect(consolidateReceipt([page({ items: lines, total: 120 })], options)).toMatchObject({ status: 'needs_review', reviewReason: 'missing_lines' })
		expect(consolidateReceipt([page({ items: lines, total: 80 })], options).status).toBe('completed')
		// Prices already net of a saving, tax added on top (Metro).
		expect(consolidateReceipt([page({ items: lines, tax: 4, discounts: 3, total: 84 })], options).status).toBe('completed')
		// Lines that match the printed subtotal are all there.
		expect(consolidateReceipt([page({ items: lines, subtotal: 80, total: 90 })], options).status).toBe('completed')
	})

	it('does not send a receipt to review when the sum cannot be checked', () => {
		expect(consolidateReceipt([page({ items: [item('a', null)], total: 50 })], options).status).toBe('completed')
		expect(consolidateReceipt([page({ items: [item('a', 5)], total: null })], options).status).toBe('completed')
	})

	it('asks the person to confirm dates that are old, in the future or ambiguous, without blocking the receipt', () => {
		const read = (overrides: Partial<PageReading>) => consolidateReceipt([page({ items: [item('a', 5)], total: 5, ...overrides })], options)

		expect(read({ purchaseDate: '2026-12-10' })).toMatchObject({ purchaseDate: '2026-12-10', purchaseDateNeedsConfirmation: false })
		expect(read({ purchaseDate: '2011-10-26' })).toMatchObject({ status: 'completed', purchaseDateNeedsConfirmation: true })
		expect(read({ purchaseDate: '2027-03-01' })).toMatchObject({ status: 'completed', purchaseDateNeedsConfirmation: true })
		expect(read({ purchaseDateOrderAmbiguous: true })).toMatchObject({ purchaseDateNeedsConfirmation: true })
	})

	it('flags a currency conflict, an unexpected currency and low confidence', () => {
		const a = page({ items: [item('a', 5)] })
		const b = page({ items: [item('b', 5)], total: 10 })

		expect(consolidateReceipt([a, { ...b, currency: 'USD' }], options)).toMatchObject({ reviewReason: 'currency' })
		expect(consolidateReceipt([{ ...a, currency: 'MXN' }, { ...b, currency: 'MXN' }], options)).toMatchObject({ reviewReason: 'currency' })
		expect(consolidateReceipt([a, { ...b, confidence: 0.4 }], options)).toMatchObject({ reviewReason: 'low_confidence' })
	})
})
