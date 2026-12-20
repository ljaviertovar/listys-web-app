import type { ReactNode } from 'react'

import BackLink from '@/components/app/back-link'
import { Perforation } from '@/components/commons/perforation'
import { TornPaper } from '@/components/commons/torn-paper'

interface Props {
	/** The receipt's name: the store it was read at, or its fallback name. */
	title: string
	back: { href: string; label: string }
	/** The receipt's status pill. */
	status: ReactNode
	/** When it was uploaded and bought. */
	dates: ReactNode
	/** Interactive receipt details, below the summary. */
	details?: ReactNode
	/** What was read ("12 items", "5 categories", or the photo count when nothing could be read). */
	facts: string[]
	/** The recorded total of a read receipt, already formatted. */
	total?: string | null
	/** Whether the printed ticket shows; a receipt that could not be read keeps only the back link, and its error screen names the page. */
	ticket?: boolean
}

/**
 * The header of a receipt's screen, printed as the receipt itself: the only place in the product where the paper is literal. It
 * keeps the screen header's slots (back link, title, status, facts); the lines under it are work and stay plain cards.
 */
export function ReceiptTicketHeader({ title, back, status, dates, details, facts, total, ticket = true }: Props) {
	return (
		<header
			data-testid='receipt-ticket-header'
			className='mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 pt-5 pb-4 md:px-6 md:pt-6 lg:px-8'
		>
			<BackLink
				href={back.href}
				label={back.label}
				variant='screen'
			/>
			{ticket ? <TornPaper
				surface='card'
				testId='receipt-ticket'
				className='w-full max-w-xl'
			>
				<div className='flex items-start justify-between gap-3'>
					<h1 className='line-clamp-2 min-w-0 font-display text-xl leading-tight font-extrabold break-words'>{title}</h1>
					<div className='shrink-0 pt-0.5'>{status}</div>
				</div>
				<p className='mt-1 font-mono text-xs tracking-wide text-muted-foreground uppercase'>{dates}</p>
				{total || facts.length > 0 ? (
					<>
						<Perforation testId='receipt-summary-top-rule' className='mt-3' />
						<div className='flex items-center justify-between gap-3 py-3'>
							<div className='min-w-0'>
								{total ? <p className='font-mono text-xs tracking-wide text-muted-foreground'>TOTAL</p> : null}
								{facts.length > 0 ? <p data-testid='receipt-ticket-facts' className='mt-0.5 text-xs text-muted-foreground'>{facts.join(' · ')}</p> : null}
							</div>
							{total ? <p data-testid='receipt-ticket-total' className='text-right font-mono text-3xl leading-none font-semibold tabular-nums'>{total}</p> : null}
						</div>
					</>
				) : null}
				{details ? (
					<>
						<Perforation testId='receipt-details-top-rule' />
						{details}
					</>
				) : null}
			</TornPaper> : null}
		</header>
	)
}
