// Protects: a trip never offering to review a receipt that is not read yet, and an unfinished upload being offered again before it is deleted.
import { describe, expect, it } from 'vitest'

import { getTripReceiptCard } from '../helpers/get-trip-receipt-card'
import { getTripReceiptState } from '../helpers/get-trip-receipt-state'

const DAY = 24 * 60 * 60 * 1000
const NOW = Date.parse('2026-12-19T12:00:00Z')

function card(ocr_status: string, extra: { review_reason?: string; created_at?: string } = {}) {
	const state = getTripReceiptState({ receipts: [], pendingReceipt: { id: 't1', ocr_status, ...extra } })
	if (state.kind === 'attached') throw new Error('unexpected')
	return getTripReceiptCard({ state, justSaved: false, canManage: true, itemCount: 1, listName: 'Weekly', now: NOW })
}

describe('trip receipt card for each reading state', () => {
	it.each(['queued', 'processing', 'paused_budget', 'needs_review', 'pending_upload'])('offers no review while the receipt is %s', status => {
		expect(card(status).actions).not.toContain('review')
	})

	it('says a receipt waiting for budget will be read automatically, with no buttons', () => {
		expect(card('paused_budget')).toMatchObject({ message: expect.stringContaining('read automatically'), actions: [] })
	})

	it('explains why a receipt needs a second look and only offers to open it', () => {
		expect(card('needs_review', { review_reason: 'page_order' })).toMatchObject({ message: expect.stringContaining('out of order'), actions: ['open-receipt'] })
	})

	it('offers to retry an unfinished upload, warning of the deletion only from day 5', () => {
		const early = card('pending_upload', { created_at: new Date(NOW - 2 * DAY).toISOString() })
		expect(early.actions).toContain('resume-upload')
		expect(early.message).not.toContain('deleted')

		const late = card('pending_upload', { created_at: new Date(NOW - 5 * DAY).toISOString() })
		expect(late.message).toContain('It will be deleted in 48 hours')
	})
})
