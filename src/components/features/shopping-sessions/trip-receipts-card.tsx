'use client'

import { useReducer } from 'react'
import Link from 'next/link'
import { HugeiconsIcon } from '@hugeicons/react'
import { Alert02Icon, Attachment01Icon, CheckmarkCircle02Icon, Loading03Icon, ShoppingBag03Icon, Upload06Icon } from '@hugeicons/core-free-icons'

import { RowIcon, StatusCard, WarningAlert } from '@/components/commons'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { AlertDescription, AlertTitle } from '@/components/ui/alert'
import { ResumeUploadButton, UploadTicketDialog } from '@/components/features/tickets'
import type { TicketSessionCandidate } from '@/lib/api/endpoints'

import type { TripReceiptState } from './helpers/get-trip-receipt-state'
import { getTripReceiptCard } from './helpers/get-trip-receipt-card'
import { createTripReceiptFlow, tripReceiptFlowReducer } from './helpers/trip-receipt-flow'
import { TripReceiptReview } from './trip-receipt-review'
import { TripReceiptReadingListener } from './trip-receipt-reading-listener'

interface TripReceiptsCardProps {
	state: Exclude<TripReceiptState, { kind: 'attached' }>
	justSaved?: boolean
	itemCount: number
	listName: string
	trip?: TicketSessionCandidate
	/** Opens the upload sheet when the saved-trip flow continues directly to receipt upload. */
	openAddOnLoad?: boolean
	testId?: string
}

export function TripReceiptsCard({ state, justSaved = false, itemCount, listName, trip, openAddOnLoad = false, testId = 'trip-receipts-card' }: TripReceiptsCardProps) {
	const canManage = Boolean(trip)
	const [flow, dispatch] = useReducer(tripReceiptFlowReducer, openAddOnLoad && Boolean(trip), createTripReceiptFlow)
	const card = getTripReceiptCard({ state, justSaved, canManage, itemCount, listName })
	const saved = state.kind === 'none' && justSaved
	const cardState = state.kind === 'none' ? saved ? 'saved' : 'no-receipt' : state.kind
	const headingId = `${testId}-title`
	const actions = card.actions.map(action => {
		switch (action) {
			case 'upload': return (
				<Button key={action} type='button' size='lg' onClick={() => dispatch({ type: 'upload-new' })}>
					<HugeiconsIcon icon={state.kind === 'none' ? Attachment01Icon : Upload06Icon} strokeWidth={1.8} className='size-4' aria-hidden='true' />
					{state.kind === 'none' ? 'Attach Receipt' : 'Upload Receipt'}
				</Button>
			)
			case 'review': return state.kind === 'read' ? <Button key={action} type='button' variant='ghost' size='lg' onClick={() => dispatch({ type: 'review', ticketId: state.ticketId })}>Review Receipt</Button> : null
			case 'resume-upload': return state.kind === 'incomplete' ? <ResumeUploadButton key={action} ticketId={state.ticketId} label='Retry Upload' /> : null
			case 'open-receipt': return state.kind === 'failed' || state.kind === 'review' || state.kind === 'incomplete' ? <Button key={action} asChild variant='outline' size='lg'><Link href={`/tickets/${state.ticketId}`}>Open Receipt</Link></Button> : null
			case 'view-trip': return trip ? <Button key={action} asChild variant='secondary' size='default'><Link href={`/shopping/${trip.id}?details=1&from=trip-saved`}>View Trip</Link></Button> : null
		}
	})
	return (
		<section data-testid={testId} data-state={cardState}>
			{saved ? <Card size='receipt' data-testid='trip-saved-card' aria-labelledby={headingId}>
					<div className='flex flex-col items-center text-center'>
						<RowIcon icon={ShoppingBag03Icon} tone='success' size='saved' testId='trip-saved-icon' />
						<h1 id={headingId} className='mt-[18px] font-display text-lg leading-[1.39] font-semibold tracking-tight'>{card.title}</h1>
						<p className='mt-1.5 max-w-70 text-sm leading-normal text-muted-foreground dark:text-muted-foreground'>{card.message}</p>
						<WarningAlert testId='trip-saved-no-receipt' iconTestId='trip-saved-no-receipt-icon' className='mt-[18px]'><AlertTitle>No receipt yet</AlertTitle><AlertDescription>Having no receipt never leaves the trip incomplete.</AlertDescription></WarningAlert>
						<div className='mt-[18px] flex w-full flex-col gap-2'>{actions}</div>
						<p className='mt-3.5 max-w-70 text-xs leading-[1.4] text-muted-foreground dark:text-muted-foreground'>You can add a receipt later from Trips, with no deadline.</p>
					</div>
				</Card> : state.kind === 'none' ? <WarningAlert testId={`${testId}-state`} iconTestId='trip-no-receipt-icon'>
					<AlertTitle id={headingId} tabIndex={-1}>No receipt</AlertTitle>
					<AlertDescription>{card.message}</AlertDescription>
					{actions.length ? <div className='col-start-2 mt-2 flex gap-2'>{actions}</div> : null}
				</WarningAlert> : <StatusCard testId={`${testId}-state`} headingId={headingId}
				tone={state.kind === 'reading' ? 'info' : state.kind === 'read' ? 'success' : state.kind === 'failed' ? 'danger' : 'warning'}
				icon={state.kind === 'reading' ? Loading03Icon : state.kind === 'read' ? CheckmarkCircle02Icon : Alert02Icon}
				spinning={state.kind === 'reading'} title={card.title} description={card.message} actions={actions.length ? actions : undefined} />}
			{state.kind === 'reading' ? <TripReceiptReadingListener ticketId={state.ticketId} /> : null}
			{trip ? <>
				<UploadTicketDialog trigger={null} open={flow.upload} onOpenChange={open => dispatch({ type: 'set-upload', open })} shoppingSessionId={trip.id} />
				{flow.reviewTicketId ? <TripReceiptReview key={flow.reviewTicketId} ticketId={flow.reviewTicketId} trip={trip} onClose={() => dispatch({ type: 'close-review' })} /> : null}
			</> : null}
		</section>
	)
}
