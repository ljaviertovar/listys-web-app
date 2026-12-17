// Protects: a receipt is queued for reading only once, only for its owner and only when every photo reached S3; it never takes more photos than allowed.
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createAuthenticatedClient } from '@/lib/api/auth'
import { createSupabaseMock, sequentialFrom } from '@/test/helpers'

import { completeReceiptUpload, createReceiptUpload } from '../receipt-upload.service'
import { createPagePost, enqueueRead, headPage, sha256HexToBase64 } from '../receipt-storage'

vi.mock('@/lib/api/auth', () => ({ createAuthenticatedClient: vi.fn() }))
vi.mock('@/lib/config/ocr-pipeline', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/config/ocr-pipeline')>()),
  OCR_ROLLOUT: { mode: 'on', percent: 100 },
}))
vi.mock('../receipt-storage', () => ({
  createPagePost: vi.fn(),
  enqueueRead: vi.fn(),
  headPage: vi.fn(),
  sha256HexToBase64: (hex: string) => `b64:${hex}`,
}))

const TICKET = '11111111-1111-4111-8111-111111111111'
const HASHES = ['a'.repeat(64), 'b'.repeat(64), 'c'.repeat(64)]
const PAGES = HASHES.map((sha256, page_index) => ({ page_index, storage_key: `tickets/${TICKET}/p${page_index}-x.jpg`, sha256 }))

function signIn(plan: Parameters<typeof sequentialFrom>[0]) {
  const { supabase } = createSupabaseMock()
  supabase.from = sequentialFrom(plan)
  vi.mocked(createAuthenticatedClient).mockResolvedValue({ supabase, user: { id: 'owner' } } as never)
  return supabase
}

const pending = { id: TICKET, ocr_status: 'pending_upload', image_storage: 's3', page_count: 3 }

beforeEach(() => {
  vi.mocked(headPage).mockReset()
  vi.mocked(enqueueRead).mockReset().mockResolvedValue(undefined)
  vi.mocked(createPagePost).mockReset()
})

describe('createReceiptUpload', () => {
  it.each([
    ['four photos', { page_count: 4, sha256: [...HASHES, 'd'.repeat(64)] }],
    ['no photos', { page_count: 0, sha256: [] }],
    ['a checksum missing', { page_count: 3, sha256: HASHES.slice(0, 2) }],
    ['the same photo twice', { page_count: 2, sha256: [HASHES[0], HASHES[0]] }],
  ])('refuses %s before creating anything', async (_name, body) => {
    const supabase = signIn({})

    await expect(createReceiptUpload(body)).rejects.toMatchObject({ status: 422 })

    expect(supabase.from).not.toHaveBeenCalled()
    expect(createPagePost).not.toHaveBeenCalled()
  })
})

describe('completeReceiptUpload', () => {
  it("does not reveal or queue another person's receipt", async () => {
    const supabase = signIn({ tickets: [{ data: null, error: null }] })

    await expect(completeReceiptUpload(TICKET)).rejects.toMatchObject({ status: 404 })

    expect(supabase.from).toHaveBeenCalledTimes(1)
    expect(headPage).not.toHaveBeenCalled()
    expect(enqueueRead).not.toHaveBeenCalled()
  })

  it('names the photo that is missing and does not queue the receipt', async () => {
    const supabase = signIn({ tickets: [{ data: pending, error: null }], ticket_pages: [{ data: PAGES, error: null }] })
    vi.mocked(headPage).mockImplementation(async key =>
      key.includes('/p1-') ? { exists: false } : { exists: true, sizeBytes: 1_000, checksumSha256: sha256HexToBase64(HASHES[Number(key.match(/\/p(\d)-/)![1])]) }
    )

    await expect(completeReceiptUpload(TICKET)).rejects.toMatchObject({ status: 409, details: { missing_pages: [1], invalid_pages: [] } })

    expect(enqueueRead).not.toHaveBeenCalled()
    // Only the lookups ran: the receipt was never moved to `queued`.
    expect(supabase.from).toHaveBeenCalledTimes(2)
  })

  it('refuses a photo whose checksum is not the one declared', async () => {
    signIn({ tickets: [{ data: pending, error: null }], ticket_pages: [{ data: PAGES, error: null }] })
    vi.mocked(headPage).mockResolvedValue({ exists: true, sizeBytes: 1_000, checksumSha256: 'b64:other' })

    await expect(completeReceiptUpload(TICKET)).rejects.toMatchObject({ status: 409, details: { invalid_pages: [0, 1, 2] } })
    expect(enqueueRead).not.toHaveBeenCalled()
  })

  it('sends one message when every photo is there, and none when another call already queued it', async () => {
    signIn({
      tickets: [{ data: pending, error: null }, { data: { id: TICKET }, error: null }],
      ticket_pages: [{ data: PAGES, error: null }],
    })
    vi.mocked(headPage).mockImplementation(async key => ({ exists: true, sizeBytes: 1_000, checksumSha256: `b64:${HASHES[Number(key.match(/\/p(\d)-/)![1])]}` }))

    await expect(completeReceiptUpload(TICKET)).resolves.toEqual({ ticket_id: TICKET, status: 'queued' })
    expect(enqueueRead).toHaveBeenCalledTimes(1)
    expect(enqueueRead).toHaveBeenCalledWith(TICKET)

    // A second call finds the receipt already past `pending_upload`, or loses the race for the update.
    vi.mocked(enqueueRead).mockClear()
    signIn({
      tickets: [{ data: pending, error: null }, { data: null, error: null }],
      ticket_pages: [{ data: PAGES, error: null }],
    })
    await completeReceiptUpload(TICKET)
    signIn({ tickets: [{ data: { ...pending, ocr_status: 'queued' }, error: null }] })
    await completeReceiptUpload(TICKET)
    expect(enqueueRead).not.toHaveBeenCalled()
  })

  it('puts the receipt back when the queue refuses the message', async () => {
    const supabase = signIn({
      tickets: [{ data: pending, error: null }, { data: { id: TICKET }, error: null }, { data: null, error: null }],
      ticket_pages: [{ data: PAGES, error: null }],
    })
    vi.mocked(headPage).mockImplementation(async key => ({ exists: true, sizeBytes: 1_000, checksumSha256: `b64:${HASHES[Number(key.match(/\/p(\d)-/)![1])]}` }))
    vi.mocked(enqueueRead).mockRejectedValue(new Error('SQS down'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    await expect(completeReceiptUpload(TICKET)).rejects.toMatchObject({ status: 503 })

    // lookup, queue, revert
    expect(supabase.from).toHaveBeenCalledTimes(4)
  })
})
