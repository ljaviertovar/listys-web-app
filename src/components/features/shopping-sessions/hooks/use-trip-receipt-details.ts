'use client'

import { useEffect, useState } from 'react'

import { getTicket } from '@/lib/api/endpoints/tickets'
import type { TicketItem, TicketStoreFields } from '@/types'

export interface TripReceiptDetails extends TicketStoreFields {
	created_at?: string | null
	purchase_date?: string | null
	ocr_status?: string | null
	ocr_error?: string | null
	image_storage?: string | null
	ocr_attempts?: number | null
	/** When the latest read started; a busy reading service gets a short pause after it. */
	processed_at?: string | null
	image_path: string | null
	image_paths?: string[] | null
	items: TicketItem[]
	store_name: string | null
	total_amount: number | null
	total_items: number | null
}

interface ReceiptDetailsResult {
	ticketId: string
	details: TripReceiptDetails | null
	error: string | null
}

export function useTripReceiptDetails(ticketId: string, open: boolean) {
	const [result, setResult] = useState<ReceiptDetailsResult | null>(null)
	const [revision, setRevision] = useState(0)

	useEffect(() => {
		if (!open || !ticketId) return

		let current = true
		void getTicket<TripReceiptDetails>(ticketId).then(response => {
			if (!current) return
			if (response.error || !response.data) {
				setResult({ ticketId, details: null, error: 'We could not load this receipt. Try again later.' })
				return
			}
			setResult({ ticketId, details: response.data, error: null })
		}).catch(() => {
			if (current) setResult({ ticketId, details: null, error: 'We could not load this receipt. Try again later.' })
		})

		return () => { current = false }
	}, [open, ticketId, revision])

	const currentResult = open && result?.ticketId === ticketId ? result : null
	return {
		details: currentResult?.details ?? null,
		loading: open && currentResult === null,
		error: currentResult?.error ?? null,
		refresh: () => {
			setResult(null)
			setRevision(value => value + 1)
		},
	}
}
