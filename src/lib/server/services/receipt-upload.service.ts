import { randomUUID } from 'node:crypto'

import { createAuthenticatedClient } from '@/lib/api/auth'
import { ApiServiceError, ErrorCode } from '@/lib/api/http'
import { parseWithSchema } from '@/lib/api/zod'
import { OCR_IMAGE, OCR_PAGES, OCR_UPLOAD, OCR_USER_RETRIES } from '@/lib/config/ocr-pipeline'
import { createReceiptUploadSchema } from '@/lib/validations/receipt-upload'
import { createPagePost, enqueueRead, headPage, sha256HexToBase64 } from '@/lib/server/services/receipt-storage'

const NOT_AVAILABLE = () => new ApiServiceError(404, ErrorCode.NOT_FOUND, 'Not found')

/**
 * Creates the receipt as `pending_upload` with one row per photo and returns a presigned POST for each. Nothing is read
 * yet: the worker only starts after `completeReceiptUpload` has seen every photo in S3.
 */
export async function createReceiptUpload(input: unknown) {
  const { supabase, user } = await createAuthenticatedClient()
  const fields = parseWithSchema(createReceiptUploadSchema, input)

  // Counted before anything is created. Two requests at the same instant can both pass; the cap is a brake, not an exact limit.
  const { count: pending, error: pendingError } = await supabase
    .from('tickets')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('ocr_status', 'pending_upload')
  if (pendingError) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to start this upload. Please try again.')
  if ((pending ?? 0) >= OCR_UPLOAD.maxPendingPerUser) {
    throw new ApiServiceError(409, ErrorCode.LIMIT_EXCEEDED, `You already have ${OCR_UPLOAD.maxPendingPerUser} receipts waiting for photos. Finish or delete one to start another.`)
  }

  // Checked before anything is created; a trip or group that is missing and one that belongs to someone else look the same.
  if (fields.shopping_session_id) {
    const { data, error } = await supabase.from('shopping_sessions').select('id').eq('id', fields.shopping_session_id).eq('user_id', user.id).maybeSingle()
    if (error) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to check the trip.')
    if (!data) throw NOT_AVAILABLE()
  }
  if (fields.group_id) {
    const { data, error } = await supabase.from('groups').select('id').eq('id', fields.group_id).eq('user_id', user.id).maybeSingle()
    if (error) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to check the group.')
    if (!data) throw NOT_AVAILABLE()
  }

  const ticketId = randomUUID()
  const uploadId = randomUUID()
  const roles = OCR_PAGES.rolesByCount[fields.page_count as 1 | 2 | 3]
  // Opaque keys: no name, store or person in them, and the random part makes them impossible to guess.
  const keys = fields.sha256.map((_, index) => `tickets/${ticketId}/p${index}-${uploadId}.jpg`)

  const { error: ticketError } = await supabase.from('tickets').insert({
    id: ticketId,
    user_id: user.id,
    group_id: fields.group_id ?? null,
    store_name: fields.store_name ?? null,
    uploaded_from_session_id: fields.shopping_session_id ?? null,
    image_storage: 's3',
    page_count: fields.page_count,
    image_path: keys[0],
    image_paths: keys,
    ocr_status: 'pending_upload',
  })
  if (ticketError) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to start this upload. Please try again.')

  const { error: pagesError } = await supabase.from('ticket_pages').insert(
    fields.sha256.map((sha256, index) => ({ ticket_id: ticketId, page_index: index, storage_key: keys[index], sha256, role: roles[index] }))
  )
  if (pagesError) {
    // A receipt without its photo rows could never be completed; remove it (the pages cascade) instead of leaving it for the reconciler.
    await supabase.from('tickets').delete().eq('id', ticketId).eq('user_id', user.id)
    throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to start this upload. Please try again.')
  }

  try {
    const posts = await Promise.all(keys.map((key, index) => createPagePost(key, fields.sha256[index])))
    const expiresAt = new Date(Date.now() + OCR_UPLOAD.presignTtlMs).toISOString()
    return {
      ticket_id: ticketId,
      uploads: posts.map((post, index) => ({ page_index: index, role: roles[index], url: post.url, fields: post.fields, expires_at: expiresAt })),
    }
  } catch (error) {
    // Nothing was uploaded yet; the receipt would only wait for 7 days.
    await supabase.from('tickets').delete().eq('id', ticketId).eq('user_id', user.id)
    if (error instanceof ApiServiceError) throw error
    console.error('[receipt-upload] Could not prepare the photo uploads')
    throw new ApiServiceError(503, ErrorCode.INTERNAL_ERROR, 'Unable to prepare the upload. Please try again.')
  }
}

type PageProblems = { missing_pages: number[]; invalid_pages: number[] }

type StoredPage = { page_index: number; storage_key: string; sha256: string }

/** Asks S3 about every photo: absent ones are missing, present ones that break the declared size or checksum are invalid. */
async function findPageProblems(pages: StoredPage[]): Promise<PageProblems> {
  const problems: PageProblems = { missing_pages: [], invalid_pages: [] }
  const heads = await Promise.all(pages.map(page => headPage(page.storage_key)))
  heads.forEach((head, i) => {
    const page = pages[i]
    if (!head.exists) problems.missing_pages.push(page.page_index)
    else if (head.sizeBytes < 1 || head.sizeBytes > OCR_IMAGE.maxBytes || head.checksumSha256 !== sha256HexToBase64(page.sha256)) problems.invalid_pages.push(page.page_index)
  })
  return problems
}

/**
 * The barrier between "photos uploaded" and "receipt queued". It trusts S3, not the client: every photo declared at creation
 * must exist with the declared size range and checksum, and only the first call that sees all of them sends the message.
 */
export async function completeReceiptUpload(ticketId: string) {
  const { supabase, user } = await createAuthenticatedClient()

  const { data: ticket, error } = await supabase
    .from('tickets')
    .select('id, ocr_status, image_storage, page_count')
    .eq('id', ticketId)
    .eq('user_id', user.id)
    .maybeSingle()
  if (error) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to check this upload.')
  if (!ticket || ticket.image_storage !== 's3') throw NOT_AVAILABLE()

  // Repeating the call (a lost response, a double tap) reports where the receipt is and never queues it twice.
  if (ticket.ocr_status !== 'pending_upload') return { ticket_id: ticket.id, status: ticket.ocr_status as string }

  const { data: pages, error: pagesError } = await supabase
    .from('ticket_pages')
    .select('page_index, storage_key, sha256')
    .eq('ticket_id', ticket.id)
    .order('page_index', { ascending: true })
  if (pagesError) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to check this upload.')
  if (!pages || pages.length === 0 || pages.length !== ticket.page_count) {
    throw new ApiServiceError(409, ErrorCode.CONFLICT, 'This upload is incomplete. Start it again.')
  }

  const problems = await findPageProblems(pages)
  if (problems.missing_pages.length > 0 || problems.invalid_pages.length > 0) {
    throw new ApiServiceError(409, ErrorCode.CONFLICT, 'Some photos did not upload. Add them again to continue.', problems)
  }

  // Only one caller wins this update, so only one message is sent however many times the endpoint is called.
  const { data: queued, error: queueError } = await supabase
    .from('tickets')
    .update({ ocr_status: 'queued' })
    .eq('id', ticket.id)
    .eq('user_id', user.id)
    .eq('ocr_status', 'pending_upload')
    .select('id')
    .maybeSingle()
  if (queueError) throw new ApiServiceError(503, ErrorCode.INTERNAL_ERROR, 'Unable to start reading this receipt. Please try again.')
  if (!queued) return { ticket_id: ticket.id, status: 'queued' }

  try {
    await enqueueRead(ticket.id)
  } catch {
    // Put it back so the person can try again right away; if this also fails the reconciler re-sends it once it is stale.
    await supabase.from('tickets').update({ ocr_status: 'pending_upload' }).eq('id', ticket.id).eq('user_id', user.id).eq('ocr_status', 'queued')
    console.error('[receipt-upload] Could not queue the receipt')
    throw new ApiServiceError(503, ErrorCode.INTERNAL_ERROR, 'Unable to start reading this receipt. Please try again.')
  }

  return { ticket_id: ticket.id, status: 'queued' }
}

/**
 * New upload links for the photos of a receipt that never reached S3 (or arrived damaged), for someone who lost the first
 * links to a slow connection, a closed app or the 5 minutes they last. Photos that are already stored get no link, so a
 * retry sends only what failed. An empty list means everything is there and `completeReceiptUpload` is next.
 */
export async function refreshReceiptUpload(ticketId: string) {
  const { supabase, user } = await createAuthenticatedClient()

  const { data: ticket, error } = await supabase
    .from('tickets')
    .select('id, ocr_status, image_storage')
    .eq('id', ticketId)
    .eq('user_id', user.id)
    .maybeSingle()
  if (error) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to check this upload.')
  if (!ticket || ticket.image_storage !== 's3') throw NOT_AVAILABLE()
  if (ticket.ocr_status !== 'pending_upload') throw new ApiServiceError(409, ErrorCode.CONFLICT, 'This receipt is no longer waiting for photos.')

  const { data: pages, error: pagesError } = await supabase
    .from('ticket_pages')
    .select('page_index, storage_key, sha256, role')
    .eq('ticket_id', ticket.id)
    .order('page_index', { ascending: true })
  if (pagesError) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to check this upload.')
  if (!pages || pages.length === 0) throw new ApiServiceError(409, ErrorCode.CONFLICT, 'This upload is incomplete. Start it again.')

  const problems = await findPageProblems(pages)
  const wanted = new Set([...problems.missing_pages, ...problems.invalid_pages])
  const retry = pages.filter(page => wanted.has(page.page_index))

  try {
    const posts = await Promise.all(retry.map(page => createPagePost(page.storage_key, page.sha256)))
    const expiresAt = new Date(Date.now() + OCR_UPLOAD.presignTtlMs).toISOString()
    return {
      ticket_id: ticket.id,
      uploads: retry.map((page, i) => ({ page_index: page.page_index, role: page.role, url: posts[i].url, fields: posts[i].fields, expires_at: expiresAt })),
    }
  } catch (cause) {
    if (cause instanceof ApiServiceError) throw cause
    console.error('[receipt-upload] Could not prepare the photo uploads')
    throw new ApiServiceError(503, ErrorCode.INTERNAL_ERROR, 'Unable to prepare the upload. Please try again.')
  }
}

/**
 * Sends a failed receipt, or one that needs review, back to the queue. The person gets `OCR_USER_RETRIES.max` of these; each one raises `ocr_attempts`,
 * which makes the worker treat it as a new attempt (new quota charge, new budget reservation). A receipt in any other state
 * is being read or already has a result, so there is nothing to retry.
 */
export async function retryReceiptRead(ticketId: string) {
  const { supabase, user } = await createAuthenticatedClient()

  const { data: ticket, error } = await supabase
    .from('tickets')
    .select('id, ocr_status, image_storage, ocr_attempts')
    .eq('id', ticketId)
    .eq('user_id', user.id)
    .maybeSingle()
  if (error) throw new ApiServiceError(500, ErrorCode.INTERNAL_ERROR, 'Unable to check this receipt.')
  if (!ticket || ticket.image_storage !== 's3') throw NOT_AVAILABLE()

  const from = ticket.ocr_status
  if (from !== 'failed' && from !== 'needs_review') {
    throw new ApiServiceError(409, ErrorCode.CONFLICT, 'This receipt is not waiting for a retry. Please refresh its status.')
  }
  const attempts = ticket.ocr_attempts ?? 0
  if (attempts >= OCR_USER_RETRIES.max) {
    throw new ApiServiceError(409, ErrorCode.LIMIT_EXCEEDED, 'This receipt cannot be read again. Add its photos as a new receipt.')
  }

  // Both conditions repeat what was read: two taps at once cannot spend one retry twice or queue the receipt twice.
  const { data: queued, error: queueError } = await supabase
    .from('tickets')
    .update({ ocr_status: 'queued', ocr_attempts: attempts + 1, ocr_error: null, claimed_until: null })
    .eq('id', ticket.id)
    .eq('user_id', user.id)
    .eq('ocr_status', from)
    .eq('ocr_attempts', attempts)
    .select('id')
    .maybeSingle()
  if (queueError) throw new ApiServiceError(503, ErrorCode.INTERNAL_ERROR, 'Unable to start reading this receipt. Please try again.')
  if (!queued) throw new ApiServiceError(409, ErrorCode.CONFLICT, 'This receipt is already being read. Please refresh its status.')

  try {
    await enqueueRead(ticket.id)
  } catch {
    // The retry was not used if nothing was queued; if this also fails the reconciler re-sends the stale queued receipt.
    await supabase.from('tickets').update({ ocr_status: from, ocr_attempts: attempts }).eq('id', ticket.id).eq('user_id', user.id).eq('ocr_status', 'queued')
    console.error('[receipt-upload] Could not queue the receipt for a retry')
    throw new ApiServiceError(503, ErrorCode.INTERNAL_ERROR, 'Unable to start reading this receipt. Please try again.')
  }

  return { success: true }
}
