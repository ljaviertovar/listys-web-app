'use client'

import { HugeiconsIcon } from '@hugeicons/react'
import { Alert02Icon } from '@hugeicons/core-free-icons'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Card, CardContent } from '@/components/ui/card'

import { DeleteReceiptButton } from './delete-receipt-button'
import { getUploadHoursLeft } from './helpers/upload-deadline'
import { ResumeUploadButton } from './resume-upload-button'

interface Props {
	ticketId: string
	/** When the receipt was created: the deletion deadline counts from here. */
	createdAt: string | null
}

const DELETE_WARNING = 'This will remove the photos that already uploaded. This action cannot be undone.'

/** The receipt screen of an upload that stopped before all its photos arrived: choose the missing photos again to finish it. */
export function TicketIncompleteUpload({ ticketId, createdAt }: Props) {
	const hoursLeft = getUploadHoursLeft(createdAt)

	return (
		<Card data-testid='ticket-incomplete-upload'>
			<CardContent>
				<div className='flex flex-col gap-4'>
				<div className='flex flex-col gap-1.5'>
					<h2 className='text-base font-semibold'>Some photos didn’t upload</h2>
					<p className='text-sm text-muted-foreground'>
						The upload stopped before every photo arrived, so nothing is being read yet. Choose the missing photos again to finish it.
					</p>
				</div>
				{hoursLeft !== null ? (
					<Alert variant='warning' data-testid='ticket-incomplete-deadline'>
						<HugeiconsIcon icon={Alert02Icon} strokeWidth={1.8} aria-hidden='true' />
						<AlertTitle>This receipt will be deleted soon</AlertTitle>
						<AlertDescription>
							It will be deleted in {hoursLeft} {hoursLeft === 1 ? 'hour' : 'hours'} if the upload isn’t finished.
						</AlertDescription>
					</Alert>
				) : null}
				<div className='flex flex-col gap-2 sm:flex-row'>
					<ResumeUploadButton ticketId={ticketId} />
					<DeleteReceiptButton ticketId={ticketId} warning={DELETE_WARNING} />
				</div>
				</div>
			</CardContent>
		</Card>
	)
}
