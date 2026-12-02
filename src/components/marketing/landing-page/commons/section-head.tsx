import type { ReactNode } from 'react'

import { cn } from '@/utils'

type SectionHeadProps = {
	title: ReactNode
	description: ReactNode
	/** `row` lays title and text across the width on desktop; `stack` keeps them in one column (a sticky side column). */
	layout?: 'row' | 'stack'
	/** The display size of the title: `lg` for the side columns, `default` for full-width heads. */
	titleSize?: 'default' | 'lg' | 'faq'
	testId: string
}

const TITLE_SIZES = {
	default: 'text-[clamp(36px,4.8vw,64px)] leading-[0.96]',
	lg: 'max-w-[12ch] text-[clamp(38px,5.2vw,72px)] leading-[0.94]',
	faq: 'max-w-[9ch] text-[clamp(36px,4.6vw,60px)] leading-[0.96]',
} as const

/** A landing section's printed head: the display title and one paragraph. */
export function SectionHead({ title, description, layout = 'row', titleSize = 'default', testId }: SectionHeadProps) {
	const heading = (
		<h2 className={cn('font-extrabold tracking-[-0.04em] text-paper-ink', TITLE_SIZES[titleSize])}>{title}</h2>
	)

	if (layout === 'stack') {
		return (
			<div data-testid={testId}>
				{heading}
				<p className='mt-6 max-w-[28em] text-lg leading-relaxed text-pretty'>{description}</p>
			</div>
		)
	}

	return (
		<div
			data-testid={testId}
			className='mb-11 grid gap-4.5 md:mb-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)] lg:items-end lg:gap-8'
		>
			{heading}
			<p className='max-w-[30em] text-base leading-relaxed text-pretty md:text-lg'>{description}</p>
		</div>
	)
}
