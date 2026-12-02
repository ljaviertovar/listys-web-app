import type { ReactNode } from 'react'

import { cn } from '@/utils'

const TONES = {
	muted: 'text-paper-muted',
	ink: 'text-paper-ink',
	scan: 'text-scan-strong',
	'on-dark': 'text-night-text',
	'on-dark-muted': 'text-night-muted',
	// On an app card (the money stamp): these two follow the card through both themes, unlike the paper tones.
	'card-muted': 'text-muted-foreground',
	store: 'text-entity-store-text',
} as const

const SIZES = {
	default: 'text-xs tracking-widest',
	sm: 'text-[11px] tracking-widest',
} as const

type MonoLabelProps = {
	children: ReactNode
	tone?: keyof typeof TONES
	/** `sm` is the 11px printed stub label: the phone layout and a stamp's captions. */
	size?: keyof typeof SIZES
	as?: 'span' | 'p'
	testId?: string
	/** External layout only (margins, placement). */
	className?: string
}

/** The receipt's printed voice: every column head, figure caption and printed figure on the landing is set in it. */
export function MonoLabel({ children, tone = 'muted', size = 'default', as: Tag = 'span', testId, className }: MonoLabelProps) {
	return (
		<Tag
			data-testid={testId}
			className={cn(
				'font-mono font-medium uppercase',
				SIZES[size],
				TONES[tone],
				className,
			)}
		>
			{children}
		</Tag>
	)
}
