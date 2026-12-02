import type { ComponentProps } from 'react'
import { Cancel01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { ItemStorePrices } from '@/components/features/base-lists'

const MARKET_FRESH = { id: 'market-fresh', name: 'Market Fresh' }
const NO_FRILLS = { id: 'no-frills', name: 'No Frills' }

type PricesByStoreMockData = {
	itemName: string
	/** Priced rows only, so the same list feeds both the priced and the history props. */
	history: Array<NonNullable<ComponentProps<typeof ItemStorePrices>['history']>[number] & { last_price: number }>
	purchaseCount: number
	intervalDays: number
	lastBought: string
	usualPurchaseCount: number
}

// Noon UTC keeps each date on the same calendar day in every time zone the page is rendered in.
const EGGS: PricesByStoreMockData = {
	itemName: 'Free-range eggs',
	history: [
		{ store: { id: 'freshco', name: 'FreshCo' }, last_price: 5.1, last_quantity: 12, last_unit: 'unit', last_price_at: '2026-10-12T12:00:00Z', purchase_count: 1 },
		{ store: MARKET_FRESH, last_price: 4.8, last_quantity: 12, last_unit: 'unit', last_price_at: '2026-11-09T12:00:00Z', purchase_count: 6 },
		{ store: NO_FRILLS, last_price: 4.29, last_quantity: 12, last_unit: 'unit', last_price_at: '2026-11-04T12:00:00Z', purchase_count: 3 },
	],
	purchaseCount: 10,
	intervalDays: 8,
	lastBought: '2026-11-09T12:00:00Z',
	usualPurchaseCount: 6,
}

// Below 360px the three stat tiles are 77px wide, too narrow for icon, number and date: the icons step aside.
const NARROW_TILES = "max-[22.5rem]:[&_[data-testid$='-icon']:is([data-testid*='bought'],[data-testid*='trips'])]:hidden"

/**
 * Prices by Store for one item, as its sheet shows it on a phone: the sheet's handle and title around the app's own ItemStorePrices,
 * fed with fixed data.
 */
export function PricesByStoreMock({ item = EGGS, testId = 'landing-prices' }: { item?: PricesByStoreMockData; testId?: string }) {
	return (
		<div
			data-testid={`${testId}-by-store`}
			className={`rounded-t-3xl rounded-b-2xl bg-card px-4 pt-2 pb-1 text-card-foreground ring-1 ring-border ${NARROW_TILES}`}
		>
			<span className='mx-auto mb-3 block h-1 w-10 rounded-full bg-input' />
			<div className='mb-3.5 flex items-center justify-between'>
				<span className='font-display text-xl leading-7 font-semibold tracking-tight'>Prices by Store</span>
				<span className='flex size-8 items-center justify-center text-muted-foreground'>
					<HugeiconsIcon
						icon={Cancel01Icon}
						strokeWidth={1.8}
						className='size-4'
					/>
				</span>
			</div>
			<ItemStorePrices
				itemName={item.itemName}
				prices={item.history}
				history={item.history}
				usualStore={{ ...MARKET_FRESH, source: 'auto', purchase_count: item.usualPurchaseCount }}
				purchaseCount={item.purchaseCount}
				intervalDays={item.intervalDays}
				lastBought={item.lastBought}
				testId={testId}
			/>
		</div>
	)
}
