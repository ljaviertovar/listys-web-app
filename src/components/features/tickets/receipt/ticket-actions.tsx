'use client'

import { useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { HugeiconsIcon } from '@hugeicons/react'
import { Refresh04Icon, Loading03Icon } from '@hugeicons/core-free-icons'

import { Button } from '@/components/ui/button'
import { retryTicketOCR } from '@/lib/api/endpoints'
import type { Ticket } from '@/types'
import { OCR_USER_RETRIES } from '@/lib/config/ocr-pipeline'
import { DeleteReceiptButton } from './delete-receipt-button'
import { useRetryCooldown } from './hooks/use-retry-cooldown'

interface Props {
	ticket: Pick<Ticket, 'id' | 'ocr_status'> & { ocr_attempts?: number | null; image_storage?: string | null; base_list_id?: string | null }
	/** A receipt that finished without items can be read again too. */
	allowRetry?: boolean
	/** The retry button's label; "Read Receipt Again" unless the surface asks for something shorter. */
	retryLabel?: string
	/**
	 * The retry button's variant: the primary action when the reading service failed, the quieter outline when a notice
	 * already has a primary action, ghost elsewhere.
	 */
	retryVariant?: 'default' | 'ghost' | 'outline'
	/** The touch height of a state screen (xl) or the compact one of a card (sm). */
	retrySize?: 'sm' | 'xl'
	/** When a retry may be sent again (epoch ms), for a service that asked to slow down; the button counts down until then. */
	retryAvailableAt?: number | null
	/** An action that goes between the retry and the delete, such as a way back out of the receipt. */
	extra?: ReactNode
	onRetrySuccess?: () => void
}

export function TicketActions({
	ticket,
	allowRetry = false,
	retryLabel = 'Read Receipt Again',
	retryVariant = 'ghost',
	retrySize = 'sm',
	retryAvailableAt = null,
	extra,
	onRetrySuccess,
}: Props) {
	const [retrying, setRetrying] = useState(false)
	const router = useRouter()
	const cooldown = useRetryCooldown(retryAvailableAt)
	const coolingDown = cooldown === null || cooldown > 0

	const handleRetry = async () => {
		if (retrying || coolingDown) return
		setRetrying(true)
		try {
			const { error, status } = await retryTicketOCR(ticket.id)
			if (error) {
				// The reading service saved why it failed on the receipt: reloading shows the screen for that failure.
				const serviceFailed = status === 429 || status === 503
				toast.error('Could not read receipt again', {
					description: serviceFailed ? error : 'Check your connection and try again.',
				})
				if (serviceFailed) router.refresh()
				return
			}
			toast.success('Reading receipt again')
			onRetrySuccess?.()
			router.refresh()
		} catch (err) {
			console.error('Failed to retry OCR:', err)
			toast.error('Could not read receipt again', {
				description: 'Check your connection and try again.',
			})
		} finally {
			setRetrying(false)
		}
	}

	// The server refuses a read past the limit (pipeline receipts only), so the button is not offered then.
	const noRetriesLeft = ticket.image_storage === 's3' && (ticket.ocr_attempts ?? 0) >= OCR_USER_RETRIES.max
	// Allow a new read for failed or pending tickets (do NOT show while processing).
	const showRetryButton = !noRetriesLeft && (ticket.ocr_status === 'failed' || ticket.ocr_status === 'pending' || allowRetry)
	const retryButtonLabel = retryLabel

	// For stuck tickets in processing state, show delete button with a warning
	// (ocr_attempts will be set by the auto-fail function if truly stuck)
	const isStuckProcessing = ticket.ocr_status === 'processing' && (ticket.ocr_attempts ?? 0) >= 2 // If 2+ attempts and still processing, likely stuck

	const deleteWarningMessage = isStuckProcessing
		? 'This receipt appears to be stuck in processing. You can delete it and try uploading again with a clearer photo.'
		: 'This will remove the receipt image and all extracted items. This action cannot be undone.'

	return (
		<div
			data-testid='ticket-actions'
			className='flex w-full flex-col gap-2'
		>
			{showRetryButton && (
				<Button
					variant={retryVariant}
					size={retrySize}
					onClick={handleRetry}
					disabled={retrying || coolingDown}
					className='w-full'
					data-testid='ticket-retry-button'
				>
					{retrying ? (
						<HugeiconsIcon
							icon={Loading03Icon}
							strokeWidth={2}
							className='mr-2 h-4 w-4 animate-spin motion-reduce:animate-none'
						/>
					) : (
						<HugeiconsIcon
							icon={Refresh04Icon}
							strokeWidth={1.8}
							className='size-4.5'
						/>
					)}
					{retrying ? 'Starting…' : cooldown ? `${retryButtonLabel} in 0:${String(cooldown).padStart(2, '0')}` : retryButtonLabel}
				</Button>
			)}

			{extra}

			{/* Allow delete for failed/completed tickets, and stuck processing tickets */}
			{(ticket.ocr_status !== 'processing' || isStuckProcessing) && (
				<DeleteReceiptButton
					ticketId={ticket.id}
					warning={deleteWarningMessage}
					saved={!!ticket.base_list_id}
				/>
			)}
		</div>
	)
}
