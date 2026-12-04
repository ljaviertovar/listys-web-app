// Protects: a wrong amount of money (price changes and what a list costs per store).
import { describe, expect, it } from 'vitest'

import { buildListStoreComparison, buildPriceChanges, type PriceObservation } from '../price-insights.service'

const costco = { id: 'costco', name: 'Costco' }
const walmart = { id: 'walmart', name: 'Walmart' }

function seen(key: string, store: typeof costco, price: number, date: string, ticketId = `${store.id}-${date}`, unit = 'each'): PriceObservation {
	return { key, name: key, ticketId, store, unit, price, date }
}

describe('buildPriceChanges', () => {
	it('compares the last two receipts from the same store, once per receipt, and skips other units and other stores', () => {
		const changes = buildPriceChanges([
			seen('milk', walmart, 3.99, '2026-11-02'),
			seen('milk', walmart, 4.48, '2026-11-20'),
			// The same receipt lists it twice: still one sighting, not a change from itself.
			seen('milk', walmart, 4.48, '2026-11-20', 'walmart-2026-11-20'),
			// A cheaper store is not last week's price at this store.
			seen('milk', costco, 3.5, '2026-11-25'),
			// Per kg against each: not comparable.
			seen('apples', costco, 2, '2026-11-01'),
			seen('apples', costco, 4.4, '2026-11-15', 'costco-kg', 'kg'),
			seen('eggs', costco, 6.99, '2026-11-01'),
			seen('eggs', costco, 6.99, '2026-11-15'),
		], new Set(['milk']))

		expect(changes).toEqual([
			{ name: 'milk', store: walmart, price: 4.48, previous_price: 3.99, change_percent: 12, seen_on: '2026-11-20', times_seen: 2 },
		])
	})
})

describe('buildListStoreComparison', () => {
	const list = { id: 'pantry', name: 'Pantry' }
	const items = [
		{ id: 'i-milk', key: 'milk', quantity: 2 },
		{ id: 'i-eggs', key: 'eggs', quantity: 1 },
		{ id: 'i-bread', key: 'bread', quantity: null },
		{ id: 'i-oil', key: 'oil', quantity: 1 },
	]

	it('adds up only the items priced at every store, at the latest price times the list quantity', () => {
		const comparison = buildListStoreComparison(list, items, [
			seen('milk', costco, 3, '2026-10-01'),
			seen('milk', costco, 3.5, '2026-11-01'),
			seen('eggs', costco, 5.79, '2026-11-01'),
			seen('bread', costco, 2.5, '2026-11-01'),
			seen('milk', walmart, 4, '2026-11-02'),
			seen('eggs', walmart, 6.99, '2026-11-02'),
			seen('bread', walmart, 2, '2026-11-02'),
			// Only Walmart has oil: it is left out of both totals.
			seen('oil', walmart, 9, '2026-11-02'),
		])

		expect(comparison).toEqual({
			list,
			items_count: 4,
			compared_items_count: 3,
			stores: [
				{ id: 'costco', name: 'Costco', total: 15.29 },
				{ id: 'walmart', name: 'Walmart', total: 16.99 },
			],
			savings: 1.7,
			missing_at_cheapest: 1,
		})
	})

	it('says nothing when the stores share too few priced items', () => {
		expect(buildListStoreComparison(list, items, [
			seen('milk', costco, 3, '2026-11-01'),
			seen('milk', walmart, 4, '2026-11-02'),
			seen('eggs', walmart, 6, '2026-11-02'),
		])).toBeNull()
	})
})
