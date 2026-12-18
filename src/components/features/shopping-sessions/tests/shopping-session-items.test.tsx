// Protects: completed trip history includes bought items without counting planned items as purchases.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'

import type { ShoppingSessionItem } from '@/types'

import { ShoppingSessionItems } from '../shopping-session-items'

const item = (name: string, checked: boolean | null, isOtherStore: boolean): ShoppingSessionItem => ({
	id: name,
	shopping_session_id: 'trip',
	name,
	checked,
	is_other_store: isOtherStore,
	category: 'Produce',
	quantity: 1,
	unit: 'pcs',
	version: 1,
	created_at: null,
	updated_at: null,
	notes: null,
	normalized_name: null,
	price: null,
	sort_order: null,
})

it('shows bought items from both store groups and excludes unchecked planned items', () => {
	const html = renderToStaticMarkup(createElement(ShoppingSessionItems, {
		isCompleted: true,
		storeId: 'walmart',
		storeName: 'Walmart',
		items: [
			item('milk', true, false),
			item('apples', true, true),
			item('cereal', false, false),
			item('limes', null, true),
		],
	}))

	expect(html).toContain('data-testid="session-item-milk"')
	expect(html).toContain('data-testid="session-item-apples"')
	expect(html).not.toContain('data-testid="session-item-cereal"')
	expect(html).not.toContain('data-testid="session-item-limes"')
})
