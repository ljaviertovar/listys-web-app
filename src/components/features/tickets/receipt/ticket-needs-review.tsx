import { HugeiconsIcon } from '@hugeicons/react'
import { Alert02Icon } from '@hugeicons/core-free-icons'

import { Card, CardContent } from '@/components/ui/card'

import { getReviewReasonText } from '../helpers/review-reason'
import { TicketActions } from './ticket-actions'

interface Props {
	ticketId: string
	/** Why the read was not accepted, as the reader saved it (`review_reason`). */
	reason: string | null
	/** Where the receipt is stored and how many reads it has had, to stop offering one past the limit. */
	imageStorage?: string | null
	attempts?: number | null
}

/**
 * The receipt screen of a read that was not accepted: it says why and offers the one thing that reads it again. The lines it
 * found are not shown and cannot be typed in by hand: they would not be trustworthy, and the total comes from the receipt.
 */
export function TicketNeedsReview({ ticketId, reason, imageStorage, attempts }: Props) {
	return (
		<Card data-testid='ticket-needs-review' data-reason={reason ?? 'unknown'}>
			<CardContent>
				<div className='flex flex-col gap-4'>
					<div className='flex flex-col gap-1.5'>
						<h2 className='flex items-center gap-2 text-base font-semibold'>
							<HugeiconsIcon icon={Alert02Icon} strokeWidth={1.8} aria-hidden='true' className='size-4.5 shrink-0 text-feedback-warning' />
							This receipt needs a second look
						</h2>
						<p className='text-sm text-muted-foreground'>{getReviewReasonText(reason)}</p>
						<p className='text-sm text-muted-foreground'>Nothing from it counts in your spending until it is read again.</p>
					</div>
					<TicketActions ticket={{ id: ticketId, ocr_status: 'needs_review', image_storage: imageStorage, ocr_attempts: attempts }} allowRetry retryVariant='default' retrySize='xl' />
				</div>
			</CardContent>
		</Card>
	)
}
