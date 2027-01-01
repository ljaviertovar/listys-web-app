// Protects: repeated purchases retain the quantities and amounts paid on the receipt.
import { describe, expect, it } from 'vitest'

import { groupReceiptPurchases } from '../receipt-items.ts'

describe('groupReceiptPurchases', () => {
	it('sums compatible purchase quantities and retains other prices, codes and adjustments', () => {
		const water = { name: 'GV 24X500ML', quantity: 1, unit: 'unit', price: 3.27, productCode: '060000000001', lineType: 'purchase' }
		const otherCode = { ...water, productCode: '060000000002' }
		const otherPrice = { ...water, price: 3.28 }
		const noCode = { ...water, name: 'Apples', productCode: null, unit: 'kg', price: 2 }
		const otherUnit = { ...water, unit: 'case' }
		const adjustments = [
			{ ...water, price: -0.5, lineType: 'discount' },
			{ ...water, price: 0.1, lineType: 'deposit' },
			{ ...water, price: -3.27, lineType: 'return' },
		]
		const unreadablePrice = { ...water, price: null }
		const unknownType = { ...water, lineType: null }

		const grouped = groupReceiptPurchases([
			water, otherCode, otherPrice, water, { ...otherCode, quantity: 2 }, { ...water, name: ' gv 24x500ml ' },
			noCode, { ...noCode, quantity: 2 }, otherUnit, ...adjustments, ...adjustments,
			unreadablePrice, unreadablePrice, unknownType, unknownType,
		])

		expect(grouped).toEqual([
			{ ...water, quantity: 3 }, { ...otherCode, quantity: 3 }, otherPrice, { ...noCode, quantity: 3 },
			otherUnit, ...adjustments, ...adjustments, unreadablePrice, unreadablePrice, unknownType, unknownType,
		])
		expect((grouped[0].price ?? 0) * grouped[0].quantity).toBeCloseTo(9.81)
	})
})
