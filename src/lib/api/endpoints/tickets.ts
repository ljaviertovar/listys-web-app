import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api/client'
import type { Ticket } from '@/types/tickets'

export async function getTickets(source?: 'direct') {
  const query = source ? `?source=${encodeURIComponent(source)}` : ''
  return apiGet<Ticket[]>(`/api/v1/tickets${query}`)
}

export async function getTicket<T = Ticket>(id: string) {
  return apiGet<T>(`/api/v1/tickets/${id}`)
}

/** Assigns one of the user's stores to the receipt, or clears it with null. */
export async function updateTicketStore(ticketId: string, storeId: string | null) {
  return apiPatch<Ticket>(`/api/v1/tickets/${ticketId}`, { store_id: storeId })
}

/** Sets the day the receipt was bought, as YYYY-MM-DD. From then on a new read of the receipt keeps it. */
export async function updateTicketPurchaseDate(ticketId: string, purchaseDate: string) {
  return apiPatch<Pick<Ticket, 'purchase_date' | 'purchase_date_by_user'>>(`/api/v1/tickets/${ticketId}`, { purchase_date: purchaseDate })
}

/** Keeps a receipt that was flagged as a possible duplicate: the flag goes away and it counts like any other. */
export async function keepTicket(ticketId: string) {
  return apiPatch<{ possible_duplicate_of: null }>(`/api/v1/tickets/${ticketId}`, { possible_duplicate_of: null })
}

export async function updateTicketSpending(ticketId: string, include: boolean) {
  return apiPatch<Pick<Ticket, 'include_in_spending'>>(`/api/v1/tickets/${ticketId}`, { include_in_spending: include })
}

export type TicketItemMatch = {
  ticket_item_id: string
  match: 'name' | 'alias' | 'none'
  base_list_item: { id: string; name: string } | null
  suggestion: { id: string; name: string } | null
}

export type TicketMatchesMeta = {
  base_list: { id: string; name: string } | null
}

export type TicketSessionCandidate = {
  id: string
  name: string
  status: string
  started_at: string | null
  completed_at: string | null
  store: { id: string; name: string } | null
  base_list: { id: string; name: string }
  checked_count: number
  item_count: number
}

export type TicketSessionMatch = {
  ticket_item_id: string
  match: 'name' | 'alias' | 'none'
  shopping_session_item: { id: string; name: string; checked: boolean } | null
}

export type AttachTicketToSessionInput = {
  complete_session?: boolean
  shopping_session_id: string
  links?: Array<{ ticket_item_id: string; shopping_session_item_id: string | null }>
  added_item_ids?: string[]
  total_amount?: number | null
}

export type AttachTicketToSessionSummary = {
  completed_now: boolean
  matched_count: number
  checked_now_count: number
  added_count: number
  priced_count: number
  over_limit_count: number
  replayed: boolean
}

export async function getTicketMatches(ticketId: string, baseListId?: string) {
  const query = baseListId ? `?base_list_id=${encodeURIComponent(baseListId)}` : ''
  return apiGet<TicketItemMatch[]>(`/api/v1/tickets/${ticketId}/matches${query}`) as Promise<{
    data?: TicketItemMatch[]
    error?: string
    errorCode?: string
    details?: unknown
    meta?: TicketMatchesMeta
  }>
}

export async function getTicketSessionCandidates(ticketId: string) {
  return apiGet<TicketSessionCandidate[]>(`/api/v1/tickets/${ticketId}/session-candidates`)
}

export async function getTicketSessionMatches(ticketId: string, shoppingSessionId: string) {
  return apiGet<TicketSessionMatch[]>(
    `/api/v1/tickets/${ticketId}/session-matches?shopping_session_id=${encodeURIComponent(shoppingSessionId)}`,
  )
}

export async function attachTicketToSession(ticketId: string, payload: AttachTicketToSessionInput) {
  return apiPost<AttachTicketToSessionSummary>(`/api/v1/tickets/${ticketId}/attach-to-session`, payload)
}

export async function mergeTicketItemsToBaseList(data: { ticket_id: string } & Record<string, unknown>) {
  const { ticket_id, ...payload } = data
  const res = await apiPost<{ success: boolean; new_count: number; updated_count: number; skipped_count: number }>(
    `/api/v1/tickets/${ticket_id}/merge-to-base-list`,
    payload
  )

  if (res.error) return { error: res.error, errorCode: res.errorCode }

  return res.data ?? { success: true }
}

export async function createBaseListFromTicket(data: { ticket_id: string } & Record<string, unknown>) {
  const { ticket_id, ...payload } = data
  return apiPost(`/api/v1/tickets/${ticket_id}/create-base-list`, payload)
}

export async function deleteTicket(id: string) {
  const res = await apiDelete(`/api/v1/tickets/${id}`)
  return res.error ? res : { data: { success: true } }
}

export async function retryTicketOCR(id: string) {
  return apiPost(`/api/v1/tickets/${id}/retry-ocr`)
}

export type ReceiptUploadLink = {
  page_index: number
  role: 'full' | 'start' | 'middle' | 'end'
  url: string
  fields: Record<string, string>
  expires_at: string
}

/** Starts a receipt: declares the photos by checksum and gets one presigned upload link per photo. */
export async function createReceiptUpload(payload: { page_count: number; sha256: string[]; shopping_session_id?: string }) {
  return apiPost<{ ticket_id: string; uploads: ReceiptUploadLink[] }>('/api/v1/tickets', payload)
}

/** New links for the photos of a receipt that are still missing or damaged; an empty list means they are all there. */
export async function refreshReceiptUpload(ticketId: string) {
  return apiPost<{ ticket_id: string; uploads: ReceiptUploadLink[] }>(`/api/v1/tickets/${ticketId}/uploads`)
}

/** Tells the app the photos are uploaded; it checks S3 and queues the receipt to be read. */
export async function completeReceiptUpload(ticketId: string) {
  return apiPost<{ ticket_id: string; status: string }>(`/api/v1/tickets/${ticketId}/uploads:complete`)
}
