import { after } from 'next/server'
import { createAuthenticatedClient } from '@/lib/api/auth'
import { isUsablePrice } from '@/utils/is-usable-price'
import { ApiServiceError, ErrorCode } from '@/lib/api/http'
import { parseWithSchema } from '@/lib/api/zod'
import { mapRpcError, mapTicketSessionAttachRpcError } from '@/lib/server/services/rpc-errors'
import {
  mergeTicketItemsSchema,
  createBaseListFromTicketSchema,
  attachTicketToSessionSchema,
  updateTicketSchema,
  uploadTicketFieldsSchema,
} from '@/lib/validations/ticket'
import { MAX_IMAGES_PER_TICKET, MAX_ITEMS_PER_BASE_LIST, MAX_TICKET_IMAGE_MB } from '@/lib/config/limits'
import { getTicketImageMime } from '@/lib/validations/ticket-image'
import { safeOcrError, OCR_UNAVAILABLE_MESSAGE } from '@/lib/config/ocr-policy'
import { expireTicketReads, requestTicketOcr } from './ticket-ocr'
import { deletePhotos, signPhotoUrl } from '@/lib/server/services/receipt-storage'
import { retryReceiptRead } from '@/lib/server/services/receipt-upload.service'
import { resolveListGroupId } from '@/lib/server/services/default-group.service'
import { DUPLICATE_LIST_NAME_MESSAGE, findListByName } from '@/lib/server/services/find-list-by-name'
import type { StoreRef } from '@/types/stores'
import type { Ticket } from '@/types/tickets'

export async function getTickets(source?: 'direct') {
  const { supabase, user } = await createAuthenticatedClient()
  await expireTicketReads(supabase, user.id)

  let query = supabase
    .from('tickets')
    .select(`
      *,
      group:groups(name),
      base_list:base_lists(id, name),
      store:stores(id, name)
    `)
    .eq('user_id', user.id)
  if (source === 'direct') query = query.is('uploaded_from_session_id', null)
  const { data: tickets, error } = await query.order('created_at', { ascending: false })

  if (error) {
    throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, error.message)
  }

  return tickets?.map(ticket => ({ ...ticket, ocr_error: safeOcrError(ticket.ocr_error) }))
}

export async function getTicket(id: string) {
  const { supabase, user } = await createAuthenticatedClient()
  await expireTicketReads(supabase, user.id, id)

  const { data: ticket, error: ticketError } = await supabase
    .from('tickets')
    .select(`
      *,
      base_list:base_lists(id, name),
      store:stores(id, name)
    `)
    .eq('id', id)
    .eq('user_id', user.id)
    .single()

  if (ticketError) {
    const status = ticketError.code === 'PGRST116' ? 404 : 500
    throw new ApiServiceError(status, status === 404 ? ErrorCode.NOT_FOUND : ErrorCode.INTERNAL_ERROR, ticketError.message)
  }

  const { data: items, error: itemsError } = await supabase.from('ticket_items').select('*').eq('ticket_id', id)

  if (itemsError) {
    console.error('[getTicket] Error fetching items:', itemsError)
  }

  const storeSuggestion = ticket.store_id ? null : await suggestStore(supabase, ticket.store_name)
  let shoppingSession: { id: string; name: string; status: string | null } | null = null
  if (ticket.shopping_session_id) {
    const { data: session, error: sessionError } = await supabase
      .from('shopping_sessions')
      .select('id, name, status')
      .eq('id', ticket.shopping_session_id)
      .eq('user_id', user.id)
      .maybeSingle()
    if (sessionError) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to load the attached trip.')
    shoppingSession = session
  }

  return { ...ticket, ocr_error: safeOcrError(ticket.ocr_error), shopping_session: shoppingSession, store_suggestion: storeSuggestion, items: items || [] }
}

/**
 * The store the receipt's raw name resolves to, offered for one-tap confirmation. A failure only costs the suggestion:
 * the receipt still loads, and only the error code is logged.
 */
async function suggestStore(
  supabase: Awaited<ReturnType<typeof createAuthenticatedClient>>['supabase'],
  rawName: string | null
): Promise<StoreRef | null> {
  if (!rawName?.trim()) return null

  const { data: storeId, error } = await supabase.rpc('resolve_store', { p_raw_name: rawName })
  if (error) {
    console.error('[getTicket] could not resolve the store', { code: error.code })
    return null
  }
  if (!storeId) return null

  const { data: store, error: storeError } = await supabase.from('stores').select('id, name').eq('id', storeId).maybeSingle()
  if (storeError) {
    console.error('[getTicket] could not read the suggested store', { code: storeError.code })
    return null
  }

  return store ?? null
}

export async function getTicketStatus(id: string) {
  const { supabase, user } = await createAuthenticatedClient()
  await expireTicketReads(supabase, user.id, id)
  const { data: ticket, error } = await supabase
    .from('tickets')
    .select('id, ocr_status')
    .eq('id', id)
    .eq('user_id', user.id)
    .single()

  if (error) {
    const status = error.code === 'PGRST116' ? 404 : 500
    throw new ApiServiceError(status, status === 404 ? ErrorCode.NOT_FOUND : ErrorCode.INTERNAL_ERROR, error.message)
  }

  return { ocr_status: ticket?.ocr_status ?? null }
}

export async function mergeTicketItemsToBaseList(data: unknown) {
  const { supabase } = await createAuthenticatedClient()

  const validation = mergeTicketItemsSchema.safeParse(data)
  if (!validation.success) {
    throw new ApiServiceError(422, ErrorCode.VALIDATION_ERROR, validation.error.issues[0]?.message ?? 'Invalid payload')
  }

  const { ticket_id, base_list_id, items: itemsToMerge, links } = validation.data
  const selectedItemIds = itemsToMerge.filter(i => i.merge).map(i => i.id)

  if (selectedItemIds.length === 0) {
    throw new ApiServiceError(400, ErrorCode.BAD_REQUEST, 'No items to merge')
  }

  const { data: mergeSummary, error: mergeError } = await supabase.rpc('merge_ticket_items_to_base_list', {
    p_ticket_id: ticket_id,
    p_base_list_id: base_list_id,
    p_item_ids: selectedItemIds,
    p_max_items: MAX_ITEMS_PER_BASE_LIST,
    p_links: links && links.length > 0 ? links : null,
  })

  if (mergeError) {
    throw mapRpcError(mergeError, 'tickets')
  }

  const summary = Array.isArray(mergeSummary) ? mergeSummary[0] : mergeSummary
  return {
    success: true,
    new_count: Number(summary?.new_count ?? 0),
    updated_count: Number(summary?.updated_count ?? 0),
    skipped_count: Number(summary?.skipped_count ?? 0),
  }
}

export type TicketItemMatch = {
  ticket_item_id: string
  match: 'name' | 'alias' | 'none'
  base_list_item: { id: string; name: string } | null
  suggestion: { id: string; name: string } | null
}

export type TicketMatchesResult = {
  data: TicketItemMatch[]
  meta: { base_list: { id: string; name: string } | null }
}

/**
 * How every line of the receipt would match the list: an item with the same name, an item remembered from an earlier
 * link, or none (a new item). The same database rules decide the merge, so this preview cannot disagree with it.
 */
async function getOwnReviewList(
  supabase: Awaited<ReturnType<typeof createAuthenticatedClient>>['supabase'],
  listId: string,
  userId: string,
): Promise<{ id: string; name: string } | null> {
  const { data, error } = await supabase
    .from('base_lists')
    .select('id, name')
    .eq('id', listId)
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to load the review list.')
  return data
}

async function resolveReviewTarget(
  supabase: Awaited<ReturnType<typeof createAuthenticatedClient>>['supabase'],
  ticketId: string,
  userId: string,
): Promise<{ id: string; name: string } | null> {
  const { data: ticket, error: ticketError } = await supabase
    .from('tickets')
    .select('base_list_id')
    .eq('id', ticketId)
    .eq('user_id', userId)
    .maybeSingle()

  if (ticketError) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to load the receipt.')
  if (!ticket) throw new ApiServiceError(404, ErrorCode.NOT_FOUND, 'Ticket not found')

  if (ticket.base_list_id) {
    const receiptList = await getOwnReviewList(supabase, ticket.base_list_id, userId)
    if (receiptList) return receiptList
  }

  const { data: latestTicket, error: latestTicketError } = await supabase
    .from('tickets')
    .select('base_list:base_lists!inner(id, name, user_id)')
    .eq('user_id', userId)
    .eq('base_list.user_id', userId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (latestTicketError) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to load the recent review list.')
  const latestList = latestTicket?.base_list
  if (latestList && !Array.isArray(latestList)) return { id: latestList.id, name: latestList.name }

  const { data: oldestList, error: oldestListError } = await supabase
    .from('base_lists')
    .select('id, name')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (oldestListError) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to load the review list.')
  return oldestList
}

export async function getTicketMatches(ticketId: string, baseListId?: string): Promise<TicketMatchesResult> {
  const { supabase, user } = await createAuthenticatedClient()
  const baseList = baseListId
    ? await getOwnReviewList(supabase, baseListId, user.id)
    : await resolveReviewTarget(supabase, ticketId, user.id)

  if (baseListId && !baseList) throw new ApiServiceError(404, ErrorCode.NOT_FOUND, 'Base list not found')
  if (!baseList) return { data: [], meta: { base_list: null } }

  const [matchesResult, suggestionsResult] = await Promise.all([
    supabase.rpc('ticket_item_matches', { p_ticket_id: ticketId, p_base_list_id: baseList.id }),
    supabase.rpc('ticket_item_suggestions', { p_ticket_id: ticketId, p_base_list_id: baseList.id }),
  ])

  if (matchesResult.error) throw mapRpcError(matchesResult.error, 'tickets')
  if (suggestionsResult.error) throw mapRpcError(suggestionsResult.error, 'tickets')

  const suggestionsByTicketItem = new Map(
    (suggestionsResult.data ?? []).map(row => [row.ticket_item_id, { id: row.base_list_item_id, name: row.base_list_item_name }]),
  )

  return {
    data: (matchesResult.data ?? []).map(row => ({
      ticket_item_id: row.ticket_item_id,
      match: row.match_kind,
      base_list_item: row.base_list_item_id && row.base_list_item_name ? { id: row.base_list_item_id, name: row.base_list_item_name } : null,
      suggestion: suggestionsByTicketItem.get(row.ticket_item_id) ?? null,
    })),
    meta: { base_list: { id: baseList.id, name: baseList.name } },
  }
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

export async function getTicketSessionCandidates(ticketId: string): Promise<TicketSessionCandidate[]> {
  const { supabase } = await createAuthenticatedClient()
  const { data, error } = await supabase.rpc('ticket_session_candidates', { p_ticket_id: ticketId })
  if (error) throw mapRpcError(error, 'tickets')

  return (data ?? []).map(row => ({
    id: row.id,
    name: row.name,
    status: row.status,
    started_at: row.started_at,
    completed_at: row.completed_at,
    store: row.store_id && row.store_name ? { id: row.store_id, name: row.store_name } : null,
    base_list: { id: row.base_list_id, name: row.base_list_name },
    checked_count: row.checked_count,
    item_count: row.item_count,
  }))
}

export async function getTicketSessionMatches(ticketId: string, sessionId: string) {
  const { supabase } = await createAuthenticatedClient()
  const { data, error } = await supabase.rpc('ticket_session_matches', {
    p_ticket_id: ticketId,
    p_session_id: sessionId,
  })
  if (error) throw mapRpcError(error, 'tickets')

  return (data ?? []).map(row => ({
    ticket_item_id: row.ticket_item_id,
    match: row.match_kind,
    shopping_session_item: row.shopping_session_item_id && row.shopping_session_item_name
      ? { id: row.shopping_session_item_id, name: row.shopping_session_item_name, checked: row.checked }
      : null,
  }))
}

export async function attachTicketToSession(ticketId: string, input: unknown) {
  const payload = parseWithSchema(attachTicketToSessionSchema, input)
  const { supabase, user } = await createAuthenticatedClient()

  // A receipt uploaded from a trip belongs to that trip and to no other; one uploaded elsewhere can be attached to the trip
  // the user chose it from. Checked here rather than in the RPC, which stays the single writer of the attachment itself.
  const { data: ticket, error: ticketError } = await supabase
    .from('tickets')
    .select('uploaded_from_session_id, ocr_status, total_items')
    .eq('id', ticketId)
    .eq('user_id', user.id)
    .maybeSingle()
  if (ticketError) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Something went wrong. Please try again.')
  if (!ticket) throw new ApiServiceError(404, ErrorCode.NOT_FOUND, 'Not found')
  if (ticket.ocr_status === 'completed' && ticket.total_items === 0) {
    throw new ApiServiceError(422, ErrorCode.VALIDATION_ERROR, 'This receipt has no readable items. Try reading it again or upload a clearer photo.')
  }
  if (ticket.uploaded_from_session_id !== null && ticket.uploaded_from_session_id !== payload.shopping_session_id) {
    throw new ApiServiceError(409, ErrorCode.CONFLICT, 'This receipt cannot be attached to that trip.', {
      reason: 'RECEIPT_NOT_FROM_TRIP',
    })
  }

  const { data, error } = await supabase.rpc('attach_receipt_to_session', {
    p_ticket_id: ticketId,
    p_session_id: payload.shopping_session_id,
    p_links: payload.links?.map(link => ({
      ticket_item_id: link.ticket_item_id,
      shopping_session_item_id: link.shopping_session_item_id,
    })) ?? [],
    p_added_item_ids: payload.added_item_ids ?? [],
    p_total_amount: payload.total_amount ?? null,
    p_complete_session: payload.complete_session ?? true,
    p_max_items: MAX_ITEMS_PER_BASE_LIST,
  })

  if (error) throw mapTicketSessionAttachRpcError(error)
  const summary = Array.isArray(data) ? data[0] : data
  if (!summary) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Something went wrong. Please try again.')

  return {
    completed_now: summary.completed_now,
    matched_count: summary.matched_count,
    checked_now_count: summary.checked_now_count,
    added_count: summary.added_count,
    priced_count: summary.priced_count,
    over_limit_count: summary.over_limit_count,
    replayed: summary.replayed,
  }
}

export async function createBaseListFromTicket(data: unknown) {
  const { supabase, user } = await createAuthenticatedClient()

  const validation = createBaseListFromTicketSchema.safeParse(data)
  if (!validation.success) {
    throw new ApiServiceError(422, ErrorCode.VALIDATION_ERROR, validation.error.issues[0]?.message ?? 'Invalid payload')
  }

  const { ticket_id, group_id: requestedGroupId, name, item_ids } = validation.data

  const { data: ticket, error: ticketLookupError } = await supabase
    .from('tickets')
    .select('id, shopping_session_id')
    .eq('id', ticket_id)
    .eq('user_id', user.id)
    .maybeSingle()

  if (ticketLookupError) {
    throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to load this receipt.')
  }
  if (!ticket) throw new ApiServiceError(404, ErrorCode.NOT_FOUND, 'Ticket not found')
  if (ticket.shopping_session_id) {
    throw new ApiServiceError(409, ErrorCode.CONFLICT, 'This receipt is already attached to a trip.', {
      reason: 'RECEIPT_ATTACHED',
    })
  }

  const { data: ticketItems, error: ticketError } = await supabase
    .from('ticket_items')
    .select('*')
    .eq('ticket_id', ticket_id)
    .in('id', item_ids)

  if (ticketError) {
    throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, ticketError.message)
  }

  if (!ticketItems || ticketItems.length === 0) {
    throw new ApiServiceError(400, ErrorCode.BAD_REQUEST, 'No items to add')
  }

  if (ticketItems.length > MAX_ITEMS_PER_BASE_LIST) {
    throw new ApiServiceError(
      409,
      ErrorCode.LIMIT_EXCEEDED,
      `Cannot create list with ${ticketItems.length} items. Maximum allowed is ${MAX_ITEMS_PER_BASE_LIST} items per list.`
    )
  }

  if (await findListByName(supabase, user.id, name)) {
    throw new ApiServiceError(409, ErrorCode.CONFLICT, DUPLICATE_LIST_NAME_MESSAGE)
  }

  const group_id = await resolveListGroupId(supabase, user.id, requestedGroupId)

  const { data: baseList, error: createError } = await supabase
    .from('base_lists')
    .insert({ user_id: user.id, group_id, name })
    .select()
    .single()

  if (createError) {
    throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, createError.message)
  }

  const itemsToInsert = ticketItems.map((item, index) => ({
    base_list_id: baseList.id,
    name: item.name,
    quantity: item.quantity || 1,
    unit: item.unit,
    category: item.category,
    sort_order: index,
    // The line's price starts the item's average, as merging into a list does.
    average_price: isUsablePrice(item.price) ? item.price : null,
  }))

  const { error: insertError } = await supabase.from('base_list_items').insert(itemsToInsert)

  if (insertError) {
    throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, insertError.message)
  }

  await supabase.from('tickets').update({ base_list_id: baseList.id, group_id }).eq('id', ticket_id)

  return baseList
}

export async function deleteTicket(id: string) {
  const { supabase, user } = await createAuthenticatedClient()

  const { data: ticket } = await supabase
    .from('tickets')
    .select('image_path, image_paths, image_storage')
    .eq('id', id)
    .eq('user_id', user.id)
    .single()

  const imagesToDelete: string[] = []

  // Photos of the S3 pipeline: removed before the row so a failure leaves the receipt (and its photos) to try again.
  if (ticket && ticket.image_storage === 's3') {
    const { data: pages, error: pagesError } = await supabase.from('ticket_pages').select('storage_key').eq('ticket_id', id)
    if (pagesError) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to delete this receipt. Please try again.')
    try {
      await deletePhotos((pages ?? []).map(page => page.storage_key))
    } catch {
      console.error('[tickets] Could not delete the receipt photos')
      throw new ApiServiceError(503, ErrorCode.INTERNAL_ERROR, 'Unable to delete this receipt. Please try again.')
    }
  } else if (ticket && typeof ticket === 'object' && !('code' in ticket)) {
    if (Array.isArray((ticket as { image_paths?: string[] }).image_paths)) {
      imagesToDelete.push(...((ticket as { image_paths?: string[] }).image_paths ?? []))
    } else if ((ticket as { image_path?: string | null }).image_path) {
      imagesToDelete.push((ticket as { image_path?: string }).image_path as string)
    }
  }

  if (imagesToDelete.length > 0) {
    const { error: storageError } = await supabase.storage.from('tickets').remove(imagesToDelete)
    if (storageError) {
      console.error('Failed to delete images from storage:', storageError)
    }
  }

  const { error } = await supabase.from('tickets').delete().eq('id', id).eq('user_id', user.id)

  if (error) {
    throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, error.message)
  }

  return { success: true }
}

/**
 * A receipt's date, store, group and spending flag change only once it was read successfully. While it is queued or being
 * read the worker may still replace what is on it, and a receipt that needs review has not been accepted yet.
 */
async function assertReceiptIsRead(supabase: Awaited<ReturnType<typeof createAuthenticatedClient>>['supabase'], userId: string, id: string) {
  const { data, error } = await supabase.from('tickets').select('ocr_status').eq('id', id).eq('user_id', userId).maybeSingle()
  if (error) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to check this receipt.')
  if (!data) throw new ApiServiceError(404, ErrorCode.NOT_FOUND, 'Ticket not found')
  if (data.ocr_status !== 'completed') {
    throw new ApiServiceError(409, ErrorCode.CONFLICT, 'This receipt hasn’t been read yet, so its details can’t be changed.')
  }
}

export async function updateTicket(id: string, data: unknown) {
  const { supabase, user } = await createAuthenticatedClient()

  const validation = updateTicketSchema.safeParse(data)
  if (!validation.success) {
    throw new ApiServiceError(422, ErrorCode.VALIDATION_ERROR, validation.error.issues[0]?.message ?? 'Invalid payload')
  }

  // Keeping a flagged receipt only clears the flag, so it is allowed in any state.
  if ('possible_duplicate_of' in validation.data) {
    const { data: kept, error } = await supabase.from('tickets')
      .update({ possible_duplicate_of: null })
      .eq('id', id)
      .eq('user_id', user.id)
      .select('id')
      .maybeSingle()
    if (error) {
      console.error('[tickets] could not keep the receipt', { code: error.code })
      throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to keep this receipt.')
    }
    if (!kept) throw new ApiServiceError(404, ErrorCode.NOT_FOUND, 'Ticket not found')
    return { possible_duplicate_of: null }
  }

  await assertReceiptIsRead(supabase, user.id, id)

  if (typeof validation.data.include_in_spending === 'boolean') {
    const include = validation.data.include_in_spending
    let query = supabase.from('tickets')
      .update({ include_in_spending: include })
      .eq('id', id)
      .eq('user_id', user.id)
      .is('shopping_session_id', null)
      .is('uploaded_from_session_id', null)

    if (include) query = query.gte('total_amount', 0)

    const { data: updated, error } = await query.select('include_in_spending').maybeSingle()
    if (error) {
      console.error('[tickets] could not update spending preference', { code: error.code })
      throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to save the spending preference.')
    }
    if (!updated) {
      throw new ApiServiceError(404, ErrorCode.NOT_FOUND, 'This receipt is no longer eligible. Refresh and try again.')
    }
    return updated
  }

  if (typeof validation.data.purchase_date === 'string') {
    // The flag keeps a new read of the receipt from replacing a date the person chose.
    const { data: updated, error } = await supabase.from('tickets')
      // Choosing a date, or accepting the proposed one, also settles the "please confirm" notice.
      .update({ purchase_date: validation.data.purchase_date, purchase_date_by_user: true, purchase_date_needs_confirmation: false })
      .eq('id', id)
      .eq('user_id', user.id)
      .select('purchase_date, purchase_date_by_user')
      .maybeSingle()
    if (error) {
      console.error('[tickets] could not update purchase date', { code: error.code })
      throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to save the purchase date.')
    }
    if (!updated) throw new ApiServiceError(404, ErrorCode.NOT_FOUND, 'Ticket not found')
    return updated
  }

  const { group_id, store_id } = validation.data

  if (group_id !== undefined && group_id !== null) {
    const { data: group, error: groupError } = await supabase
      .from('groups')
      .select('id')
      .eq('id', group_id)
      .eq('user_id', user.id)
      .single()

    if (groupError || !group) {
      throw new ApiServiceError(404, ErrorCode.NOT_FOUND, 'Group not found')
    }
  }

  let ticket: Ticket | null = null

  // Assigning a store also teaches the receipt's raw name as an alias of that store, so it goes through the database
  // function that does both in one transaction (and checks that store and receipt are the caller's).
  if (store_id !== undefined) {
    const { data: assigned, error: assignError } = await supabase.rpc('assign_ticket_store', {
      p_ticket_id: id,
      p_store_id: store_id,
    })
    if (assignError || !assigned) throw mapRpcError(assignError ?? {}, 'tickets')
    ticket = assigned
  }

  if (group_id !== undefined) {
    const { data: updated, error } = await supabase
      .from('tickets')
      .update({ group_id })
      .eq('id', id)
      .eq('user_id', user.id)
      .select('*')
      .single()

    if (error) {
      const status = error.code === 'PGRST116' ? 404 : 500
      throw new ApiServiceError(status, status === 404 ? ErrorCode.NOT_FOUND : ErrorCode.INTERNAL_ERROR, error.message)
    }
    ticket = updated
  }

  return ticket
}

export async function retryTicketOCR(id: string) {
  const { supabase, user } = await createAuthenticatedClient()
  await expireTicketReads(supabase, user.id, id)

  const { data: ticket, error: ticketError } = await supabase
    .from('tickets')
    .select('*')
    .eq('id', id)
    .eq('user_id', user.id)
    .single()

  if (ticketError || !ticket) {
    throw new ApiServiceError(404, ErrorCode.NOT_FOUND, 'Ticket not found')
  }

  // Receipts of the S3 pipeline go back to the queue; the rest of this function is the synchronous path.
  if (ticket.image_storage === 's3') return retryReceiptRead(ticket.id)

  const imagePaths: string[] =
    Array.isArray((ticket as unknown as { image_paths?: string[] }).image_paths) &&
    (ticket as unknown as { image_paths: string[] }).image_paths.length > 0
      ? (ticket as unknown as { image_paths: string[] }).image_paths
      : ticket.image_path
        ? [ticket.image_path]
        : []

  if (imagePaths.length === 0) {
    throw new ApiServiceError(400, ErrorCode.BAD_REQUEST, 'No image paths found for this receipt.')
  }

  if (ticket.ocr_status === 'pending' || ticket.ocr_status === 'processing') {
    throw new ApiServiceError(409, ErrorCode.CONFLICT, 'This receipt is already being read. Please wait for it to finish.')
  }

  const attemptStartedAt = new Date().toISOString()
  const { data: claimed, error: updateError } = await supabase
    .from('tickets')
    .update({ ocr_status: 'pending', total_items: 0, total_amount: null, processed_at: attemptStartedAt, ocr_error: null })
    .eq('id', id)
    .eq('user_id', user.id)
    .in('ocr_status', ['failed', 'completed'])
    .select('id')
    .maybeSingle()

  if (updateError) {
    throw new ApiServiceError(503, ErrorCode.INTERNAL_ERROR, 'Unable to start reading this receipt. Please try again.')
  }
  if (!claimed) throw new ApiServiceError(409, ErrorCode.CONFLICT, 'This receipt is already being read. Please refresh its status.')

  const { error: clearError } = await supabase.from('ticket_items').delete().eq('ticket_id', id)
  if (clearError) {
    await supabase.from('tickets').update({ ocr_status: 'failed', ocr_error: OCR_UNAVAILABLE_MESSAGE })
      .eq('id', id).eq('user_id', user.id).eq('processed_at', attemptStartedAt).eq('ocr_status', 'pending')
    throw new ApiServiceError(503, ErrorCode.INTERNAL_ERROR, 'Unable to prepare this receipt for reading. Please try again.')
  }

  const signedUrls: string[] = []
  for (const path of imagePaths) {
    const { data: signedUrlData, error: signedUrlError } = await supabase.storage.from('tickets').createSignedUrl(path, 3600)
    if (signedUrlError || !signedUrlData?.signedUrl) continue
    signedUrls.push(signedUrlData.signedUrl)
  }

  if (signedUrls.length === 0) {
    await supabase
      .from('tickets')
      .update({ ocr_status: 'failed', ocr_error: OCR_UNAVAILABLE_MESSAGE })
      .eq('id', id)

    throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Failed to generate image URL')
  }

  await requestTicketOcr(supabase, user.id, id, signedUrls, attemptStartedAt)

  return { success: true }
}

export async function assignTicketToGroup(ticketId: string, groupId: string) {
  await updateTicket(ticketId, { group_id: groupId })
  return { success: true }
}

export async function getTicketImageUrls(id: string) {
  const { supabase, user } = await createAuthenticatedClient()
  const { data, error } = await supabase.from('tickets').select('image_path, image_paths, image_storage')
    .eq('id', id).eq('user_id', user.id).maybeSingle()
  if (error) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to load receipt photos.')
  if (!data) throw new ApiServiceError(404, ErrorCode.NOT_FOUND, 'Not found')

  if (data.image_storage === 's3') {
    const { data: pages, error: pagesError } = await supabase.from('ticket_pages').select('storage_key')
      .eq('ticket_id', id).order('page_index', { ascending: true })
    if (pagesError) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to load receipt photos.')
    const urls = await Promise.all((pages ?? []).map(page => signPhotoUrl(page.storage_key).catch(() => null)))
    return { urls: urls.filter((url): url is string => url !== null) }
  }

  const paths = data.image_paths?.length ? data.image_paths : data.image_path ? [data.image_path] : []
  const signed = await Promise.all(paths.map(path => supabase.storage.from('tickets').createSignedUrl(path, 3600)))
  return { urls: signed.flatMap(({ data, error }) => !error && data?.signedUrl ? [data.signedUrl] : []) }
}

export async function uploadTicket(formData: FormData) {
  const { supabase, user } = await createAuthenticatedClient()

  const entries = formData.getAll('files')
  const files = entries.filter((file): file is File => typeof file !== 'string')
  if (files.length !== entries.length) {
    throw new ApiServiceError(400, ErrorCode.BAD_REQUEST, 'Choose valid image files')
  }
  const fields = parseWithSchema(uploadTicketFieldsSchema, {
    group_id: formData.get('group_id'),
    store_name: formData.get('store_name'),
    shopping_session_id: formData.get('shopping_session_id'),
  })
  const storeName = fields.store_name ?? null
  const originSessionId = fields.shopping_session_id ?? null

  if (!files || files.length === 0) {
    throw new ApiServiceError(400, ErrorCode.BAD_REQUEST, 'No files provided')
  }

  if (files.length > MAX_IMAGES_PER_TICKET) {
    throw new ApiServiceError(400, ErrorCode.BAD_REQUEST, `Maximum ${MAX_IMAGES_PER_TICKET} images per ticket`)
  }

  for (const file of files) {
    if (file.size === 0) throw new ApiServiceError(400, ErrorCode.BAD_REQUEST, 'Choose a non-empty JPG or PNG image')
    if (file.size > MAX_TICKET_IMAGE_MB * 1024 * 1024) {
      throw new ApiServiceError(400, ErrorCode.BAD_REQUEST, `Each file must be less than ${MAX_TICKET_IMAGE_MB}MB`)
    }
    const imageMime = getTicketImageMime(new Uint8Array(await file.slice(0, 8).arrayBuffer()))
    if (!imageMime || (file.type && file.type !== imageMime)) {
      throw new ApiServiceError(400, ErrorCode.BAD_REQUEST, 'Choose a valid JPG or PNG image')
    }
  }

  // Checked before any photo is stored; a trip that is missing and one that belongs to someone else look the same.
  if (originSessionId) {
    const { data: origin, error: originError } = await supabase
      .from('shopping_sessions')
      .select('id')
      .eq('id', originSessionId)
      .eq('user_id', user.id)
      .maybeSingle()
    if (originError) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to check the trip.')
    if (!origin) throw new ApiServiceError(404, ErrorCode.NOT_FOUND, 'Not found')
  }

  if (fields.group_id) {
    const { data: group, error } = await supabase.from('groups').select('id')
      .eq('id', fields.group_id).eq('user_id', user.id).maybeSingle()
    if (error) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to check the group.')
    if (!group) throw new ApiServiceError(404, ErrorCode.NOT_FOUND, 'Not found')
  }

  const uploadedPaths: string[] = []
  const timestamp = Date.now()

  for (let i = 0; i < files.length; i++) {
    const file = files[i]
    const imageMime = getTicketImageMime(new Uint8Array(await file.slice(0, 8).arrayBuffer()))
    const ext = imageMime === 'image/png' ? 'png' : 'jpg'

    const rand = Math.random().toString(36).slice(2, 8)
    let candidate = `${user.id}/${timestamp}_${i + 1}_${rand}.${ext}`
    candidate = candidate.replace(/[^a-zA-Z0-9-_.\\/]/g, '_')
    candidate = candidate.replace(/_+/g, '_')
    candidate = candidate
      .split('/')
      .map(seg => seg.replace(/^[_\.]+|[_\.]+$/g, ''))
      .join('/')

    const { error: uploadError } = await supabase.storage.from('tickets').upload(candidate, file)

    if (uploadError) {
      if (uploadedPaths.length > 0) {
        await supabase.storage.from('tickets').remove(uploadedPaths)
      }
      throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, uploadError.message)
    }

    uploadedPaths.push(candidate)
  }

  const attemptStartedAt = new Date().toISOString()
  const { data: ticket, error: ticketError } = await supabase
    .from('tickets')
    .insert({
      user_id: user.id,
      group_id: fields.group_id ?? null,
      image_path: uploadedPaths[0],
      image_paths: uploadedPaths,
      store_name: storeName,
      uploaded_from_session_id: originSessionId,
      ocr_status: 'pending',
      processed_at: attemptStartedAt,
    })
    .select()
    .single()

  if (ticketError) {
    await supabase.storage.from('tickets').remove(uploadedPaths)
    throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, ticketError.message)
  }

  const signedUrls: string[] = []
  for (const path of uploadedPaths) {
    const { data: signedUrlData, error: signedUrlError } = await supabase.storage.from('tickets').createSignedUrl(path, 60 * 60)

    if (signedUrlError || !signedUrlData?.signedUrl) {
      continue
    }

    signedUrls.push(signedUrlData.signedUrl)
  }

  if (signedUrls.length === 0) {
    await supabase
      .from('tickets')
      .update({ ocr_status: 'failed', ocr_error: OCR_UNAVAILABLE_MESSAGE })
      .eq('id', ticket.id)

    return { ticketId: ticket.id }
  }

  // Keep the bounded OCR request alive after the upload response on serverless hosts.
  after(async () => {
    try {
      await requestTicketOcr(supabase, user.id, ticket.id, signedUrls, attemptStartedAt)
    } catch {
      // The request helper persists a safe failure; never log provider responses or credentials.
      console.error('[tickets] Receipt reading did not complete')
    }
  })

  return { ticketId: ticket.id }
}
