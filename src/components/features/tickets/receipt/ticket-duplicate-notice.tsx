'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Loading03Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { WarningAlert } from '@/components/commons'
import { AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { keepTicket } from '@/lib/api/endpoints'

import { DeleteReceiptButton } from './delete-receipt-button'

interface Props {
	ticketId: string
	/** The receipt this one looks like, so the person can compare them. */
	otherTicketId: string
}

const DELETE_WARNING = 'This will remove the receipt, its photos and its items. This action cannot be undone.'

/** A receipt that looks like another of the person's: keep it (the mark goes away) or delete it. The read is not blocked by the mark. */
export function TicketDuplicateNotice({ ticketId, otherTicketId }: Props) {
	const router = useRouter()
	const [keeping, setKeeping] = useState(false)

	const handleKeep = async () => {
		if (keeping) return
		setKeeping(true)
		try {
			const { error } = await keepTicket(ticketId)
			if (error) throw new Error(error)
			router.refresh()
		} catch {
			toast.error('Could not keep this receipt', { description: 'Check your connection and try again.' })
		} finally {
			setKeeping(false)
		}
	}

	return (
		<WarningAlert testId='ticket-duplicate-notice' role='region' aria-labelledby={`${ticketId}-duplicate-title`}>
			<div className='flex min-w-0 flex-col gap-0.5'>
				<AlertTitle id={`${ticketId}-duplicate-title`}>This may be a receipt you already have</AlertTitle>
				<AlertDescription>
					The store, date and total match another receipt, or one of its photos is the same.{' '}
					<Link href={`/tickets/${otherTicketId}`} className='font-medium underline underline-offset-2'>See the other receipt</Link>.
				</AlertDescription>
			</div>
			<div className='col-span-2 flex flex-col gap-2 sm:flex-row'>
				<Button type='button' variant='secondary' size='lg' disabled={keeping} onClick={handleKeep} data-testid='ticket-duplicate-keep'>
					{keeping ? <HugeiconsIcon icon={Loading03Icon} strokeWidth={2} aria-hidden='true' className='size-4 animate-spin motion-reduce:animate-none' /> : null}
					Keep It
				</Button>
				<DeleteReceiptButton ticketId={ticketId} warning={DELETE_WARNING} />
			</div>
		</WarningAlert>
	)
}
