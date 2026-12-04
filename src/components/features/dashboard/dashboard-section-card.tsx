import type { ReactNode } from 'react'

import { Card } from '@/components/ui/card'
import { ViewAllLink } from './view-all-link'

interface Props {
	testId: string
	title: string
	/** The section's own page, when it has one. */
	viewAll?: { href: string; noun: string; testId: string }
	/** Beside the title in place of "View all": a count or a short status. */
	aside?: ReactNode
	children: ReactNode
	cardSize?: 'dashboard' | 'dashboard-compact'
}

/**
 * Shared shell of dashboard sections: each white card contains its title, a "View all" link or a short status, and rows.
 */
export function DashboardSectionCard({ testId, title, viewAll, aside, children, cardSize = 'dashboard' }: Props) {
	return (
		<section
			data-testid={testId}
			aria-labelledby={`${testId}-title`}
			className='flex h-full min-w-0 flex-col'
		>
			<Card
				size={cardSize}
				className='flex-1'
			>
				<div className='flex min-h-10 items-center gap-3 px-2'>
					<h2
						id={`${testId}-title`}
						className='min-w-0 flex-1 font-display text-base leading-6 font-semibold'
					>
						{title}
					</h2>
					{viewAll ? <ViewAllLink {...viewAll} /> : aside}
				</div>
				{children}
			</Card>
		</section>
	)
}
