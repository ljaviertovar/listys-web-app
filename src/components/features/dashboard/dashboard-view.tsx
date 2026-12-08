import { UploadTicketDialog } from '@/components/features/tickets'
import { MOBILE_DASHBOARD_SESSION_CLEARANCE } from '@/components/app'
import type { PriceInsights } from '@/lib/api/endpoints'
import { cn } from '@/utils'
import { ActiveSessionBanner } from './active-session-banner'
import { GetStartedCard } from './get-started-card'
import { ListByStoreCard } from './list-by-store-card'
import { MonthPaceCard } from './month-pace-card'
import { MonthSpendingCard } from './month-spending-card'
import { MonthSpendingProvider } from './month-spending-provider'
import { PriceWatchCard } from './price-watch-card'
import { UpNextList } from './up-next-list'
import { type DashboardModel } from './helpers/build-dashboard-model'

interface Props {
	model: DashboardModel
	/** Null when the price insights could not be read: their cards say so instead of looking empty. */
	priceInsights: PriceInsights | null
	/** True when the active session belongs to someone else and was shared with the current user. */
	isGuest?: boolean
	hasLists: boolean
}

/**
 * The dashboard answers "how is my spending going, and where should I shop": the month's spending (left from `lg`), its pace
 * against last month, what needs a look, price moves and the default list's cost by store. On phones the cards stack in the
 * order a person acts on them: spending, Up Next, pace, prices.
 */
export function DashboardView({ model, priceInsights, isGuest = false, hasLists }: Props) {
	const { getStarted } = model
	const hasUpNext = model.upNext.length > 0
	// A new account sees its next step instead of empty money cards; they come back with the first receipt.
	const showMoney = !getStarted || model.hasReceipts
	const defaultList = model.defaultList

	return (
		<div
			data-testid='dashboard-view'
			// Top space of the design's 20px: +4px on phones, and 12px less than the page gutter from `lg`.
			className={cn(
				'flex flex-col gap-6 pt-1 selection:bg-entity-list selection:text-entity-list-on md:gap-8 md:pt-0 lg:-mt-3 lg:gap-9',
				model.activeSession && MOBILE_DASHBOARD_SESSION_CLEARANCE,
			)}
		>
			{hasLists ? (
				// Phones upload from the tab bar's raised button, so this one only exists from `lg`.
				<header className='hidden lg:flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between'>
					<UploadTicketDialog
						variant='secondary'
						className='hidden w-auto lg:inline-flex'
					/>
				</header>
			) : null}

			{getStarted ? (
				<GetStartedCard
					getStarted={getStarted}
					startTarget={model.startTarget}
					addItemsTarget={model.addItemsTarget}
					tripInProgress={Boolean(model.activeSession)}
				/>
			) : null}

			{model.activeSession ? (
				<ActiveSessionBanner
					session={model.activeSession}
					isGuest={isGuest}
					otherSessionCount={model.otherSessionCount}
				/>
			) : null}

			<MonthSpendingProvider>
				{/* Phones stack every card in one column with `order`; from `lg` each column wrapper becomes a real column. */}
				<div className='flex flex-col gap-6 lg:grid lg:grid-cols-3 lg:items-start'>
					<div className='contents lg:flex lg:flex-col lg:gap-6'>
						{showMoney ? (
							<div className='order-1 lg:order-none'>
								<MonthSpendingCard />
							</div>
						) : null}
					</div>
					<div className='contents lg:col-span-2 lg:flex lg:flex-col lg:gap-6'>
						{showMoney ? (
							<div className='order-3 empty:hidden lg:order-none'>
								{/* The card renders nothing without last month's data; the empty wrapper must not add a gap. */}
								<MonthPaceCard />
							</div>
						) : null}
						{hasUpNext ? (
							<div className='order-2 lg:order-none'>
								<UpNextList items={model.upNext} />
							</div>
						) : null}
						{showMoney ? (
							<div className='order-4 grid grid-cols-1 items-stretch gap-5 max-sm:gap-4 md:grid-cols-2 lg:order-none'>
								<PriceWatchCard changes={priceInsights?.price_changes ?? null} />
								{defaultList ? (
									<ListByStoreCard
										list={defaultList}
										comparison={priceInsights ? priceInsights.list_comparison : undefined}
										activeSessionId={model.activeSessionIds[defaultList.id]}
									/>
								) : null}
							</div>
						) : null}
					</div>
				</div>
			</MonthSpendingProvider>
		</div>
	)
}
