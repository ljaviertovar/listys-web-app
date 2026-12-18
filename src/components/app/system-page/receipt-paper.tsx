import type { ReactNode } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { AlertCircleIcon, CameraOff02Icon, Clock01Icon, HourglassIcon, Search01Icon, Tick02Icon, Unlink04Icon } from '@hugeicons/core-free-icons'

import { cn } from '@/utils'

export type ReceiptPaperVariant = 'feed' | 'stopped' | 'missing' | 'blurred' | 'offline' | 'queue' | 'stalled'

interface ReceiptPaperProps {
	/**
	 * feed: it prints out of the reader head while the app loads. stopped: the same paper after a failure, with a torn edge and a missing price.
	 * missing: whole and still, with one line that is not there (the page was not found).
	 * The receipt reading states: blurred, the photo could not be read; offline, the paper is fine but the reader is off;
	 * queue, a line of receipts waiting while the top one is read; stalled, the paper stopped halfway out of the reader.
	 */
	variant: ReceiptPaperVariant
	/** Badge of the blurred paper: error when nothing could be read, warning when the read found no lines. */
	tone?: 'error' | 'warning'
	testId: string
}

// Checkbox and name bar widths that repeat every four rows; the feed moves exactly four rows per loop.
const ROW_PATTERN = [
	{ checked: true, name: 'w-[62%]' },
	{ checked: true, name: 'w-[43%]' },
	{ checked: false, name: 'w-[62%]' },
	{ checked: true, name: 'w-[34%]' },
] as const

const FEED_ROWS = Array.from({ length: 16 }, (_, index) => ROW_PATTERN[index % ROW_PATTERN.length])

// Rows are ruled with the perforation's dashes; the bars are ink at low strength.
const ROW_RULE = 'border-b border-dashed border-paper-line last:border-b-0 dark:border-border'
const BAR = 'bg-paper-ink/14 dark:bg-muted-foreground/20'

// Zig-zag teeth of the torn edge, 20 of them across the 200px paper.
const TORN_FILL = 'M0 0V2L10 7L20 2L30 7L40 2L50 7L60 2L70 7L80 2L90 7L100 2L110 7L120 2L130 7L140 2L150 7L160 2L170 7L180 2L190 7L199.5 2V0Z'
const TORN_LINE = 'M0.5 0V2L10 7L20 2L30 7L40 2L50 7L60 2L70 7L80 2L90 7L100 2L110 7L120 2L130 7L140 2L150 7L160 2L170 7L180 2L190 7L199.5 2V0'

// The paper is a presentational illustration: the page that shows it carries the meaning, so it is hidden from assistive tech.
export function ReceiptPaper({ variant, tone = 'error', testId }: ReceiptPaperProps) {
	if (variant === 'blurred') {
		const corner = cn('absolute size-4.5', tone === 'error' ? 'border-feedback-error' : 'border-feedback-warning')
		return (
			<div aria-hidden='true' data-testid={testId} className='relative w-50 drop-shadow-sm'>
				{/* The viewfinder frames the paper; the paper itself is out of focus. */}
				<span className='absolute -inset-x-3.5 -inset-y-3'>
					<span className={cn(corner, 'top-0 left-0 rounded-tl-md border-t-2 border-l-2')} />
					<span className={cn(corner, 'top-0 right-0 rounded-tr-md border-t-2 border-r-2')} />
					<span className={cn(corner, 'bottom-0 left-0 rounded-bl-md border-b-2 border-l-2')} />
					<span className={cn(corner, 'right-0 bottom-0 rounded-br-md border-r-2 border-b-2')} />
				</span>
				<div className='-rotate-2 bg-card pt-3 pb-2 ring-1 ring-paper-ink/13 blur-xs dark:bg-muted dark:ring-border'>
					<PaperRow checked={false} name='w-3/5' />
					<PaperRow checked={false} name='w-2/5' />
					<PaperRow checked={false} name='w-2/3' />
					<PaperRow checked={false} name='w-1/3' />
				</div>
				<PaperBadge tone={tone} className='-right-7.5 -bottom-5.5'>
					<HugeiconsIcon icon={CameraOff02Icon} strokeWidth={1.8} className='size-5' />
				</PaperBadge>
			</div>
		)
	}

	if (variant === 'offline') {
		return (
			<div aria-hidden='true' data-testid={testId} className='relative w-50 drop-shadow-sm'>
				<ReaderHead off />
				{/* The beam that would read the paper, cut. */}
				<span className='mx-1.5 my-1.5 block border-t-2 border-dashed border-paper-muted/50 dark:border-muted-foreground/50' />
				<div className='bg-card pt-2 pb-1.5 ring-1 ring-paper-ink/13 dark:bg-muted dark:ring-border'>
					<PaperRow checked={false} name='w-3/5' />
					<PaperRow checked={false} name='w-2/5' />
					<PaperRow checked={false} name='w-2/3' />
				</div>
				<PaperBadge tone='error' className='-right-8 -bottom-5.5'>
					<HugeiconsIcon icon={Unlink04Icon} strokeWidth={1.8} className='size-5' />
				</PaperBadge>
			</div>
		)
	}

	if (variant === 'queue') {
		const slip = 'absolute inset-0 bg-card ring-1 ring-paper-ink/13 dark:bg-muted dark:ring-border'
		return (
			<div aria-hidden='true' data-testid={testId} className='relative mb-8 h-26 w-50 drop-shadow-sm'>
				<span className={cn(slip, 'translate-x-8 translate-y-8 rotate-6 opacity-55')} />
				<span className={cn(slip, '-translate-x-7 translate-y-6 -rotate-8 opacity-75')} />
				<span className={cn(slip, 'translate-x-4 translate-y-4 rotate-3')} />
				<div className={cn(slip, 'overflow-hidden')}>
					<PaperRow checked={false} name='w-3/5' />
					<PaperRow checked={false} name='w-2/5' />
					<PaperRow checked={false} name='w-2/3' />
					<PaperRow checked={false} name='w-1/3' />
					<span className='absolute inset-x-0 top-8 h-0.5 animate-scan-sweep bg-linear-to-r from-transparent via-scan-strong to-transparent shadow-sm shadow-scan-strong/40 motion-reduce:animate-none' />
				</div>
				<PaperBadge tone='warning' className='top-16 -right-7.5'>
					<HugeiconsIcon icon={HourglassIcon} strokeWidth={1.8} className='size-5' />
				</PaperBadge>
			</div>
		)
	}

	if (variant === 'stalled') {
		return (
			<div aria-hidden='true' data-testid={testId} className='relative w-50 drop-shadow-sm'>
				<ReaderHead />
				<div className='-mt-2.75 h-21.5 overflow-hidden bg-card pt-2.75 ring-1 ring-paper-ink/13 dark:bg-muted dark:ring-border mask-b-from-60%'>
					<PaperRow checked name='w-3/5' />
					<PaperRow checked={false} name='w-2/5' />
					<PaperRow checked={false} name='w-2/3' />
				</div>
				<PaperBadge tone='info' className='-right-8 -bottom-3.5'>
					<HugeiconsIcon icon={Clock01Icon} strokeWidth={1.8} className='size-5' />
				</PaperBadge>
			</div>
		)
	}

	if (variant === 'feed') {
		return (
			<div aria-hidden='true' data-testid={testId} className='relative w-50'>
				{/* The paper prints out from under the reader head and fades out below. */}
				<ReaderHead />
				<div className='relative -mt-2.75 h-40 overflow-hidden bg-card ring-1 ring-paper-ink/13 mask-b-from-58% dark:bg-muted dark:ring-border'>
					<div className='absolute inset-x-0 -top-28 animate-receipt-feed motion-reduce:animate-none'>
						{FEED_ROWS.map((row, index) => (
							<PaperRow key={index} checked={row.checked} name={row.name} />
						))}
					</div>
				</div>
			</div>
		)
	}

	if (variant === 'stopped') {
		return (
			<div aria-hidden='true' data-testid={testId} className='relative w-50 drop-shadow-sm'>
				<div className='border border-b-0 border-paper-ink/13 bg-card pt-3.5 pb-1 dark:border-border dark:bg-muted [mask-image:linear-gradient(to_bottom,transparent,black_18px)]'>
					<PaperRow checked name='w-[62%]' />
					<PaperRow checked name='w-[43%]' />
					<div className='flex h-7 items-center gap-2 px-3.5'>
						<PaperCheckbox />
						<span className={cn('h-1.5 w-[34%] rounded-full', BAR)} />
						<span className='ml-auto font-mono text-sm leading-none font-medium text-feedback-warning'>—</span>
					</div>
				</div>
				<svg viewBox='0 0 200 8' className='block h-2 w-50' fill='none'>
					<path d={TORN_FILL} className='fill-card dark:fill-muted' />
					<path d={TORN_LINE} className='stroke-paper-ink/13 dark:stroke-border' />
				</svg>
				<PaperBadge tone='error' className='-right-8 -bottom-5'>
					<HugeiconsIcon icon={AlertCircleIcon} strokeWidth={1.6} className='size-5.5' />
				</PaperBadge>
			</div>
		)
	}

	return (
		<div aria-hidden='true' data-testid={testId} className='relative w-50 drop-shadow-sm'>
			<div className='bg-card pt-3.5 pb-2.5 ring-1 ring-paper-ink/13 dark:ring-border dark:bg-muted [mask-image:linear-gradient(to_bottom,transparent,black_18px,black_70%,transparent)]'>
				<PaperRow checked name='w-[62%]' />
				<PaperRow checked name='w-[43%]' />
				<div className={cn('flex h-7 items-center gap-2 px-3.5', ROW_RULE)}>
					<PaperCheckbox />
					<span className='h-2 w-[44%] rounded-sm border border-dashed border-paper-muted dark:border-muted-foreground' />
					<span className='ml-auto font-mono text-sm leading-none font-medium text-feedback-error'>404</span>
				</div>
				<PaperRow checked name='w-[34%]' />
			</div>
			<PaperBadge tone='error' className='top-15.25 -right-9.5'>
				<HugeiconsIcon icon={Search01Icon} strokeWidth={1.8} className='size-5' />
			</PaperBadge>
		</div>
	)
}

interface PaperRowProps {
	checked: boolean
	/** Width class of the name bar. */
	name: string
}

function PaperRow({ checked, name }: PaperRowProps) {
	return (
		<div className={cn('flex h-7 items-center gap-2 px-3.5', ROW_RULE)}>
			<PaperCheckbox checked={checked} />
			<span className={cn('h-1.5 rounded-full', BAR, name)} />
			<span className={cn('ml-auto h-1.5 w-5.5 rounded-full', BAR)} />
		</div>
	)
}

// A box that is not checked is still to be printed: it is drawn in dashes.
function PaperCheckbox({ checked = false }: { checked?: boolean }) {
	return (
		<span
			className={cn(
				'flex size-3 shrink-0 items-center justify-center rounded-[4px] border',
				checked ? 'border-primary bg-primary text-primary-foreground dark:border-blue-400 dark:bg-blue-400 dark:text-background' : 'border-dashed border-paper-muted/70 dark:border-muted-foreground',
			)}
		>
			{checked ? <HugeiconsIcon icon={Tick02Icon} strokeWidth={3.2} className='size-2.25' /> : null}
		</span>
	)
}

// The head of the reader the paper comes out of: off, its light is red and it says so in the paper's mono.
function ReaderHead({ off = false }: { off?: boolean }) {
	return (
		<div className='relative z-10 -mx-4.5 flex h-5.5 items-center justify-between rounded-full bg-paper-sunken px-2.5 ring-1 ring-paper-ink/13 ring-inset dark:bg-card dark:ring-border'>
			<span className={cn('size-1.75 rounded-full', off ? 'bg-feedback-error ring-3 ring-feedback-error-tint' : 'bg-paper-muted/60')} />
			{off ? <span className='font-mono text-[11px] font-medium tracking-[0.1em] text-paper-muted dark:text-muted-foreground'>READER OFF</span> : null}
			<span className='size-1.75 rounded-full bg-paper-muted/60' />
		</div>
	)
}

interface PaperBadgeProps {
	tone: 'error' | 'warning' | 'info'
	className: string
	children: ReactNode
}

// The ring is the colour of the page ground, so the badge looks cut out of the paper.
function PaperBadge({ tone, className, children }: PaperBadgeProps) {
	return (
		<span className={cn('absolute flex size-11.5 items-center justify-center rounded-full bg-muted dark:bg-sidebar', className)}>
			<span
				className={cn(
					'flex size-9.5 items-center justify-center rounded-full',
					tone === 'error'
						? 'bg-feedback-error-tint text-feedback-error'
						: tone === 'warning'
							? 'bg-feedback-warning-tint text-feedback-warning'
							: 'bg-entity-list text-entity-list-on',
				)}
			>
				{children}
			</span>
		</span>
	)
}
