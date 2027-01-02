// What reading a receipt needs from the outside world. The handler wires the real ones (Supabase, S3, Gemini); the tests
// wire fakes, so the order of the steps and what each outcome writes can be checked without a network.

export interface StoredPage {
	pageIndex: number
	storageKey: string
	sha256: string
}

export type Claim = { claimed: false } | { claimed: true; attemptKey: string; attemptStatus: string; pageCount: number }

export interface AttemptCost {
	actualUsd: number
	inputTokens: number
	outputTokens: number
	/** Per model: outcome, latency and cost. Never photos, links or receipt text. */
	providers: unknown
}

export interface ReceiptDatabase {
	claim(ticketId: string, leaseMs: number): Promise<Claim>
	/** `false` when the person has no quota left: the database has already parked the receipt. */
	consumeQuota(ticketId: string, attemptKey: string, dailyLimit: number): Promise<boolean>
	/** `false` when the worst case does not fit the monthly budget: the database has already parked the receipt. */
	reserveBudget(ticketId: string, attemptKey: string, worstCaseUsd: number, limitUsd: number): Promise<boolean>
	settleBudget(ticketId: string, attemptKey: string, cost: AttemptCost): Promise<void>
	complete(ticketId: string, attemptKey: string, payload: Record<string, unknown>): Promise<{ applied: boolean }>
	getPages(ticketId: string): Promise<StoredPage[]>
}

export interface PhotoStorage {
	read(storageKey: string): Promise<Uint8Array>
}
