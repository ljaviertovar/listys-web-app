import Link from 'next/link'
import { CheckmarkCircle02Icon, Store03Icon, Tag01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { RowIcon } from '@/components/commons'
import { StartShoppingDialog } from '@/components/features/base-lists'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import type { ListStoreComparison } from '@/lib/api/endpoints'
import { formatCurrency } from '@/utils'
import { DashboardEmptyState } from './dashboard-empty-state'
import { DashboardSectionCard } from './dashboard-section-card'
import { pluralize, type QuickStartList } from './helpers/build-dashboard-model'

interface Props {
	list: QuickStartList
	/** Null when the stores do not share enough priced items yet; undefined when the prices could not be read. */
	comparison: ListStoreComparison | null | undefined
	activeSessionId?: string
}

/** What the default list costs at each store the user has prices for, on the same items, and the trip to start from it. */
export function ListByStoreCard({ list, comparison, activeSessionId }: Props) {
	const start = (
		<StartShoppingDialog
			baseListId={list.id}
			baseListName={list.name}
			itemsCount={list.itemsCount}
			sessionActive={Boolean(activeSessionId)}
			activeSessionId={activeSessionId}
			variant='secondary'
			size='default'
			className='w-auto'
		/>
	)

	return (
		<DashboardSectionCard
			testId='dashboard-list-by-store-card'
			title={`${list.name} by Store`}
			aside={comparison ? <Badge variant='outline'>{pluralize(comparison.compared_items_count, 'item')} compared</Badge> : null}
		>
			{comparison === undefined ? (
				<DashboardEmptyState
					testId='dashboard-list-by-store-error'
					icon={Store03Icon}
					tone='store'
					title='Store prices couldn’t load.'
					message='Reload the page to try again.'
					action={start}
				/>
			) : comparison === null ? (
				<DashboardEmptyState
					testId='dashboard-list-by-store-empty'
					icon={Store03Icon}
					tone='store'
					title='No store comparison yet.'
					message={`When receipts from two stores price the same ${list.name} items, you’ll see where it costs less.`}
					action={start}
				/>
			) : (
				<ComparisonBody comparison={comparison} list={list} start={start} />
			)}
		</DashboardSectionCard>
	)
}

function ComparisonBody({ comparison, list, start }: { comparison: ListStoreComparison; list: QuickStartList; start: React.ReactNode }) {
	const [cheapest] = comparison.stores
	const highest = Math.max(...comparison.stores.map(store => store.total))

	return (
		<div className='flex flex-col gap-4 px-2 pb-2'>
			<ul className='flex flex-col gap-3'>
				{comparison.stores.map(store => (
					<li
						key={store.id}
						data-testid={`dashboard-list-by-store-${store.id}`}
						className='flex flex-col gap-1.5'
					>
						<div className='flex items-center gap-2 text-sm'>
							<span className='min-w-0 truncate font-medium'>{store.name}</span>
							{store.id === cheapest.id && comparison.savings > 0 ? (
								<Badge variant='outline'>
									<HugeiconsIcon
										icon={Tag01Icon}
										strokeWidth={1.8}
										aria-hidden='true'
									/>
									Cheapest
								</Badge>
							) : null}
							<span className='ml-auto shrink-0 font-mono font-medium tabular-nums'>{formatCurrency(store.total)}</span>
						</div>
						<Progress
							value={highest > 0 ? (store.total / highest) * 100 : 0}
							size='md'
							aria-label={`${store.name}: ${formatCurrency(store.total)}`}
						/>
					</li>
				))}
			</ul>
			<Alert
				variant='success'
				role='note'
				data-testid='dashboard-list-by-store-savings'
			>
				<RowIcon
					icon={CheckmarkCircle02Icon}
					tone='success'
					size='alert'
				/>
				<AlertDescription>
					{comparison.savings > 0 ? (
						<>
							{cheapest.name} saves about <span className='font-mono tabular-nums'>{formatCurrency(comparison.savings)}</span> on these items.
						</>
					) : (
						<>These stores cost the same for these items.</>
					)}
					{comparison.missing_at_cheapest > 0 ? ` ${pluralize(comparison.missing_at_cheapest, 'item')} of ${list.name} ${comparison.missing_at_cheapest === 1 ? 'has' : 'have'} no ${cheapest.name} price yet.` : null}
				</AlertDescription>
			</Alert>
			<div className='flex flex-wrap gap-2'>
				{start}
				<Button
					asChild
					variant='secondary'
					size='default'
				>
					<Link
						href={`/base-lists/${list.id}/edit`}
						data-testid='dashboard-list-by-store-open-list'
					>
						Compare Items
					</Link>
				</Button>
			</div>
		</div>
	)
}
