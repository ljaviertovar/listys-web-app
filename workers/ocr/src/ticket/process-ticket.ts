// Reads one receipt: claim → quota → budget → check the photos → read every page → consolidate → save → settle.
// Every step is safe to repeat: the database keys quota, budget and the result by the attempt, so a redelivered message
// or a worker that died midway cannot charge twice or leave half a receipt.

import { consolidateReceipt, type PageReading } from '../../../../supabase/functions/_shared/receipt-consolidation.ts'
import { receiptPagePrompt } from '../../../../supabase/functions/_shared/receipt-page-prompts.ts'
import { OCR_BUDGET, OCR_PAGES } from '../../../../src/lib/config/ocr-pipeline.ts'
import { OCR_MODELS, OCR_TIMEOUTS, OCR_VALIDATION, worstCasePageCostUsd } from '../config.ts'
import type { PageAttempt, PageResult } from '../router/index.ts'
import { checkPhoto } from './validate-photo.ts'
import type { AttemptCost, PhotoStorage, ReceiptDatabase } from './ports.ts'

export type PageReader = (input: { prompt: string; image: Uint8Array; mediaType: string }) => Promise<PageResult>

export interface ProcessDependencies {
	database: ReceiptDatabase
	storage: PhotoStorage
	readPage: PageReader
	now?: () => Date
	/** ISO 3166 alpha-2 country of the person, as a hint for number and date formats. */
	countryCode?: string | null
	expectedCurrency?: string | null
	/** Told once per receipt that reached the models, for the metrics. */
	report?: (read: ReadReport) => void
}

export interface ReadReport {
	pages: number
	/** Pages that needed more than one model attempt. */
	pagesWithFallback: number
	costUsd: number
}

export type ProcessOutcome = 'skipped' | 'paused' | 'completed' | 'needs_review' | 'failed'

/** The read failed for a reason that may pass: the message goes back to SQS, which retries it and later parks it. */
export class TransientReadError extends Error {}

// Shown to the person as the reason a receipt could not be read. Kept free of provider names and internal detail.
const MESSAGES = {
	not_a_receipt: 'One of the photos does not look like a receipt.',
	multiple_receipts: 'One of the photos shows more than one receipt.',
	invalid_file: 'One of the photos could not be opened. Take it again and try once more.',
	provider_rejected: 'The receipt could not be read. Try again later.',
} as const

type FailureCode = keyof typeof MESSAGES

/** The most one receipt can cost: every page may run the primary model and its first fallback before the budget stops it. */
export function worstCaseTicketUsd(pageCount: number): number {
	const chain = OCR_MODELS.filter(model => model.enabled).slice(0, 2)
	return pageCount * chain.reduce((sum, model) => sum + worstCasePageCostUsd(model), 0)
}

function sumCost(results: PageResult[]): AttemptCost {
	const attempts: PageAttempt[] = results.flatMap(result => result.attempts)
	return {
		actualUsd: attempts.reduce((sum, attempt) => sum + attempt.costUsd, 0),
		inputTokens: attempts.reduce((sum, attempt) => sum + attempt.inputTokens, 0),
		outputTokens: attempts.reduce((sum, attempt) => sum + attempt.outputTokens, 0),
		providers: attempts.map(({ model, outcome, latencyMs, costUsd }) => ({ model, outcome, latencyMs, costUsd })),
	}
}

export async function processTicket(ticketId: string, deps: ProcessDependencies): Promise<ProcessOutcome> {
	const { database, storage } = deps
	const claim = await database.claim(ticketId, OCR_TIMEOUTS.claimLeaseMs)
	// Already done, or another worker holds it: acknowledge and leave it alone.
	if (!claim.claimed || claim.attemptStatus === 'completed') return 'skipped'

	const { attemptKey } = claim
	const fail = async (code: FailureCode, cost?: AttemptCost): Promise<ProcessOutcome> => {
		await database.complete(ticketId, attemptKey, { status: 'failed', error: MESSAGES[code], error_code: code })
		// A reservation nobody settles would stay held against the monthly budget forever.
		await database.settleBudget(ticketId, attemptKey, cost ?? { actualUsd: 0, inputTokens: 0, outputTokens: 0, providers: [] })
		return 'failed'
	}

	if (!(await database.consumeQuota(ticketId, attemptKey, OCR_BUDGET.ticketsPerUserPerDay))) return 'paused'
	if (!(await database.reserveBudget(ticketId, attemptKey, worstCaseTicketUsd(claim.pageCount), OCR_BUDGET.globalMonthlyUsd))) return 'paused'

	const stored = (await database.getPages(ticketId)).sort((a, b) => a.pageIndex - b.pageIndex)
	const roles = OCR_PAGES.rolesByCount[stored.length as keyof typeof OCR_PAGES.rolesByCount]
	if (!roles || stored.length !== claim.pageCount) return fail('invalid_file')

	// Photos are checked before any model is paid: a file that is not an image or was altered fails the receipt for free.
	const photos = []
	for (const page of stored) {
		const bytes = await storage.read(page.storageKey)
		const checked = checkPhoto(bytes, page.sha256)
		if (!checked.ok) return fail('invalid_file')
		photos.push({ bytes, mediaType: checked.mediaType })
	}

	const today = (deps.now?.() ?? new Date()).toISOString().slice(0, 10)
	const results = await Promise.all(
		photos.map((photo, index) =>
			deps.readPage({
				prompt: receiptPagePrompt(roles[index], { countryCode: deps.countryCode, today }),
				image: photo.bytes,
				mediaType: photo.mediaType,
			}),
		),
	)
	const cost = sumCost(results)
	deps.report?.({ pages: results.length, pagesWithFallback: results.filter(result => result.attempts.length > 1).length, costUsd: cost.actualUsd })

	const failed = results.find(result => !result.ok)
	if (failed && !failed.ok) {
		// Credentials or a rejected request would fail again the same way, so the receipt fails now. Anything else may pass.
		if (failed.reason === 'fatal') return fail('provider_rejected', cost)
		throw new TransientReadError(`Page could not be read (${failed.reason})`)
	}

	const pages: PageReading[] = results.flatMap(result => (result.ok ? [result.reading] : []))
	const consolidated = consolidateReceipt(pages, {
		now: deps.now?.() ?? new Date(),
		...OCR_VALIDATION,
		expectedCurrency: deps.expectedCurrency ?? null,
	})

	if (consolidated.status === 'failed') return fail(consolidated.failure, cost)

	await database.complete(ticketId, attemptKey, {
		status: consolidated.status,
		review_reason: consolidated.status === 'needs_review' ? consolidated.reviewReason : null,
		items: consolidated.items.map(({ name, quantity, price, unit, category }) => ({ name, quantity, price, unit, category })),
		purchase_date: consolidated.purchaseDate,
		purchase_date_needs_confirmation: consolidated.purchaseDateNeedsConfirmation,
		store_name: consolidated.storeName,
		total_amount: consolidated.total,
		currency: consolidated.currency,
	})
	await database.settleBudget(ticketId, attemptKey, cost)
	return consolidated.status
}
