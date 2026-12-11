import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { BaseListAddItemButton } from '../items/base-list-add-item-button'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

const button = (html: string) => html.match(/<button[^>]*data-testid="add-item-button-base-list"[^>]*>/)?.[0] ?? ''

describe('Add Item on a list screen', () => {
	it('is enabled when no row is being edited', () => {
		const html = renderToStaticMarkup(createElement(BaseListAddItemButton, { baseListId: 'list-1' }))
		expect(button(html)).not.toMatch(/ disabled=""/)
	})

	it('stays disabled when the list is locked by a trip', () => {
		const html = renderToStaticMarkup(createElement(BaseListAddItemButton, { baseListId: 'list-1', isLocked: true }))
		expect(button(html)).toMatch(/ disabled=""/)
	})

	it('honours an explicit disabled prop', () => {
		const html = renderToStaticMarkup(createElement(BaseListAddItemButton, { baseListId: 'list-1', disabled: true }))
		expect(button(html)).toMatch(/ disabled=""/)
	})
})
