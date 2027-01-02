'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { HugeiconsIcon } from '@hugeicons/react'
import { Loading03Icon, Upload06Icon } from '@hugeicons/core-free-icons'

import { Button } from '@/components/ui/button'

import { ReceiptUploadError, resumeReceiptUpload } from '../upload/helpers/upload-receipt'

/** Picks the photos that did not arrive and sends them; says how many are still missing or why it could not continue. */
export function ResumeUploadButton({ ticketId, label = 'Choose the missing photos' }: { ticketId: string; label?: string }) {
	const router = useRouter()
	const inputRef = useRef<HTMLInputElement>(null)
	const [sending, setSending] = useState(false)
	const [message, setMessage] = useState<string | null>(null)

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
		<div className='flex flex-col gap-1.5'>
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
			<Button type='button' size='lg' disabled={sending} onClick={() => inputRef.current?.click()} className='w-full sm:w-auto'>
				{sending ? (
					<>
						<HugeiconsIcon icon={Loading03Icon} strokeWidth={1.5} className='size-4.5 animate-spin motion-reduce:animate-none' />
						Uploading…
					</>
				) : (
					<>
						<HugeiconsIcon icon={Upload06Icon} strokeWidth={1.8} className='size-4.5' />
						{label}
					</>
				)}
			</Button>
			{message ? (
				<p role='alert' className='text-sm text-destructive'>
					{message}
				</p>
			) : null}
		</div>
	)
}
