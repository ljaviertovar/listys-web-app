'use client'

import { useState } from 'react'

import { LoadingState, SheetDialog, type DataFact } from '@/components/commons'
import { ItemQuantityChip } from '@/components/features/list-items/item-quantity-chip'
import { TicketPhotoRow } from '@/components/features/tickets/photo/ticket-photo-entry'
import { TicketPhotoViewer } from '@/components/features/tickets/photo/ticket-photo-viewer'
import { usePhotoView } from '@/components/features/tickets/photo/hooks/use-photo-view'
import { useTicketImageUrls } from '@/components/features/tickets/photo/hooks/use-ticket-image-urls'
import { ReceiptDateFacts } from '@/components/features/tickets/receipt/receipt-date-facts'
import { TicketStoreCard } from '@/components/features/tickets/receipt/ticket-store-card'
import { TicketUnreadableState } from '@/components/features/tickets/receipt/ticket-unreadable-state'
import { TicketStatusChip } from '@/components/features/tickets/ticket-status-chip'
import { Card } from '@/components/ui/card'
import { formatCurrency, formatItemName, getReceiptName } from '@/utils'

import { useTripReceiptDetails } from './hooks/use-trip-receipt-details'

interface TripReceiptDetailsSheetProps {
	ticketId: string
	open: boolean
	onOpenChange: (open: boolean) => void
	failed?: boolean
	shoppingSessionId?: string
	testId?: string
}

export function TripReceiptDetailsSheet({
	ticketId,
	open,
	onOpenChange,
	failed = false,
	shoppingSessionId,
	testId = 'trip-receipt-details-sheet',
}: TripReceiptDetailsSheetProps) {
	const { details, loading, error, refresh } = useTripReceiptDetails(ticketId, open)
	const [photoOpen, setPhotoOpen] = useState(false)
	const imagePaths = details?.image_paths?.length ? details.image_paths : details?.image_path ? [details.image_path] : []
	const photos = useTicketImageUrls(ticketId, imagePaths)
	const view = usePhotoView(photos.urls.length)
	// The same name the receipt has on its own screen; "Receipt" alone only while it loads, before its store is known.
	const receiptName = details ? getReceiptName(details) : 'Receipt'
	const unreadable = failed && Boolean(details)
	const noItems = details?.ocr_status === 'completed' && details.items.length === 0
	const hasStoreDetails = Boolean(details?.store || details?.store_suggestion || details?.store_name?.trim())
	const photoCount = imagePaths.length
	const itemCount = details ? details.total_items ?? details.items.length : 0
	const count = failed ? photoCount : itemCount
	const unit = failed ? 'photo' : 'item'
	const facts: Array<DataFact> = details ? [
		{ kind: 'count', value: count, unit: count === 1 ? unit : `${unit}s` },
		{ value: <ReceiptDateFacts uploadedAt={details.created_at ?? null} purchaseDate={details.purchase_date ?? null} testId={`${testId}-dates`} /> },
		...(!failed && details.total_amount != null ? [{ kind: 'total' as const, value: formatCurrency(details.total_amount) }] : []),
	] : []

	return (
		<>
			<SheetDialog
				open={open}
				onOpenChange={onOpenChange}
				title={receiptName}
				aside={failed ? <TicketStatusChip status='failed' /> : undefined}
				facts={facts}
				testId={testId}
			>
				<div
					className='flex flex-col gap-4 px-1 py-1'
					data-testid={`${testId}-content`}
				>
					{loading ? (
						<LoadingState testId={`${testId}-loading`} label='Loading receipt…' />
					) : null}
					{error ? (
						<p
							role='alert'
							className='text-sm text-destructive'
						>
							{error}
						</p>
					) : null}
					{details && !loading ? (
						<>
							{imagePaths.length ? (
								<TicketPhotoRow
									count={imagePaths.length}
									thumbnailUrl={photos.urls[0]}
									onOpen={() => setPhotoOpen(true)}
								/>
							) : null}
							{!unreadable || (noItems && hasStoreDetails) ? <TicketStoreCard
									ticketId={ticketId}
									store={details.store ?? null}
									storeSuggestion={details.store_suggestion ?? null}
									storeName={details.store_name}
									itemsFound={!noItems}
									onStoreUpdated={refresh}
								/> : null}
							{unreadable ? <>
								<TicketUnreadableState
								ocrError={details.ocr_error}
								ticketId={ticketId}
								kind={noItems ? 'no-items' : 'failed'}
								testId={`${testId}-unreadable`}
								shoppingSessionId={shoppingSessionId}
								storeRecognized={hasStoreDetails}
								attemptedAt={details.processed_at ?? null}
								imageStorage={details.image_storage}
								attempts={details.ocr_attempts}
								onRetrySuccess={() => onOpenChange(false)}
								/>
							</> : <><Card
								size='tight'
								data-testid={`${testId}-items`}
							>
								<div className='flex min-w-0 flex-col gap-0.5 px-0.5'>
									<h2 className='font-display text-base leading-normal font-semibold'>Receipt items</h2>
									<span className='text-xs leading-4 text-muted-foreground'>
										<b className='font-mono font-medium text-foreground tabular-nums'>{details.items.length}</b>{' '}
										{details.items.length === 1 ? 'item' : 'items'} found
									</span>
								</div>
								{details.items.length ? (
									<ul className='mt-2 divide-y divide-border overflow-hidden rounded-2xl bg-muted dark:bg-muted/50'>
										{details.items.map(item => (
											<li
												key={item.id}
												data-testid={`${testId}-item-${item.id}`}
												className='flex min-h-14 items-center gap-2 py-1.5 pr-3.5 pl-3.5'
											>
											<ItemQuantityChip quantity={item.quantity} unit={item.unit} testId={`${testId}-item-${item.id}-quantity`} />
												<span className='min-w-0 flex-1 truncate text-sm leading-5 font-semibold'>
													{formatItemName(item.name)}
												</span>
												<span
													className={
														item.price != null
															? 'shrink-0 text-right font-mono text-sm font-medium tabular-nums'
															: 'shrink-0 text-right text-xs text-muted-foreground'
													}
												>
													{item.price != null ? formatCurrency(item.price) : 'No price yet'}
												</span>
											</li>
										))}
									</ul>
								) : (
									<p className='px-1 text-sm text-muted-foreground'>No receipt items were read.</p>
								)}
							</Card>
							{details.total_amount != null ? (
								<Card
									size='tight'
									data-testid={`${testId}-total`}
								>
									<div className='flex items-center justify-between gap-3'>
										<span className='text-sm text-muted-foreground'>Receipt total</span>
										<strong className='font-mono text-lg tabular-nums'>{formatCurrency(details.total_amount)}</strong>
									</div>
								</Card>
							) : null}</>}
						</>
					) : null}
				</div>
			</SheetDialog>
			<TicketPhotoViewer
				open={photoOpen}
				onOpenChange={setPhotoOpen}
				nested
				title={receiptName}
				urls={photos.urls}
				view={view}
				error={photos.error}
			/>
		</>
	)
}
