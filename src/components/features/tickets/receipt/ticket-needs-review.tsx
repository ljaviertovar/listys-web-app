import { HugeiconsIcon } from '@hugeicons/react'
import { Alert02Icon } from '@hugeicons/core-free-icons'

import { Card, CardContent } from '@/components/ui/card'

import { TicketActions } from './ticket-actions'

interface Props {
	ticketId: string
	/** Why the read was not accepted, as the reader saved it (`review_reason`). */
	reason: string | null
}

const REASONS: Record<string, string> = {
	page_order: 'The photos may be out of order, so the lines and the total don’t add up.',
	missing_lines: 'Some lines seem to be missing: the items don’t add up to the total. A part of the receipt may be missing from the photos.',
	currency: 'The prices seem to be in more than one currency, or not in the one you usually use.',
	low_confidence: 'Part of the receipt was hard to read, so we can’t be sure of what we found.',
}
const DEFAULT_REASON = 'We weren’t sure about what we found on this receipt.'

/**
 * The receipt screen of a read that was not accepted: it says why and offers the one thing that reads it again. The lines it
 * found are not shown and cannot be typed in by hand: they would not be trustworthy, and the total comes from the receipt.
 */
export function TicketNeedsReview({ ticketId, reason }: Props) {
	return (
		<Card data-testid='ticket-needs-review' data-reason={reason ?? 'unknown'}>
			<CardContent>
				<div className='flex flex-col gap-4'>
					<div className='flex flex-col gap-1.5'>
						<h2 className='flex items-center gap-2 text-base font-semibold'>
							<HugeiconsIcon icon={Alert02Icon} strokeWidth={1.8} aria-hidden='true' className='size-4.5 shrink-0 text-feedback-warning' />
							This receipt needs a second look
						</h2>
						<p className='text-sm text-muted-foreground'>{(reason && REASONS[reason]) || DEFAULT_REASON}</p>
						<p className='text-sm text-muted-foreground'>Nothing from it counts in your spending until it is read again.</p>
					</div>
					<TicketActions ticket={{ id: ticketId, ocr_status: 'needs_review' }} allowRetry retryVariant='default' retrySize='xl' />
				</div>
			</CardContent>
		</Card>
	)
}
