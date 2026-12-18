'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { HugeiconsIcon } from '@hugeicons/react'
import { Alert02Icon, Loading03Icon, Upload06Icon } from '@hugeicons/core-free-icons'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

import { ReceiptUploadError, resumeReceiptUpload } from '../upload/helpers/upload-receipt'
import { DeleteReceiptButton } from './delete-receipt-button'
import { getUploadHoursLeft } from './helpers/upload-deadline'

interface Props {
	ticketId: string
	/** When the receipt was created: the deletion deadline counts from here. */
	createdAt: string | null
}

const DELETE_WARNING = 'This will remove the photos that already uploaded. This action cannot be undone.'

/** The receipt screen of an upload that stopped before all its photos arrived: choose the missing photos again to finish it. */
export function TicketIncompleteUpload({ ticketId, createdAt }: Props) {
	const router = useRouter()
	const inputRef = useRef<HTMLInputElement>(null)
	const [sending, setSending] = useState(false)
	const [message, setMessage] = useState<string | null>(null)
	const hoursLeft = getUploadHoursLeft(createdAt)

	const handleFiles = async (files: FileList | null) => {
		if (!files || files.length === 0 || sending) return
		setSending(true)
		setMessage(null)
		try {
			const stillMissing = await resumeReceiptUpload(ticketId, Array.from(files))
			if (stillMissing > 0) {
				setMessage(`${stillMissing} ${stillMissing === 1 ? 'photo is' : 'photos are'} still missing. Choose ${stillMissing === 1 ? 'it' : 'them'} to finish.`)
				return
			}
			toast.success('Receipt uploaded', { description: 'We’re reading it now.' })
			router.refresh()
		} catch (error) {
			setMessage(error instanceof ReceiptUploadError ? error.message : 'We couldn’t continue the upload. Check your connection and try again.')
		} finally {
			setSending(false)
			if (inputRef.current) inputRef.current.value = ''
		}
	}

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
				{message ? (
					<p role='alert' className='text-sm text-destructive'>
						{message}
					</p>
				) : null}
				<input
					ref={inputRef}
					type='file'
					accept='image/png,image/jpeg'
					multiple
					tabIndex={-1}
					aria-hidden='true'
					className='sr-only'
					onChange={event => void handleFiles(event.target.files)}
				/>
				<div className='flex flex-col gap-2 sm:flex-row'>
					<Button type='button' size='lg' disabled={sending} onClick={() => inputRef.current?.click()} className='w-full sm:w-auto'>
						{sending ? (
							<>
								<HugeiconsIcon icon={Loading03Icon} strokeWidth={1.5} className='size-4.5 animate-spin motion-reduce:animate-none' />
								Uploading…
							</>
						) : (
							<>
								<HugeiconsIcon icon={Upload06Icon} strokeWidth={1.8} className='size-4.5' />
								Choose the missing photos
							</>
						)}
					</Button>
					<DeleteReceiptButton ticketId={ticketId} warning={DELETE_WARNING} />
				</div>
				</div>
			</CardContent>
		</Card>
	)
}
