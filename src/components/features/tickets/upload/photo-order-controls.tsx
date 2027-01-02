'use client'

import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowLeft01Icon, ArrowRight01Icon } from '@hugeicons/core-free-icons'

import { Button } from '@/components/ui/button'

interface Props {
	/** Where the photo is now (0-based) and how many there are. */
	index: number
	count: number
	label: string
	onMove: (step: -1 | 1) => void
}

/** Two buttons that move a photo one place earlier or later: a tap, a click or the keyboard (Tab, then Enter or Space) all work. */
export function PhotoOrderControls({ index, count, label, onMove }: Props) {
	if (count < 2) return null
	return (
		<div role='group' aria-label={`Move ${label}`} className='flex gap-1'>
			<Button
				type='button'
				variant='outline'
				size='icon-lg'
				disabled={index === 0}
				onClick={() => onMove(-1)}
				aria-label={`Move ${label} earlier`}
				data-testid='photo-move-earlier'
			>
				<HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={1.8} className='size-4.5' />
			</Button>
			<Button
				type='button'
				variant='outline'
				size='icon-lg'
				disabled={index === count - 1}
				onClick={() => onMove(1)}
				aria-label={`Move ${label} later`}
				data-testid='photo-move-later'
			>
				<HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={1.8} className='size-4.5' />
			</Button>
		</div>
	)
}
