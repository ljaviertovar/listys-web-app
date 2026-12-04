import { createAuthenticatedClient } from '@/lib/api/auth'
import { ApiServiceError, ErrorCode } from '@/lib/api/http'
import { readAllRows, readAllRowsForIds } from './read-all-rows'

type StoreRef = { id: string; name: string }

export type PriceChangeDto = {
	name: string
	store: StoreRef
	/** The unit price on the latest receipt from this store. */
	price: number
	/** The unit price on the receipt before it, from the same store. */
	previous_price: number
	change_percent: number
	/** The purchase day of the latest price, YYYY-MM-DD. */
	seen_on: string
	/** Receipts from this store that list the item. */
	times_seen: number
}

export type ListStoreTotalDto = StoreRef & { total: number }

export type ListStoreComparisonDto = {
	list: { id: string; name: string }
	items_count: number
	/** Items priced at every compared store: the only ones the totals add up, so the stores are compared on the same basket. */
	compared_items_count: number
	/** Cheapest first. */
	stores: ListStoreTotalDto[]
	/** What the cheapest store saves against the next one, for the compared items. */
	savings: number
	/** Items of the list with no price yet at the cheapest store. */
	missing_at_cheapest: number
}

export type PriceInsightsDto = {
	price_changes: PriceChangeDto[]
	list_comparison: ListStoreComparisonDto | null
}

/** One priced receipt line: the unit price of an item at a store on a day. */
export type PriceObservation = {
	key: string
	name: string
	ticketId: string
	store: StoreRef
	unit: string
	price: number
	date: string
}

export type ComparableListItem = { id: string; key: string; quantity: number | null }

const MAX_PRICE_CHANGES = 5
const MAX_COMPARED_STORES = 3
/** Fewer common items than this would make a store look cheap because of one or two products. */
const MIN_COMPARED_ITEMS = 3
/** Older receipts say little about what a product costs today. */
const LOOKBACK_DAYS = 365

const roundMoney = (value: number) => Math.round(value * 100) / 100

export function normalizeItemKey(normalizedName: string | null, name: string) {
	return (normalizedName?.trim() || name.trim()).toLocaleLowerCase()
}

/** "ea", "units" and an empty unit are all one item, as in the item price sheet. */
export function normalizeUnit(unit: string | null) {
	const value = unit?.trim().toLocaleLowerCase().replace(/\s+/g, ' ') ?? ''
	return !value || ['each', 'ea', 'unit', 'units', 'item', 'items'].includes(value) ? 'each' : value
}

const newestFirst = (a: PriceObservation, b: PriceObservation) => b.date.localeCompare(a.date) || b.ticketId.localeCompare(a.ticketId)

/**
 * The items whose price moved between the last two receipts from the same store (same item, same unit). Items on the user's list
 * come first, then the largest moves.
 */
export function buildPriceChanges(observations: PriceObservation[], listKeys: ReadonlySet<string>): PriceChangeDto[] {
	const groups = new Map<string, PriceObservation[]>()
	for (const observation of observations) {
		const groupKey = `${observation.key}\u0000${observation.store.id}\u0000${observation.unit}`
		const group = groups.get(groupKey) ?? []
		group.push(observation)
		groups.set(groupKey, group)
	}

	const changes: Array<{ change: PriceChangeDto; onList: boolean }> = []
	for (const group of groups.values()) {
		// A receipt can list an item twice; it is one sighting.
		const byTicket = new Map<string, PriceObservation>()
		for (const observation of [...group].sort(newestFirst)) if (!byTicket.has(observation.ticketId)) byTicket.set(observation.ticketId, observation)
		const [latest, previous] = [...byTicket.values()]
		if (!latest || !previous || previous.price <= 0) continue
		const changePercent = Math.round(((latest.price - previous.price) / previous.price) * 100)
		if (changePercent === 0) continue
		changes.push({ onList: listKeys.has(latest.key), change: {
			name: latest.name,
			store: latest.store,
			price: roundMoney(latest.price),
			previous_price: roundMoney(previous.price),
			change_percent: changePercent,
			seen_on: latest.date,
			times_seen: byTicket.size,
		} })
	}

	return changes
		.sort((a, b) => Number(b.onList) - Number(a.onList) || Math.abs(b.change.change_percent) - Math.abs(a.change.change_percent) || a.change.name.localeCompare(b.change.name))
		.slice(0, MAX_PRICE_CHANGES)
		.map(entry => entry.change)
}

/**
 * What the list costs at each store the user has prices for, on the items priced at all of them. Each item counts at its latest
 * unit price per store, times its list quantity. Null when fewer than two stores share enough priced items.
 */
export function buildListStoreComparison(
	list: { id: string; name: string },
	items: ComparableListItem[],
	observations: PriceObservation[],
): ListStoreComparisonDto | null {
	const itemsByKey = new Map<string, ComparableListItem[]>()
	for (const item of items) itemsByKey.set(item.key, [...(itemsByKey.get(item.key) ?? []), item])

	const latest = new Map<string, Map<string, PriceObservation>>()
	for (const observation of [...observations].sort(newestFirst)) {
		for (const item of itemsByKey.get(observation.key) ?? []) {
			const byStore = latest.get(item.id) ?? new Map<string, PriceObservation>()
			if (!byStore.has(observation.store.id)) byStore.set(observation.store.id, observation)
			latest.set(item.id, byStore)
		}
	}

	// Prices in different units cannot be added up: an item keeps only the stores that sell it in its most common unit.
	const priced = new Map<string, Map<string, PriceObservation>>()
	for (const [itemId, byStore] of latest) {
		const unitCounts = new Map<string, number>()
		for (const observation of byStore.values()) unitCounts.set(observation.unit, (unitCounts.get(observation.unit) ?? 0) + 1)
		const unit = [...unitCounts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0]
		priced.set(itemId, new Map([...byStore].filter(([, observation]) => observation.unit === unit)))
	}

	const stores = new Map<string, StoreRef & { coverage: number }>()
	for (const byStore of priced.values()) for (const { store } of byStore.values()) {
		const entry = stores.get(store.id) ?? { ...store, coverage: 0 }
		entry.coverage += 1
		stores.set(store.id, entry)
	}
	const candidates = [...stores.values()].sort((a, b) => b.coverage - a.coverage || a.name.localeCompare(b.name)).slice(0, MAX_COMPARED_STORES)

	for (let count = candidates.length; count >= 2; count -= 1) {
		const compared = candidates.slice(0, count)
		const basket = items.filter(item => compared.every(store => priced.get(item.id)?.has(store.id)))
		if (basket.length < MIN_COMPARED_ITEMS) continue
		const totals = compared
			.map(store => ({
				id: store.id,
				name: store.name,
				total: roundMoney(basket.reduce((sum, item) => {
					const quantity = item.quantity && item.quantity > 0 ? item.quantity : 1
					return sum + (priced.get(item.id)?.get(store.id)?.price ?? 0) * quantity
				}, 0)),
			}))
			.sort((a, b) => a.total - b.total || a.name.localeCompare(b.name))
		const cheapest = totals[0]
		return {
			list,
			items_count: items.length,
			compared_items_count: basket.length,
			stores: totals,
			savings: roundMoney(totals[1].total - cheapest.total),
			missing_at_cheapest: items.filter(item => !priced.get(item.id)?.has(cheapest.id)).length,
		}
	}
	return null
}

type TicketRow = { id: string; purchase_date: string | null; created_at: string | null; store: StoreRef | StoreRef[] | null }
type TicketItemRow = { ticket_id: string; name: string; normalized_name: string | null; price: number | null; quantity: number | null; unit: string | null }

function failed(what: string, code: string | undefined): never {
	console.error(`[price-insights] could not load ${what}`, { code })
	throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to load price insights.')
}

/** Price moves and the default list's cost by store, from the user's receipts with a confirmed store. */
export async function getPriceInsights(): Promise<PriceInsightsDto> {
	const { supabase, user } = await createAuthenticatedClient()
	const since = new Date(Date.now() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000).toISOString()

	const [tickets, defaultList] = await Promise.all([
		readAllRows<TicketRow>((start, end) => supabase
			.from('tickets')
			.select('id, purchase_date, created_at, store:stores(id, name)')
			.eq('user_id', user.id)
			.not('store_id', 'is', null)
			.gte('created_at', since)
			.order('id')
			.range(start, end)),
		supabase.from('base_lists').select('id, name').eq('user_id', user.id).eq('is_default', true).limit(1).maybeSingle(),
	])
	if (tickets.error) failed('receipts', tickets.error.code)
	if (defaultList.error) failed('the default list', defaultList.error.code)

	const list = defaultList.data
	const ticketById = new Map((tickets.data ?? []).map(ticket => [ticket.id, ticket]))
	const [lines, listItems] = await Promise.all([
		readAllRowsForIds<TicketItemRow>([...ticketById.keys()], (chunk, start, end) => supabase
			.from('ticket_items')
			.select('ticket_id, name, normalized_name, price, quantity, unit')
			.in('ticket_id', chunk)
			.not('price', 'is', null)
			.order('id')
			.range(start, end)),
		list
			? readAllRows((start, end) => supabase
				.from('base_list_items')
				.select('id, normalized_name, name, quantity')
				.eq('base_list_id', list.id)
				.order('id')
				.range(start, end))
			: Promise.resolve({ data: [], error: null }),
	])
	if (lines.error) failed('receipt lines', lines.error.code)
	if (listItems.error) failed('list items', listItems.error.code)

	const observations = (lines.data ?? []).flatMap((line): PriceObservation[] => {
		const ticket = ticketById.get(line.ticket_id)
		const store = Array.isArray(ticket?.store) ? ticket.store[0] : ticket?.store
		const date = ticket?.purchase_date ?? ticket?.created_at?.slice(0, 10)
		// `ticket_items.price` is the unit price (a line costs price × quantity).
		if (!store || !date || typeof line.price !== 'number' || !Number.isFinite(line.price) || line.price <= 0) return []
		return [{ key: normalizeItemKey(line.normalized_name, line.name), name: line.name, ticketId: line.ticket_id, store, unit: normalizeUnit(line.unit), price: line.price, date }]
	})
	const items = (listItems.data ?? []).map(item => ({ id: item.id, key: normalizeItemKey(item.normalized_name, item.name), quantity: item.quantity }))

	return {
		price_changes: buildPriceChanges(observations, new Set(items.map(item => item.key))),
		list_comparison: list ? buildListStoreComparison(list, items, observations) : null,
	}
}
