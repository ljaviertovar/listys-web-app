// Joins what each photo of a receipt returned into one receipt and decides whether it can be trusted. Plain TypeScript
// with no imports beyond the shared receipt modules: the worker, the shadow mode and Vitest all run the same code.
//
// The model only reads. Everything that decides money, dates and states happens here, in code that can be tested.

import { agreeOnPurchaseDate, sanitizePurchaseDate, sanitizeStoreName } from './receipt-store.ts'

export interface PageItem {
	name: string
	category: string
	quantity: number
	unit: string
	/** The price of ONE unit, as stored and as spending is computed (`price * quantity`). Never the row amount. */
	price: number | null
}

/** What one photo returned, already validated by the caller's schema. */
export interface PageReading {
	notAReceipt: boolean
	multipleReceipts: boolean
	items: PageItem[]
	storeName: string | null
	purchaseDate: string | null
	purchaseDateNearTimeOrTransaction: boolean
	purchaseDateOrderAmbiguous: boolean
	currency: string | null
	subtotal: number | null
	tax: number | null
	discounts: number | null
	total: number | null
	confidence: number
}

export interface ConsolidationOptions {
	/** Injected so the date checks give the same answer in a test and in production. */
	now: Date
	totalToleranceAbs: number
	totalToleranceRatio: number
	maxDateAgeDays: number
	allowFutureDays: number
	minConfidence: number
	mergeOverlapWindowLines: number
	/** The currency the person's country normally uses. A different one on the receipt asks for a review. */
	expectedCurrency: string | null
}

export type ReviewReason = 'page_order' | 'missing_lines' | 'currency' | 'low_confidence'
export type FailureReason = 'not_a_receipt' | 'multiple_receipts'

export interface ReceiptRead {
	items: PageItem[]
	storeName: string | null
	purchaseDate: string | null
	purchaseDateNeedsConfirmation: boolean
	total: number | null
	currency: string | null
}

export type ConsolidatedReceipt =
	| { status: 'failed'; failure: FailureReason }
	| ({ status: 'completed' } & ReceiptRead)
	| ({ status: 'needs_review'; reviewReason: ReviewReason } & ReceiptRead)

const DAY_MS = 24 * 60 * 60 * 1000
const CENTS = 100

/** Photos must be in page order: the first one is the top of the receipt and the last one is the bottom. */
export function consolidateReceipt(pages: readonly PageReading[], options: ConsolidationOptions): ConsolidatedReceipt {
	if (pages.length === 0) throw new Error('A receipt needs at least one page')

	// One bad photo fails the receipt instead of saving lines that may belong to another receipt. The person is not charged
	// a manual retry for it, so asking again costs nothing.
	if (pages.some(page => page.multipleReceipts)) return { status: 'failed', failure: 'multiple_receipts' }
	if (pages.some(page => page.notAReceipt)) return { status: 'failed', failure: 'not_a_receipt' }

	const first = pages[0]
	const last = pages[pages.length - 1]
	const items = mergePageItems(pages, options.mergeOverlapWindowLines)
	const date = pickPurchaseDate(pages, options)
	const currency = pickCurrency(pages)

	const read: ReceiptRead = {
		items,
		// A receipt without a store is still a receipt: the app names it later.
		storeName: sanitizeStoreName(first.storeName) ?? sanitizeStoreName(last.storeName),
		purchaseDate: date.value,
		purchaseDateNeedsConfirmation: date.needsConfirmation,
		total: last.total,
		currency: currency.value,
	}

	const reviewReason = findReviewReason(pages, items, currency, options)
	return reviewReason ? { status: 'needs_review', reviewReason, ...read } : { status: 'completed', ...read }
}

function findReviewReason(
	pages: readonly PageReading[],
	items: readonly PageItem[],
	currency: { conflict: boolean; value: string | null },
	options: ConsolidationOptions,
): ReviewReason | null {
	// Checked first: with the photos in the wrong order the sum of the lines means nothing.
	if (hasDoubtfulOrder(pages)) return 'page_order'
	if (linesMissing(items, pages, options)) return 'missing_lines'
	if (currency.conflict || (currency.value && options.expectedCurrency && currency.value !== options.expectedCurrency)) return 'currency'
	if (Math.min(...pages.map(page => page.confidence)) < options.minConfidence) return 'low_confidence'
	return null
}

/** A total on a photo that is not the last one, with none on the last one, means the photos are not in order. */
function hasDoubtfulOrder(pages: readonly PageReading[]): boolean {
	if (pages.length < 2) return false
	return pages[pages.length - 1].total === null && pages.slice(0, -1).some(page => page.total !== null)
}

// ---------------------------------------------------------------------------------------------------------------------
// Lines

/** Lowercase, no accents and no punctuation, so "Lait 2 %" and "LAIT 2%" are the same printed row. */
function normalizeName(name: string): string {
	return name
		.normalize('NFD')
		.replace(/\p{M}+/gu, '')
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim()
}

function toCents(amount: number): number {
	return Math.round(amount * CENTS)
}

function lineKey(item: PageItem): string {
	return `${normalizeName(item.name)}|${item.price === null ? '' : toCents(item.price)}`
}

/**
 * Joins the lines in page order. A line is dropped only when a whole run of lines at the top of a photo repeats the run
 * at the bottom of the previous one (the two photos overlap). Repeats inside one photo are separate purchases and stay.
 */
function mergePageItems(pages: readonly PageReading[], windowLines: number): PageItem[] {
	const merged: PageItem[] = []

	pages.forEach((page, index) => {
		const incoming = index === 0 ? page.items : dropBorderOverlap(merged, page.items, windowLines)
		merged.push(...incoming)
	})

	return merged
}

function dropBorderOverlap(merged: readonly PageItem[], next: readonly PageItem[], windowLines: number): readonly PageItem[] {
	const longestRun = Math.min(windowLines, merged.length, next.length)

	// The longest run first: "a, a" followed by "a, b" overlaps on one line, not two.
	for (let size = longestRun; size >= 1; size--) {
		const tail = merged.slice(-size).map(lineKey)
		const head = next.slice(0, size).map(lineKey)
		if (tail.every((key, position) => key === head[position])) return next.slice(size)
	}

	return next
}

/**
 * Whether the lines add up to what the receipt says was paid. Prices may or may not include tax, so any of the usual ways
 * of adding up is accepted; only a sum far below the total (a missing photo) fails. When it cannot be checked (a row
 * without a price, or no total) it answers `false`, because that proves nothing and must not send the receipt to review.
 */
function linesMissing(items: readonly PageItem[], pages: readonly PageReading[], options: ConsolidationOptions): boolean {
	const total = pages[pages.length - 1].total
	if (total === null || items.length === 0 || items.some(item => item.price === null)) return false

	// `price` is per unit, so a row of "2 x 18.00" is worth 36.00. Summing the bare price made every row with a quantity
	// above one look like a missing line.
	const lines = items.reduce((sum, item) => sum + toCents((item.price ?? 0) * item.quantity), 0) / CENTS
	const tolerance = Math.max(options.totalToleranceAbs, options.totalToleranceRatio * total)
	const within = (value: number, target: number) => Math.abs(value - target) <= tolerance

	const tax = pages.reduce((sum, page) => sum + (page.tax ?? 0), 0)
	const discounts = pages.reduce((sum, page) => sum + (page.discounts ?? 0), 0)
	// When the lines match the printed subtotal they are all there; any gap to the total is tax or rounding.
	const subtotal = pages.map(page => page.subtotal).find((value): value is number => value !== null)

	// Some stores print "Saving" under a row and already show the row net of it, so subtracting the discount again would
	// leave the sum short: Metro's lines add up to its subtotal and `lines + tax` is its total.
	const adds =
		within(lines, total) ||
		within(lines + tax, total) ||
		within(lines + tax - discounts, total) ||
		(subtotal !== undefined && within(lines, subtotal))
	return !adds
}

// ---------------------------------------------------------------------------------------------------------------------
// Date and currency

interface DateCandidate {
	date: string
	nearTimeOrTransaction: boolean
	ambiguous: boolean
}

function pickPurchaseDate(pages: readonly PageReading[], options: ConsolidationOptions): { value: string | null; needsConfirmation: boolean } {
	const candidates: DateCandidate[] = pages.flatMap(page => {
		const date = sanitizePurchaseDate(page.purchaseDate)
		return date ? [{ date, nearTimeOrTransaction: page.purchaseDateNearTimeOrTransaction, ambiguous: page.purchaseDateOrderAmbiguous }] : []
	})
	if (candidates.length === 0) return { value: null, needsConfirmation: false }

	const picked = chooseDate(candidates, agreeOnPurchaseDate(candidates.map(candidate => candidate.date)))
	// A date far in the past or in the future is probably a misread; the person confirms it, the receipt is not blocked.
	const needsConfirmation = picked.needsConfirmation || isOutOfRange(picked.value, options)
	return { value: picked.value, needsConfirmation }
}

function chooseDate(candidates: readonly DateCandidate[], agreed: string | null): { value: string; needsConfirmation: boolean } {
	if (agreed) return { value: agreed, needsConfirmation: candidates.some(candidate => candidate.ambiguous) }

	// Several different dates: the one printed next to the time or a transaction number is the purchase.
	const anchored = candidates.filter(candidate => candidate.nearTimeOrTransaction)
	const anchoredDates = [...new Set(anchored.map(candidate => candidate.date))]
	if (anchoredDates.length === 1) {
		return { value: anchoredDates[0], needsConfirmation: anchored.some(candidate => candidate.ambiguous) }
	}

	// Still no clear winner: keep the best guess and ask the person.
	const pool = anchored.length > 0 ? anchored : candidates
	return { value: mostFrequent(pool.map(candidate => candidate.date)), needsConfirmation: true }
}

function isOutOfRange(date: string, options: ConsolidationOptions): boolean {
	const now = options.now
	const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
	const purchase = Date.parse(`${date}T00:00:00Z`)
	return purchase > today + options.allowFutureDays * DAY_MS || today - purchase > options.maxDateAgeDays * DAY_MS
}

function pickCurrency(pages: readonly PageReading[]): { value: string | null; conflict: boolean } {
	const codes = pages.flatMap(page => {
		const code = page.currency?.trim().toUpperCase()
		return code && /^[A-Z]{3}$/.test(code) ? [code] : []
	})
	if (codes.length === 0) return { value: null, conflict: false }

	return { value: mostFrequent(codes), conflict: new Set(codes).size > 1 }
}

/** The most repeated value; on a tie, the one that appeared first (the earliest photo). */
function mostFrequent(values: readonly string[]): string {
	const counts = new Map<string, number>()
	for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)

	let best = values[0]
	for (const [value, count] of counts) if (count > (counts.get(best) ?? 0)) best = value
	return best
}
