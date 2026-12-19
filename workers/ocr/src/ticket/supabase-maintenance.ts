import { OCR_BUDGET } from '../../../../src/lib/config/ocr-pipeline.ts'
import type { MaintenanceDatabase } from './maintenance.ts'
import { createSupabaseRequest, type SupabaseConnection } from './supabase-request.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// Receipts of the old synchronous path use some of the same statuses; only the ones stored in S3 belong to this pipeline.
const PIPELINE = 'image_storage=eq.s3'
const RETURN_ROWS = 'return=representation'

export function createSupabaseMaintenance(connection: SupabaseConnection): MaintenanceDatabase {
	const request = createSupabaseRequest(connection)
	const ids = async (path: string, what: string) => (await request<{ id: string }[]>(path, { method: 'GET' }, what)).map(row => row.id)

	async function patch(path: string, body: Record<string, unknown>, what: string): Promise<number> {
		const rows = await request<unknown[]>(path, { method: 'PATCH', body: JSON.stringify(body), prefer: RETURN_ROWS }, what)
		return rows.length
	}

	const failed = (message: string, now: Date) => ({ ocr_status: 'failed', ocr_error: message, processed_at: now.toISOString(), claimed_until: null })

	return {
		async failReceipt(ticketId, message) {
			if (!UUID.test(ticketId)) throw new Error('Invalid ticket id')
			const changed = await patch(`/rest/v1/tickets?id=eq.${ticketId}&${PIPELINE}&ocr_status=in.(queued,processing)&select=id`, failed(message, new Date()), 'fail receipt')
			return changed > 0
		},

		async unsettledAttempts(ticketId) {
			if (!UUID.test(ticketId)) throw new Error('Invalid ticket id')
			const rows = await request<{ attempt_key: string }[]>(
				`/rest/v1/extraction_attempts?ticket_id=eq.${ticketId}&settled_at=is.null&select=attempt_key`,
				{ method: 'GET' },
				'unsettled attempts',
			)
			return rows.map(row => row.attempt_key)
		},

		async settleBudget(ticketId, attemptKey) {
			await request('/rest/v1/rpc/settle_ocr_budget', { method: 'POST', body: JSON.stringify({ p_ticket_id: ticketId, p_attempt_key: attemptKey, p_actual_usd: 0 }) }, 'settle_ocr_budget')
		},

		async findStuck(olderThan, now, limit) {
			const select = `select=id&order=created_at.asc&limit=${limit}`
			const queued = await ids(`/rest/v1/tickets?${PIPELINE}&ocr_status=eq.queued&created_at=lt.${olderThan.toISOString()}&${select}`, 'stuck queued')
			const reading = await ids(`/rest/v1/tickets?${PIPELINE}&ocr_status=eq.processing&claimed_until=lt.${now.toISOString()}&${select}`, 'stuck processing')
			return [...new Set([...queued, ...reading])].slice(0, limit)
		},

		findPaused: limit => ids(`/rest/v1/tickets?${PIPELINE}&ocr_status=eq.paused_budget&select=id&order=created_at.asc&limit=${limit}`, 'paused'),

		async budgetRoomUsd(now) {
			const period = `${now.toISOString().slice(0, 7)}-01`
			const rows = await request<{ actual_usd: number; reserved_usd: number }[]>(
				`/rest/v1/ocr_budget_periods?period_start=eq.${period}&select=actual_usd,reserved_usd`,
				{ method: 'GET' },
				'budget period',
			)
			// No row yet means nothing has been spent this month.
			if (rows.length === 0) return OCR_BUDGET.globalMonthlyUsd
			// The limit is the configured one, not the `limit_usd` stored when the month's row was created: the worker's reservations
			// compare against the configured limit too, so raising it takes effect for both without touching the database.
			return Math.max(0, OCR_BUDGET.globalMonthlyUsd - Number(rows[0].actual_usd) - Number(rows[0].reserved_usd))
		},

		async resume(ticketId) {
			if (!UUID.test(ticketId)) throw new Error('Invalid ticket id')
			return (await patch(`/rest/v1/tickets?id=eq.${ticketId}&${PIPELINE}&ocr_status=eq.paused_budget&select=id`, { ocr_status: 'queued' }, 'resume receipt')) > 0
		},

		async findAbandonedUploads(olderThan, limit) {
			const rows = await request<{ id: string; ticket_pages: { storage_key: string }[] }[]>(
				`/rest/v1/tickets?${PIPELINE}&ocr_status=eq.pending_upload&created_at=lt.${olderThan.toISOString()}&select=id,ticket_pages(storage_key)&order=created_at.asc&limit=${limit}`,
				{ method: 'GET' },
				'abandoned uploads',
			)
			return rows.map(row => ({ ticketId: row.id, storageKeys: row.ticket_pages.map(page => page.storage_key) }))
		},

		async deleteAbandonedReceipt(ticketId) {
			if (!UUID.test(ticketId)) throw new Error('Invalid ticket id')
			// Both filters repeat the ones that found it: a receipt completed in the meantime is no longer pending and stays.
			const rows = await request<unknown[]>(
				`/rest/v1/tickets?id=eq.${ticketId}&${PIPELINE}&ocr_status=eq.pending_upload&select=id`,
				{ method: 'DELETE', prefer: RETURN_ROWS },
				'delete abandoned receipt',
			)
			return rows.length > 0
		},
	}
}
