'use client'

import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { RowIcon } from '@/components/commons'
import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowExpand01Icon, Image02Icon } from '@hugeicons/core-free-icons'
import type { Ref } from 'react'

import { Button } from '@/components/ui/button'

import { TicketPhotoControls, TicketPhotoThumbs } from './ticket-photo-tools'
import { TicketPhotoPane } from './ticket-photo-pane'
import type { PhotoView } from './hooks/use-photo-view'

interface TicketPhotoRowProps {
	/** Photos the receipt has, known before any of them is signed. */
	count: number
	/** Signed URL of the first photo, when it has loaded. */
	thumbnailUrl: string | undefined
	onOpen: () => void
	triggerRef?: Ref<HTMLButtonElement>
	embedded?: boolean
}

/**
 * The way into the receipt photo, right under the title so it is never buried below the item list: a thumbnail, how many
 * photos there are and one secondary 44px control; both controls open the viewer.
 */
export function TicketPhotoRow({ count, thumbnailUrl, onOpen, triggerRef, embedded = false }: TicketPhotoRowProps) {
	const plural = count === 1 ? 'photo' : 'photos'
	const Surface = embedded ? 'div' : Card

	return (
		<Surface
			{...(!embedded && { size: 'receipt' as const })}
			data-testid='ticket-photo-row'
		>
			<div className='flex min-h-14 w-full items-center gap-2'>
				<Button type='button' variant='ghost' size='row' onClick={onOpen} className='min-w-0 flex-1'>
					{embedded ? <RowIcon icon={Image02Icon} tone='primary' size='md' /> : (
						<span className='relative flex h-13 w-10 shrink-0 flex-col gap-1 overflow-hidden rounded-xl bg-gradient-to-b from-white to-slate-100 px-1.25 py-1.5 ring-1 ring-slate-900/8 ring-inset'>
							{thumbnailUrl ? (
								// eslint-disable-next-line @next/next/no-img-element -- a short-lived signed storage URL, not an optimisable asset
								<img src={thumbnailUrl} alt='' className='absolute inset-0 size-full object-cover' />
							) : (
								// Until the photo has signed (or when it cannot be shown), a sketch of a receipt stands in for it.
								<>
									<i className='block h-1 rounded-xs bg-slate-300' />
									<i className='block h-1 w-[70%] rounded-xs bg-slate-300' />
									<i className='block h-1 rounded-xs bg-slate-300' />
								</>
							)}
						</span>
					)}
					<span className='flex min-w-0 flex-1 flex-col items-start gap-0.5 font-sans'>
						<span className={embedded ? 'font-display text-sm leading-normal font-semibold' : 'font-display text-base leading-normal font-semibold'}>Receipt Photo</span>
						<span className={embedded ? 'text-xs text-muted-foreground' : 'text-sm leading-[1.2] text-muted-foreground'}>
							<b className='font-mono font-medium text-foreground tabular-nums'>{count}</b> {plural} · Tap to enlarge
						</span>
					</span>
				</Button>
				<Button
					ref={triggerRef}
					type='button'
					variant={embedded ? 'ghost' : 'secondary'}
					size='icon-xl'
					onClick={onOpen}
					aria-label={`View receipt ${plural}, ${count} ${plural}`}
				>
					<HugeiconsIcon icon={ArrowExpand01Icon} strokeWidth={1.8} aria-hidden='true' className='size-4.5' />
				</Button>
			</div>
		</Surface>
	)
}

interface TicketPhotoPanelProps {
	urls: string[]
	/** Photos the receipt has, known before any of them is signed. */
	count: number
	view: PhotoView
	error?: string | null
	onOpenFullScreen: () => void
	triggerRef?: Ref<HTMLButtonElement>
}

/**
 * The receipt photo beside the items on a wide screen, so it never scrolls out of reach: a dark stage with the zoom, rotate and fit
 * controls over it, the strip of shots when there are several, and a way into the full-screen viewer. The page keeps it in view while
 * the long list scrolls. Phones use the one-line `TicketPhotoRow` instead.
 */
export function TicketPhotoPanel({ urls, count, view, error, onOpenFullScreen, triggerRef }: TicketPhotoPanelProps) {
	return (
		<Card
			size='receipt'
			role='region'
			data-testid='ticket-photo-panel'
			aria-label={count === 1 ? 'Receipt photo' : 'Receipt photos'}
		>
			<CardHeader inset='compact'><div className='flex items-center gap-3'>
				<RowIcon icon={Image02Icon} tone='ocr' size='lg' testId='ticket-photo-panel-icon' />
				<h2 className='min-w-0 flex-1 truncate font-display text-base leading-normal font-semibold '>
					{count === 1 ? 'Receipt Photo' : 'Receipt Photos'}
				</h2>
				<Button
					ref={triggerRef}
					type='button'
					onClick={onOpenFullScreen}
					variant='secondary'
					size='lg'
				>
					<HugeiconsIcon
						icon={ArrowExpand01Icon}
						strokeWidth={1.8}
						className='size-4.5'
					/>
					Open Full Screen
				</Button>
			</div>

			</CardHeader><CardContent inset='compact'>
			<div className='relative flex h-[420px] flex-col overflow-hidden rounded-2xl bg-ink'>
				<TicketPhotoPane
					url={urls[view.index]}
					alt={`Receipt photo ${view.index + 1} of ${Math.max(count, 1)}`}
					zoom={view.zoom}
					rotation={view.rotation}
					onZoomChange={view.setZoom}
					onDoubleTap={view.toggleZoom}
					emptyMessage={error ?? undefined}
					className='p-3'
				/>
				{urls.length > 0 ? (
					<TicketPhotoControls
						view={view}
						className='absolute bottom-3 left-1/2 w-max -translate-x-1/2 gap-2 rounded-2xl bg-slate-900/80 p-1.5 backdrop-blur lg:justify-center lg:gap-2'
					/>
				) : null}
			</div>

			{urls.length > 1 ? (
				<div className='flex items-center justify-between gap-3'>
					<TicketPhotoThumbs
						urls={urls}
						current={view.index}
						onSelect={view.select}
						layout='horizontal'
						tone='light'
						className='px-0 py-0.5'
					/>
					<span
						aria-hidden='true'
						className='font-mono text-xs font-medium text-muted-foreground tabular-nums'
					>
						{view.index + 1} / {urls.length}
					</span>
				</div>
			) : null}
		</CardContent></Card>
	)
}
