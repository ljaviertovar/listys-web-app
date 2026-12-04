import { HugeiconsIcon } from '@hugeicons/react'
import { Alert02Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { OCR_BUSY_MESSAGE, OCR_UNAVAILABLE_MESSAGE, safeOcrError } from '@/lib/config/ocr-policy'

import { RowIcon } from '@/components/commons'
import { Card } from '@/components/ui/card'

import { UploadTicketDialog } from '../upload/upload-ticket-dialog'
import { TicketActions } from './ticket-actions'

interface TicketUnreadableStateProps {
	ocrError?: string | null
	ticketId: string
	testId?: string
	shoppingSessionId?: string
	onRetrySuccess?: () => void
	storeRecognized?: boolean
	/** `failed` is an error (nothing could be read); `no-items` is a warning (the receipt was read but no item lines were found). */
	kind: 'failed' | 'no-items'
}

const COPY = {
	failed: {
		title: 'We couldn’t read this receipt',
		help: 'The photo may be blurry, cropped or too dark. Nothing was saved.',
		tips: ['Lay the receipt flat and fill the frame', 'Use good light and turn the flash off', 'Take one photo per page for long receipts'],
	},
	'no-items': {
		title: 'No items detected',
		help: 'We found the store but no item lines. A clearer, flatter photo usually fixes it.',
		tips: ['Lay the receipt flat and smooth out the folds', 'Use even light, without shadows or glare', 'Fit the whole receipt in the frame'],
	},
} as const

/**
 * A receipt that gave nothing to review. Both cases share one structure (what happened, tips for a better photo, the same three
 * actions) and differ in tone: red for a read that failed, amber for a read that found no lines.
 */
export function TicketUnreadableState({ ticketId, ocrError, kind, testId = 'ticket-unreadable-state', shoppingSessionId, onRetrySuccess, storeRecognized = true }: TicketUnreadableStateProps) {
	const safeError = kind === 'failed' && ocrError ? safeOcrError(ocrError) : null
	const serviceUnavailable = safeError === OCR_UNAVAILABLE_MESSAGE
	const serviceBusy = safeError === OCR_BUSY_MESSAGE
	const serviceFailure = serviceUnavailable || serviceBusy
	const copy = serviceUnavailable
		? { title: 'Receipt reading is temporarily unavailable', help: 'Please try again in a few minutes.', tips: [] as string[] }
		: serviceBusy
			? { title: 'Receipt reading is in high demand', help: 'We’re processing more receipts than usual. Please try again shortly.', tips: [] as string[] }
			: kind === 'no-items' && !storeRecognized
		? { ...COPY[kind], help: 'We couldn’t identify a store or find item lines. A clearer photo may help.' }
		: COPY[kind]
	const failed = kind === 'failed'
	const titleId = `ticket-unreadable-title-${ticketId}`

	return (
		<div
			data-testid={testId}
			data-kind={kind}
			className='flex flex-col gap-4'
		>
			<Card
				size='notice'
				aria-labelledby={titleId}
				data-testid={`${testId}-card`}
			>
				<div className='flex items-start gap-3'>
					<RowIcon
						icon={Alert02Icon}
						tone={failed ? 'danger' : 'warning'}
						size='lg'
						testId='ticket-unreadable-icon'
					/>
					<div className='flex min-w-0 flex-1 flex-col gap-1'>
						<h2
							id={titleId}
							className='font-display text-base leading-snug font-semibold tracking-tight'
						>
							{copy.title}
						</h2>
						<p className='text-xs leading-4 text-muted-foreground dark:text-muted-foreground'>{failed && safeError && !serviceFailure ? safeError : copy.help}</p>
					</div>
				</div>
				{copy.tips.length > 0 && <ul
					aria-label='Tips for a clearer photo'
					className='flex flex-col'
				>
					{copy.tips.map(tip => (
						<li
							key={tip}
							className='flex items-center gap-2 border-t border-dashed border-border py-1.5 text-sm leading-5 text-muted-foreground first:border-t-0 dark:text-foreground/80'
						>
							<HugeiconsIcon
								icon={Tick02Icon}
								strokeWidth={2.6}
								className='size-3 shrink-0 text-primary'
							/>
							{tip}
						</li>
					))}
				</ul>}
			</Card>
			<div
				data-testid='ticket-unreadable-actions'
				className='flex flex-col gap-2'
			>
				{!serviceFailure && <UploadTicketDialog
					label='Upload a Clearer Photo'
					shoppingSessionId={shoppingSessionId}
					className='w-full'
				/>}
				<TicketActions
					ticket={{ id: ticketId, ocr_status: failed ? 'failed' : 'completed' }}
					allowRetry
					retryLabel='Try Again'
					retryVariant='outline'
					onRetrySuccess={onRetrySuccess}
				/>
			</div>
		</div>
	)
}
