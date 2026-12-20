import Link from 'next/link'
import { HugeiconsIcon } from '@hugeicons/react'
import { Tick02Icon } from '@hugeicons/core-free-icons'
import { OCR_BUSY_MESSAGE, OCR_TIMEOUT_MESSAGE, OCR_UNAVAILABLE_MESSAGE, safeOcrError } from '@/lib/config/ocr-policy'

import { ReceiptPaper, SystemPage, type ReceiptPaperVariant } from '@/components/app/system-page'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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
	/** When the failed read started, so a busy service gets a short pause before the next try. */
	attemptedAt?: string | null
	/** Where the receipt is stored and how many reads it has had, to stop offering one past the limit. */
	imageStorage?: string | null
	attempts?: number | null
	/** A way out of the receipt for the screens where the reading service failed; a sheet that closes itself has none. */
	exit?: { href: string; label: string }
	/** h1 when the screen names the page (the receipt's own screen hides its ticket); h2 inside a sheet or under another title. */
	headingLevel?: 1 | 2
}

// The reading service asked to slow down: the next try waits this long after the one that was refused.
const BUSY_RETRY_PAUSE_MS = 20_000

type Reason = 'photo' | 'no-items' | 'unavailable' | 'busy' | 'timeout'

const SCREENS: Record<Reason, {
	paper: ReceiptPaperVariant
	eyebrow?: { label: string; tone: 'error' | 'warning' | 'info' }
	title: string
	help: string
	tips?: string[]
}> = {
	photo: {
		paper: 'blurred',
		title: 'We couldn’t read this receipt',
		help: 'The photo may be blurry, cropped or too dark. Nothing was saved.',
		tips: ['Lay the receipt flat and fill the frame', 'Use good light and turn the flash off', 'Take one photo per page for long receipts'],
	},
	'no-items': {
		paper: 'blurred',
		title: 'No items detected',
		help: 'We found the store but no item lines. A clearer, flatter photo usually fixes it.',
		tips: ['Lay the receipt flat and smooth out the folds', 'Use even light, without shadows or glare', 'Fit the whole receipt in the frame'],
	},
	unavailable: {
		paper: 'offline',
		eyebrow: { label: 'Service unavailable', tone: 'error' },
		title: 'Receipt reading is down right now',
		help: 'It’s on our side, not your photo. Your receipt is saved, so try again in a few minutes.',
	},
	busy: {
		paper: 'queue',
		eyebrow: { label: 'High demand', tone: 'warning' },
		title: 'Lots of receipts right now',
		help: 'We’re reading more receipts than usual. Yours is saved and in good shape. Give it a moment, then try again.',
	},
	timeout: {
		paper: 'stalled',
		eyebrow: { label: 'Timed out', tone: 'info' },
		title: 'Reading took too long',
		help: 'The reading service is slow right now, so we stopped waiting. Your receipt is saved. Try again in a few minutes.',
	},
}

/** Only the approved message saved on the receipt says why it failed; anything else is a problem with the photo. */
function getReason(kind: TicketUnreadableStateProps['kind'], ocrError: string | null | undefined): Reason {
	if (kind === 'no-items') return 'no-items'
	const safeError = ocrError ? safeOcrError(ocrError) : null
	if (safeError === OCR_UNAVAILABLE_MESSAGE) return 'unavailable'
	if (safeError === OCR_BUSY_MESSAGE) return 'busy'
	if (safeError === OCR_TIMEOUT_MESSAGE) return 'timeout'
	return 'photo'
}

/**
 * A receipt that gave nothing to review, drawn as the receipt paper of the system pages. When the photo is the problem the
 * screen says how to take a better one; when the reading service failed it says the photo is fine and offers only a retry.
 */
export function TicketUnreadableState({
	ticketId,
	ocrError,
	kind,
	testId = 'ticket-unreadable-state',
	shoppingSessionId,
	onRetrySuccess,
	storeRecognized = true,
	attemptedAt = null,
	imageStorage,
	attempts,
	exit,
	headingLevel = 2,
}: TicketUnreadableStateProps) {
	const reason = getReason(kind, ocrError)
	const screen = SCREENS[reason]
	const photoProblem = reason === 'photo' || reason === 'no-items'
	const help = reason === 'no-items' && !storeRecognized ? 'We couldn’t identify a store or find item lines. A clearer photo may help.' : screen.help
	const attemptedAtMs = attemptedAt ? Date.parse(attemptedAt) : NaN
	const retryAvailableAt = reason === 'busy' && Number.isFinite(attemptedAtMs) ? attemptedAtMs + BUSY_RETRY_PAUSE_MS : null

	return (
		<SystemPage
			testId={testId}
			data-kind={kind}
			data-reason={reason}
			aria-labelledby={`ticket-unreadable-title-${ticketId}`}
			role='region'
			paper={
				<ReceiptPaper
					variant={screen.paper}
					tone={reason === 'no-items' ? 'warning' : 'error'}
					testId={`${testId}-paper`}
				/>
			}
			eyebrow={screen.eyebrow}
			headingLevel={headingLevel}
			titleId={`ticket-unreadable-title-${ticketId}`}
			title={screen.title}
			description={help}
			actions={
				<>
					{screen.tips ? (
						<Card size='tight' data-testid={`${testId}-tips`}>
							<ul aria-label='Tips for a clearer photo' className='flex flex-col text-left'>
								{screen.tips.map(tip => (
									<li
										key={tip}
										className='flex items-center gap-2 border-t border-dashed border-border py-1.5 text-sm leading-5 text-muted-foreground first:border-t-0 dark:text-foreground/80'
									>
										<HugeiconsIcon icon={Tick02Icon} strokeWidth={2.6} className='size-3 shrink-0 text-primary' />
										{tip}
									</li>
								))}
							</ul>
						</Card>
					) : null}
					{reason === 'unavailable' ? (
						<Badge variant='completed' size='lg' className='self-center' data-testid={`${testId}-saved`}>
							<HugeiconsIcon icon={Tick02Icon} strokeWidth={2.4} data-slot='badge-dot' data-icon='inline-start' />
							Photo saved · nothing to redo
						</Badge>
					) : null}
					<div data-testid='ticket-unreadable-actions' className='flex w-full flex-col gap-3'>
						{photoProblem ? (
							<UploadTicketDialog
								label='Upload a Clearer Photo'
								size='xl'
								shoppingSessionId={shoppingSessionId}
							/>
						) : null}
						<TicketActions
							ticket={{ id: ticketId, ocr_status: kind === 'failed' ? 'failed' : 'completed', image_storage: imageStorage, ocr_attempts: attempts }}
							allowRetry
							retryLabel='Try Again'
							retryVariant={photoProblem ? 'outline' : 'default'}
							retrySize='xl'
							retryAvailableAt={retryAvailableAt}
							onRetrySuccess={onRetrySuccess}
							extra={!photoProblem && exit ? (
								<Button asChild size='xl' variant='outline'>
									<Link href={exit.href} data-testid={`${testId}-exit`}>{exit.label}</Link>
								</Button>
							) : null}
						/>
					</div>
				</>
			}
		/>
	)
}
