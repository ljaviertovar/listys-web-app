import { apiGet } from '@/lib/api/client'

type StoreRef = { id: string; name: string }

export type PriceChange = {
	name: string
	store: StoreRef
	price: number
	previous_price: number
	change_percent: number
	seen_on: string
	times_seen: number
}

export type ListStoreComparison = {
	list: { id: string; name: string }
	items_count: number
	/** Items priced at every compared store; the totals add up only these. */
	compared_items_count: number
	/** Cheapest first. */
	stores: Array<StoreRef & { total: number }>
	savings: number
	missing_at_cheapest: number
}

export type PriceInsights = {
	price_changes: PriceChange[]
	list_comparison: ListStoreComparison | null
}

export async function getPriceInsights() {
	return apiGet<PriceInsights>('/api/v1/price-insights')
}
