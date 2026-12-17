// The worker's door to Supabase: PostgREST over `fetch` with the service key. The RPCs are granted to `service_role`
// only (migration 20261215000002), so this key never leaves the Lambda.

import type { Claim, ReceiptDatabase, StoredPage } from './ports.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function createSupabaseDatabase(options: { url: string; serviceKey: string; fetchImpl?: typeof fetch }): ReceiptDatabase {
	const doFetch = options.fetchImpl ?? fetch
	const base = options.url.replace(/\/+$/, '')
	const headers = { apikey: options.serviceKey, authorization: `Bearer ${options.serviceKey}`, 'content-type': 'application/json' }

	async function request<T>(path: string, init: RequestInit, what: string): Promise<T> {
		const response = await doFetch(`${base}${path}`, { ...init, headers })
		// Only the name and the status: the body can echo the arguments, which include receipt data.
		if (!response.ok) throw new Error(`Supabase ${what} failed with HTTP ${response.status}`)
		const text = await response.text()
		return (text ? JSON.parse(text) : null) as T
	}

	const rpc = <T>(name: string, args: Record<string, unknown>) =>
		request<T>(`/rest/v1/rpc/${name}`, { method: 'POST', body: JSON.stringify(args) }, name)

	return {
		async claim(ticketId, leaseMs): Promise<Claim> {
			const result = await rpc<{ claimed: boolean; attempt_key?: string; attempt_status?: string; page_count?: number }>(
				'claim_ticket_extraction',
				{ p_ticket_id: ticketId, p_lease_ms: leaseMs },
			)
			if (!result.claimed) return { claimed: false }
			return { claimed: true, attemptKey: String(result.attempt_key), attemptStatus: String(result.attempt_status), pageCount: Number(result.page_count) }
		},

		consumeQuota: (ticketId, attemptKey, dailyLimit) =>
			rpc<boolean>('consume_ocr_user_quota', { p_ticket_id: ticketId, p_attempt_key: attemptKey, p_daily_limit: dailyLimit }),

		reserveBudget: (ticketId, attemptKey, worstCaseUsd, limitUsd) =>
			rpc<boolean>('reserve_ocr_budget', { p_ticket_id: ticketId, p_attempt_key: attemptKey, p_worst_case_usd: worstCaseUsd, p_limit_usd: limitUsd }),

		async settleBudget(ticketId, attemptKey, cost) {
			await rpc('settle_ocr_budget', {
				p_ticket_id: ticketId,
				p_attempt_key: attemptKey,
				p_actual_usd: cost.actualUsd,
				p_input_tokens: cost.inputTokens,
				p_output_tokens: cost.outputTokens,
				p_providers: cost.providers,
			})
		},

		async complete(ticketId, attemptKey, payload) {
			const result = await rpc<{ applied: boolean }>('complete_ticket_extraction', { p_ticket_id: ticketId, p_attempt_key: attemptKey, p_payload: payload })
			return { applied: result.applied === true }
		},

		async getPages(ticketId): Promise<StoredPage[]> {
			if (!UUID.test(ticketId)) throw new Error('Invalid ticket id')
			const rows = await request<{ page_index: number; storage_key: string; sha256: string }[]>(
				`/rest/v1/ticket_pages?ticket_id=eq.${ticketId}&select=page_index,storage_key,sha256&order=page_index.asc`,
				{ method: 'GET' },
				'ticket_pages',
			)
			return rows.map(row => ({ pageIndex: row.page_index, storageKey: row.storage_key, sha256: row.sha256 }))
		},
	}
}
