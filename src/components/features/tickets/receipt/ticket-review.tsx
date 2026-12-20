'use client'

import { PageContainer } from '@/components/app'
import { Card, CardContent, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { cn } from '@/utils'
import type { TicketItem } from '@/types'

import { LinkItemDialog } from '../add-to-list/link-item-dialog'
import { MergeToBaseListDialog } from '../add-to-list/merge-to-base-list-dialog'
import { ReceiptTicketHeader } from './receipt-ticket-header'
import { TicketStatusChip } from '../ticket-status-chip'
import { TicketCompareDialog } from './ticket-compare-dialog'
import { TicketItemsCard } from './ticket-items-card'
import { TicketSelectionBar } from './ticket-selection-bar'
import { TicketPhotoPanel, TicketPhotoRow } from '../photo/ticket-photo-entry'
import { TicketPhotoViewer } from '../photo/ticket-photo-viewer'
import { usePhotoView } from '../photo/hooks/use-photo-view'
import { useTicketImageUrls } from '../photo/hooks/use-ticket-image-urls'
import { useTicketSelection } from './hooks/use-ticket-selection'
import { useReceiptTriage } from './hooks/use-receipt-triage'
import { buildSelectionBreakdown } from './helpers/receipt-selection-breakdown'
import type { TicketStatus } from '../helpers/ticket-status'
import { getReceiptAttachmentVisibility } from '../attach/helpers/receipt-attachment-visibility'

interface Props {
	ticketId: string
	title: string
	imagePaths: string[]
	items: TicketItem[]
	status: TicketStatus
	ocrError?: string | null
	storeConfirmed: boolean
	/** The receipt's date as the page shows it, for the summary that follows a save. */
	receiptDate?: string | null
	attachedSession?: { id: string; name: string; status: string | null } | null
	metadata: Pick<ComponentProps<typeof ReceiptTicketHeader>, 'dates' | 'facts' | 'total'>
	storeDetails?: ReactNode
	/** Replaces the items card when the receipt gave nothing to review (it could not be read, or had no lines). */
	unreadable?: ReactNode
	spendingPreference?: ReactNode
	/** Whether the printed ticket shows; by default it does not when `unreadable` takes over and names the screen. */
	showTicket?: boolean
	/** Something to settle about the whole receipt, above its content. */
	notice?: ReactNode
	/** What follows the items (the summary and the receipt's actions), rendered on the server by the page. */
	children?: ReactNode
}

/**
 * Everything on the receipt screen that has to agree about the same state: the photo (a one-line row on a phone, a panel beside the
 * items from `lg`) and the two photo views, the items with their selection, and the bar and dialog that act on it. The compare view
 * edits the very selection the page shows, and the panel and the full-screen viewer share the photo being looked at.
 */
export function TicketReview({ ticketId, title, imagePaths, items, status, ocrError, storeConfirmed, receiptDate = null, attachedSession = null, metadata, storeDetails, unreadable, spendingPreference, showTicket = !unreadable, notice, children }: Props) {
	const router = useRouter()
	const selection = useTicketSelection(items)
	const photos = useTicketImageUrls(ticketId, imagePaths)
	const view = usePhotoView(photos.urls.length)
	const mobilePhotoTriggerRef = useRef<HTMLButtonElement>(null)
	const desktopPhotoTriggerRef = useRef<HTMLButtonElement>(null)
	const [viewerOpen, setViewerOpen] = useState(false)
	const [compareOpen, setCompareOpen] = useState(false)
	const [mergeOpen, setMergeOpen] = useState(false)
	const [saving, setSaving] = useState(false)
	const [attachedOverride, setAttachedOverride] = useState<{ id: string; name: string; status: string } | null>(null)
	const attached = attachedSession ?? attachedOverride
	const triage = useReceiptTriage({ ticketId, items, status, attached: !!attached })
	const breakdown = useMemo(
		() => buildSelectionBreakdown(triage.status === 'ready' ? triage.triage : [], selection.selectedIds),
		[triage.status, triage.triage, selection.selectedIds],
	)

	const canSelect = status === 'completed'
	const attachmentVisibility = getReceiptAttachmentVisibility(!!attached)
	const canCompare = status === 'completed' && items.length > 0
	const hasPhotos = imagePaths.length > 0
	const photoInPaper = hasPhotos && showTicket && !unreadable
	const contentRow = !showTicket && storeDetails ? 'lg:row-start-2' : 'lg:row-start-1'

	const openCompare = () => {
		setViewerOpen(false)
		setCompareOpen(true)
	}
	const handleCompareOpenChange = (open: boolean) => {
		setCompareOpen(open)
		if (!open) {
			window.setTimeout(() => {
				const trigger = !photoInPaper && window.matchMedia('(min-width: 64rem)').matches
					? desktopPhotoTriggerRef.current
					: mobilePhotoTriggerRef.current
				trigger?.focus()
			}, 0)
		}
	}

	// The summary sheet that follows a save offers "View List"; the receipt only forgets what was sent.
	const handleMergeSuccess = () => {
		selection.clear()
		triage.clearDecisions()
	}

	const photoRow = hasPhotos ? (
		<TicketPhotoRow
			count={imagePaths.length}
			thumbnailUrl={photos.urls[0]}
			onOpen={() => setViewerOpen(true)}
			triggerRef={mobilePhotoTriggerRef}
			embedded={photoInPaper}
		/>
	) : null

	return (
		<>
			<ReceiptTicketHeader
				{...metadata}
				title={title}
				back={{ href: '/tickets', label: 'Back to Receipts' }}
				status={<TicketStatusChip status={status} />}
				ticket={showTicket}
				details={showTicket && (storeDetails || photoRow || spendingPreference) ? (
					<div className='pt-3'>
						{storeDetails ? <div className='py-2'>{storeDetails}</div> : null}
						{storeDetails && (photoInPaper || spendingPreference) ? <div className='pl-12'><Separator /></div> : null}
						{photoInPaper ? <div className='py-2'>{photoRow}</div> : null}
						{photoInPaper && spendingPreference ? <div className='pl-12'><Separator /></div> : null}
						{spendingPreference ? <div className='py-3'>{spendingPreference}</div> : null}
					</div>
				) : null}
			/>
			<PageContainer>
				{notice ? <div className='mb-4'>{notice}</div> : null}
				<div
					data-testid='ticket-review'
					className='flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start lg:gap-6'
				>
					{unreadable && photoRow ? <div className='lg:hidden'>{photoRow}</div> : null}
					{!showTicket && storeDetails ? <div className='min-w-0 lg:col-span-2 lg:row-start-1'>{storeDetails}</div> : null}

					<div className={cn('min-w-0 lg:col-start-1', contentRow)}>
						{unreadable ?? <TicketItemsCard
							ticketId={ticketId}
							items={items}
							status={status}
							ocrError={ocrError}
							selection={selection}
							canSelect={canSelect}
							triage={triage}
							footer={
								canSelect && attachmentVisibility.showSelectionBar ? (
									<TicketSelectionBar
										count={selection.count}
										total={selection.total}
										onClear={selection.clear}
										onAdd={() => setMergeOpen(true)}
										breakdown={breakdown}
										saving={saving}
									/>
								) : null
							}
						/>}
					</div>

					{/* From `lg` the summary stays in view beside the list. */}
					<div className={cn('flex min-w-0 flex-col gap-4 lg:sticky lg:top-4 lg:col-start-2', contentRow)}>
						{unreadable && hasPhotos ? (
							<div className='hidden lg:block'>
								<TicketPhotoPanel
									urls={photos.urls}
									count={imagePaths.length}
									view={view}
									error={photos.error}
									onOpenFullScreen={() => setViewerOpen(true)}
								triggerRef={desktopPhotoTriggerRef}
								/>
							</div>
						) : null}
						{attached ? (
							<Card data-testid='ticket-attached-state'><CardContent>
								<CardTitle><h2>Attached to {attached.name}</h2></CardTitle>
								<Button asChild variant='link' size='default'><Link href={`/shopping/${attached.id}`}>View trip</Link></Button>
							</CardContent></Card>
						) : null}
						{children}
					</div>

					<TicketPhotoViewer
						open={viewerOpen}
						onOpenChange={setViewerOpen}
						title={title}
						urls={photos.urls}
						view={view}
						error={photos.error}
						onCompare={canCompare ? openCompare : undefined}
					/>
					{canCompare ? (
						<TicketCompareDialog
							open={compareOpen}
							onOpenChange={handleCompareOpenChange}
							title={title}
							urls={photos.urls}
							view={view}
							items={items}
							selection={selection}
							triage={triage}
							canSelect={canSelect}
							onAddToList={() => setMergeOpen(true)}
							breakdown={breakdown}
							saving={saving}
						/>
					) : null}

					{triage.status === 'ready' ? <LinkItemDialog {...triage.actions.linkDialog} listName={triage.baseList?.name} /> : null}

					{attachmentVisibility.showMergeDialog ? <MergeToBaseListDialog
						open={mergeOpen}
						onOpenChange={setMergeOpen}
						ticketId={ticketId}
						defaultBaseListId={triage.baseList?.id}
						selectedItemIds={Array.from(selection.selectedIds)}
						lines={items}
						initialDecisions={triage.baseList ? { baseListId: triage.baseList.id, decisions: triage.decisions } : null}
						storeConfirmed={storeConfirmed}
						breakdown={breakdown}
						receipt={{ name: title, date: receiptDate }}
						onSavingChange={setSaving}
						onSuccess={handleMergeSuccess}
						onReceiptAttached={sessionId => {
							setAttachedOverride({ id: sessionId, name: 'your trip', status: 'active' })
							router.refresh()
						}}
					/> : null}
				</div>
			</PageContainer>
		</>
	)
}
