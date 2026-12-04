import { Tag01Icon, TradeDownIcon, TradeUpIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { RowIcon } from '@/components/commons'
import { Badge } from '@/components/ui/badge'
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item'
import type { PriceChange } from '@/lib/api/endpoints'
import { formatCurrency } from '@/utils'
import { DashboardEmptyState } from './dashboard-empty-state'
import { DashboardSectionCard } from './dashboard-section-card'

const MAX_ROWS = 3

interface Props {
	/** Null when the prices could not be read. */
	changes: PriceChange[] | null
}

/** Items whose price moved between the last two receipts from the same store, items on the default list first. */
export function PriceWatchCard({ changes }: Props) {
	return (
		<DashboardSectionCard
			testId='dashboard-price-watch-card'
			title='Price Watch'
			cardSize='dashboard-compact'
		>
			{changes === null ? (
				<DashboardEmptyState
					testId='dashboard-price-watch-error'
					icon={Tag01Icon}
					tone='store'
					title='Prices couldn’t load.'
					message='Reload the page to try again.'
				/>
			) : changes.length === 0 ? (
				<DashboardEmptyState
					testId='dashboard-price-watch-empty'
					icon={Tag01Icon}
					tone='store'
					title='No price changes yet.'
					message='When an item is on two receipts from the same store, any price change shows here.'
				/>
			) : (
				<ul className='flex flex-1 flex-col gap-px'>
					{changes.slice(0, MAX_ROWS).map(change => (
						<li key={`${change.store.id}-${change.name}`}>
							<PriceChangeRow change={change} />
						</li>
					))}
				</ul>
			)}
		</DashboardSectionCard>
	)
}

function PriceChangeRow({ change }: { change: PriceChange }) {
	const up = change.change_percent > 0
	return (
		<Item
			size='xs'
			variant='muted'
			data-testid='dashboard-price-watch-row'
		>
			<ItemMedia>
				<RowIcon
					icon={Tag01Icon}
					tone='store'
					size='md'
				/>
			</ItemMedia>
			<ItemContent>
				<ItemTitle title={change.name}>{change.name}</ItemTitle>
				<ItemDescription>
					{change.store.name} · was <span className='font-mono tabular-nums'>{formatCurrency(change.previous_price)}</span>
				</ItemDescription>
			</ItemContent>
			<ItemActions className='flex-col items-end'>
				<span className='font-mono text-sm font-medium tabular-nums'>{formatCurrency(change.price)}</span>
				<Badge variant={up ? 'warning' : 'outline'}>
					<HugeiconsIcon
						icon={up ? TradeUpIcon : TradeDownIcon}
						strokeWidth={1.8}
						aria-hidden='true'
					/>
					<span className='sr-only'>{up ? 'Up' : 'Down'} </span>
					{Math.abs(change.change_percent)}%
				</Badge>
			</ItemActions>
		</Item>
	)
}
