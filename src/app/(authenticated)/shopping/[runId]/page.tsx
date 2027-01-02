// AttachmentIcon and AttachmentOffIcon exist only in Hugeicons 4; every other icon stays on 3.x so none of them is redrawn.
import { AttachmentIcon, AttachmentOffIcon } from '@hugeicons/core-free-icons-v4'
import { Store03Icon } from '@hugeicons/core-free-icons'
import { getItemPurchaseStats } from '@/components/features/base-lists/items/helpers/item-purchase-stats'
import { notFound, redirect } from 'next/navigation'
import { HugeiconsIcon } from '@hugeicons/react'

import { ActiveShoppingBadge, BackLink, PageContainer, PageHeader, TripNavigationMarker } from '@/components/app'
import { Badge } from '@/components/ui/badge'
import { EntityLabel } from '@/components/commons'
import { AddItemSheet } from '@/components/features/list-items'
import { ShareListDialog } from '@/components/features/sharing'
import {
	SessionSummaryCard,
	TripReceiptsCard,
	TripReceiptSummary,
	getTripReceiptState,
	getTripStores,
	ShoppingSessionActions,
	ShoppingSessionItems,
	ShoppingSessionRealtimeListener,
	buildSessionPriceEstimate,
	summarizeCheckedEstimate,
	resolveSessionBackLink,
	TripSyncStatus,
} from '@/components/features/shopping-sessions'
import { itemsForSessionProgress, purchasedTripItems } from '@/components/features/shopping-sessions/helpers/split-session-sections'
import { getShoppingSession } from '@/lib/server/services/shopping-sessions.service'
import { sessionIdParamsSchema } from '@/lib/validations/api/common'
import { buildItemStoreSummary } from '@/components/features/base-lists/items/helpers/item-store-summary'
import { createClient } from '@/lib/supabase/server'
import type { TicketSessionCandidate } from '@/lib/api/endpoints'
import type { ShoppingSessionWithItems, TripReceipt } from '@/types'
import { formatTripDate } from '@/utils'

type SearchParams = {
	from?: string | string[]
	list?: string | string[]
	started?: string | string[]
	receipt?: string | string[]
	details?: string | string[]
}

export default async function ShoppingRunPage({
	params,
	searchParams,
}: {
	params: Promise<{ runId: string }>
	searchParams: Promise<SearchParams>
}) {
	const { runId } = await params
	const query = await searchParams
	const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)
	const showDetails = first(query.details) === '1'
	const supabase = await createClient()
	const {
		data: { user },
	} = await supabase.auth.getUser()
	if (!user) redirect('/auth/signin')
	const parsedSession = sessionIdParamsSchema.safeParse({ sessionId: runId })
	if (!parsedSession.success) notFound()
	const shoppingSession = await getShoppingSession(parsedSession.data.sessionId).catch(() => notFound())
	const run = shoppingSession as ShoppingSessionWithItems & {
		base_list?: { name?: string | null; user_id?: string | null } | null
		store?: { id: string; name: string } | null
		receipts?: TripReceipt[]
	}
	const receipts = run.receipts ?? []
	const isCompleted = run.status === 'completed'
	const baseListId = run.base_list_id
	const baseListName = run.base_list?.name ?? run.name
	const isListOwner = run.base_list?.user_id === user.id
	const ranTrip = run.user_id === user.id
	const { href: backHref, label: backLabel } = resolveSessionBackLink(first(query.from), first(query.list))
	const items = isCompleted ? purchasedTripItems(run.items) : run.items
	const progressItems = itemsForSessionProgress(run.items, Boolean(run.store_id))
	const checkedCount = isCompleted ? items.length : progressItems.filter(item => item.checked).length
	const totalCount = items.length
	const progressTotal = progressItems.length
	const trip: TicketSessionCandidate | undefined = ranTrip
		? {
				id: runId,
				name: run.name,
				status: isCompleted ? 'completed' : 'active',
				started_at: run.started_at ?? null,
				completed_at: run.completed_at ?? null,
				store: run.store ?? null,
				base_list: { id: baseListId ?? '', name: baseListName },
				checked_count: checkedCount,
				item_count: totalCount,
			}
		: undefined
	// These reads only supply display data; opening the trip never learns prices or attaches anything.
	const [pricesResult, pendingResult] = await Promise.all([
		baseListId
			? supabase
					.from('base_list_items')
					.select(
						'normalized_name, average_price, purchase_count, first_seen_at, last_purchased_at, usual_store_source, usual_store:stores!base_list_items_usual_store_id_fkey(id, name), store_stats:base_list_item_store_stats(store_id, purchase_count, last_purchased_at, last_price, last_price_at, last_quantity, last_unit, store:stores(id, name))',
					)
					.eq('base_list_id', baseListId)
			: Promise.resolve({ data: null }),
		ranTrip
			? supabase
					.from('tickets')
					.select('id, ocr_status, total_items, total_amount, review_reason, created_at, store:stores(id, name)')
					.eq('user_id', user.id)
					.eq('uploaded_from_session_id', runId)
					.is('shopping_session_id', null)
					.is('base_list_id', null)
					.order('created_at', { ascending: false })
			: Promise.resolve({ data: null }),
	])
	const priceEstimate = buildSessionPriceEstimate(isCompleted ? items : progressItems, pricesResult.data ?? [])
	const checkedEstimate = summarizeCheckedEstimate(isCompleted ? items : progressItems, priceEstimate.priceByItemId)
	const storeInfoByName = new Map(
		(pricesResult.data ?? []).map(item => [
			item.normalized_name,
			{
				...buildItemStoreSummary(item.store_stats, item.usual_store, item.usual_store_source),
				purchaseStats: getItemPurchaseStats({
					purchase_count: item.purchase_count ?? 0,
					first_seen_at: item.first_seen_at,
					last_purchased_at: item.last_purchased_at,
				}),
			},
		]),
	)
	const storeInfoByItemId = Object.fromEntries(
		items.flatMap(item => {
			const info = storeInfoByName.get(item.normalized_name ?? '')
			return info ? [[item.id, info]] : []
		}),
	)
	const pending = pendingResult.data ?? []
	const backToSaved = first(query.from) === 'trip-saved' && isCompleted && receipts.length === 0 && pending.length === 0
	const receiptState = getTripReceiptState({ receipts, pendingReceipt: pending[0] })
	const stores = getTripStores(run.store, receipts)
	const when = run.completed_at ?? run.started_at
	const date = when ? new Date(when) : null
	const attachedEntries = receipts.map(receipt => ({ ...receipt, attached: true }))
	const activeEntries = [
		...pending.map(receipt => ({
			id: receipt.id,
			attached: false,
			ocr_status: receipt.ocr_status,
			store: receipt.store,
			items_count: receipt.total_items ?? 0,
			total_amount: receipt.total_amount,
		})),
		...attachedEntries,
	]
	if (isCompleted && receipts.length === 0 && pending.length === 0 && !showDetails) {
		return (
			<>
				<TripNavigationMarker
					completed
					pathname={`/shopping/${runId}`}
				/>
				<PageContainer>
					<div className='mx-auto flex w-full max-w-xl flex-col gap-4'>
						<BackLink
							href={resolveSessionBackLink('trips', first(query.list)).href}
							label='Back to Trips'
							variant='screen'
						/>
						<div className='-mt-4'>
							<TripSyncStatus
								sessionId={runId}
								items={run.items}
								active={false}
							/>
						</div>
						<TripReceiptsCard
							state={{ kind: 'none' }}
							justSaved
							itemCount={checkedCount}
							listName={baseListName}
							trip={trip}
							openAddOnLoad={first(query.receipt) === 'add'}
						/>
					</div>
				</PageContainer>
			</>
		)
	}
	return (
		<>
			<TripNavigationMarker
				completed={isCompleted}
				pathname={`/shopping/${runId}`}
			/>
			<PageHeader
				layout='detail'
				entity='trip'
				back={
					backToSaved
						? { href: resolveSessionBackLink('trips', first(query.list)).href, label: 'Back to Trips' }
						: { href: backHref, label: backLabel }
				}
				title={run.name}
				aside={
					isCompleted ? (
						<Badge
							variant='completed'
							dot
						>
							Completed
						</Badge>
					) : (
						<ActiveShoppingBadge />
					)
				}
				chips={[
					stores[0] ? (
						<EntityLabel
							key='store'
							name={stores[0].name}
							testId={`trip-store-${stores[0].id}`}
						/>
					) : null,
					stores.length > 1 ? (
						<Badge
							key='more-stores'
							variant='outline'
						>
							<HugeiconsIcon
								icon={Store03Icon}
								strokeWidth={1.8}
								aria-hidden='true'
							/>
							+{stores.length - 1} {stores.length === 2 ? 'store' : 'stores'}
						</Badge>
					) : null,
					isCompleted ? (
						<Badge
							key='receipt'
							variant={receipts.length ? 'outline' : 'warning'}
						>
							<HugeiconsIcon
								icon={receipts.length ? AttachmentIcon : AttachmentOffIcon}
								strokeWidth={1.8}
								aria-hidden='true'
							/>
							{receipts.length > 1
								? `${receipts.length} receipts attached`
								: receipts.length
									? 'Receipt attached'
									: 'No receipt attached'}
						</Badge>
					) : null,
				]}
				facts={
					isCompleted
						? [date ? { value: `Completed on ${formatTripDate(date)}` } : null]
						: run.store_id
							? [{ value: `${progressTotal} of ${totalCount} items` }]
							: undefined
				}
				count={!isCompleted && !run.store_id ? { value: totalCount, one: 'item', many: 'items' } : undefined}
			/>
			<PageContainer className='pb-[calc(7rem+max(1.125rem,env(safe-area-inset-bottom)))] lg:pb-20'>
				<div className='flex w-full max-w-3xl flex-col gap-6'>
					<div className='-mt-4'>
						<TripSyncStatus
							sessionId={runId}
							items={run.items}
							active={!isCompleted}
						/>
					</div>
					{!isCompleted ? (
						<ShoppingSessionActions
							sessionId={runId}
							checked={checkedCount}
							total={progressTotal}
							baseListId={baseListId}
							listName={baseListName}
							storeId={run.store_id}
							isOwner={isListOwner}
							canAttachReceipt={Boolean(trip)}
						/>
					) : null}
					{!isCompleted && totalCount > 0 ? (
						<div className='-mt-4'>
							<SessionSummaryCard
								mode='active'
								sessionId={runId}
								activeItemScope={run.store_id ? 'current-store' : 'all'}
								priceByItemId={Object.fromEntries(priceEstimate.priceByItemId)}
								checked={checkedCount}
								total={progressTotal}
								estimate={priceEstimate.pricedCount > 0 ? checkedEstimate : undefined}
							/>
						</div>
					) : null}
					{isCompleted && priceEstimate && !receipts.length ? (
						<div className='-mt-4'>
							<SessionSummaryCard
								mode='completed'
								estimate={priceEstimate}
							/>
						</div>
					) : null}
					{isCompleted && activeEntries.length ? (
						<TripReceiptSummary
							receipts={activeEntries}
							mode='completed'
							itemCount={checkedCount}
							estimate={priceEstimate?.pricedCount ? priceEstimate.total : undefined}
							trip={trip}
						/>
					) : null}
					{isCompleted && receiptState.kind === 'none' && pending.length === 0 ? (
						<TripReceiptSummary
							receipts={[]}
							mode='completed'
							itemCount={checkedCount}
							estimate={priceEstimate?.pricedCount ? priceEstimate.total : undefined}
							trip={trip}
							noReceipt
							openAddOnLoad={first(query.receipt) === 'add'}
						/>
					) : null}
					{!isCompleted && trip ? (
						<TripReceiptSummary
							receipts={activeEntries}
							mode='active'
							itemCount={checkedCount}
							trip={trip}
						/>
					) : null}
					{!isCompleted ? (
						<div
							data-testid='session-toolbar'
							className='hidden grid-cols-2 gap-2 lg:flex lg:justify-end'
						>
							{baseListId && isListOwner ? (
								<ShareListDialog
									baseListId={baseListId}
									listName={baseListName}
									isOwner={isListOwner}
									className='w-full md:w-auto'
								/>
							) : null}
							<AddItemSheet
								target={{ context: 'shopping-session', sessionId: runId }}
								className={baseListId && isListOwner ? 'w-full md:w-auto' : 'col-span-2 w-full md:col-auto md:w-auto'}
							/>
						</div>
					) : null}
					<ShoppingSessionItems
						sessionId={runId}
						storeInfoByItemId={storeInfoByItemId}
						items={items}
						isCompleted={isCompleted}
						priceByItemId={!isCompleted && priceEstimate ? Object.fromEntries(priceEstimate.priceByItemId) : undefined}
						storeId={run.store_id}
						storeName={run.store?.name ?? null}
					/>
				</div>
			</PageContainer>
			{!isCompleted ? <ShoppingSessionRealtimeListener sessionId={runId} /> : null}
		</>
	)
}
