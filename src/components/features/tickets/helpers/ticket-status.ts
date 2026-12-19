export type TicketStatus = 'pending' | 'queued' | 'processing' | 'paused' | 'needs_review' | 'completed' | 'failed' | 'incomplete'

interface TicketStatusMeta {
	label: string
	/** The `Badge` variant that sets the status text and dot color; the label says it too, so color never carries it alone. */
	variant: 'pending' | 'processing' | 'completed' | 'failed'
}

export const TICKET_STATUS_META: Record<TicketStatus, TicketStatusMeta> = {
	pending: { label: 'Pending', variant: 'pending' },
	queued: { label: 'In queue', variant: 'pending' },
	processing: { label: 'Reading', variant: 'processing' },
	// The monthly reading budget ran out: the receipt is read when it renews, with nothing for the person to do.
	paused: { label: 'Waiting', variant: 'pending' },
	needs_review: { label: 'Needs review', variant: 'pending' },
	completed: { label: 'Processed', variant: 'completed' },
	failed: { label: 'Failed', variant: 'failed' },
	// A receipt whose photos did not all arrive (`pending_upload`): nothing is read until the missing ones go up.
	incomplete: { label: 'Upload incomplete', variant: 'pending' },
}

/** The database column is nullable and free text, so anything unknown reads as not started. */
export function toTicketStatus(raw: string | null | undefined, itemCount?: number | null): TicketStatus {
	if (raw === 'completed' && itemCount === 0) return 'failed'
	if (raw === 'pending_upload') return 'incomplete'
	if (raw === 'paused_budget') return 'paused'
	return raw === 'queued' || raw === 'processing' || raw === 'needs_review' || raw === 'completed' || raw === 'failed' ? raw : 'pending'
}

/** The reader has nothing more to do with the receipt: the page loads what it produced, and no polling follows. */
export function isTerminalTicketStatus(status: TicketStatus): boolean {
	return status === 'completed' || status === 'failed' || status === 'needs_review'
}

/** Date, store, group and spending can change only once the receipt was read successfully (the server answers 409 otherwise). */
export function canEditReceiptDetails(status: TicketStatus): boolean {
	return status === 'completed'
}

/** Keeps the specific no-items explanation available while the shared status remains failed. */
export function isReadWithoutItems(raw: string | null | undefined, itemCount?: number | null): boolean {
	return raw === 'completed' && itemCount === 0
}

/** The chip follows the readable state: a completed OCR pass with no items is a failed receipt. */
export function toTicketChipStatus(raw: string | null | undefined, itemCount?: number | null): TicketStatus {
	return toTicketStatus(raw, itemCount)
}
