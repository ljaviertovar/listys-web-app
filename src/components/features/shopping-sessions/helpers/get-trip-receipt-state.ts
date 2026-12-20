import { toTicketStatus } from '@/components/features/tickets/helpers/ticket-status'

export type TripReceiptState =
	| { kind: 'attached' }
	| { kind: 'none' }
	/** `waiting`: the monthly reading budget ran out, so it is read when it renews. */
	| { kind: 'reading'; ticketId: string; waiting?: boolean }
	| { kind: 'review'; ticketId: string; reason: string | null }
	| { kind: 'incomplete'; ticketId: string; createdAt: string | null }
	| { kind: 'read'; ticketId: string }
	| { kind: 'failed'; ticketId: string }

/**
 * Where a completed trip stands with its receipt. `pendingReceipt` is the most recent receipt uploaded from this trip that is
 * attached nowhere and not added to a list: while it is read the trip waits, once read the trip offers the review, and if
 * reading failed the trip says so. A read that needs a second look
 * or an upload that stopped halfway says that too, and neither offers the review. An attached receipt settles everything else.
 */
export function getTripReceiptState({
	receipts,
	pendingReceipt,
}: {
	receipts: ReadonlyArray<{ id: string }> | null | undefined
	pendingReceipt: { id: string; ocr_status: string | null; total_items?: number | null; review_reason?: string | null; created_at?: string | null } | null | undefined
}): TripReceiptState {
	if (!pendingReceipt) return receipts?.length ? { kind: 'attached' } : { kind: 'none' }

	const status = toTicketStatus(pendingReceipt.ocr_status, pendingReceipt.total_items)
	if (status === 'completed') return { kind: 'read', ticketId: pendingReceipt.id }
	if (status === 'failed') return { kind: 'failed', ticketId: pendingReceipt.id }
	if (status === 'needs_review') return { kind: 'review', ticketId: pendingReceipt.id, reason: pendingReceipt.review_reason ?? null }
	if (status === 'incomplete') return { kind: 'incomplete', ticketId: pendingReceipt.id, createdAt: pendingReceipt.created_at ?? null }
	return status === 'paused' ? { kind: 'reading', ticketId: pendingReceipt.id, waiting: true } : { kind: 'reading', ticketId: pendingReceipt.id }
}
