import { describe, it, expect, vi, beforeEach } from 'vitest'

import { createQueryBuilder, createSupabaseMock, TEST_UUID, TEST_UUID_2 } from '@/test/helpers'
import { ApiServiceError, ErrorCode } from '@/lib/api/http'

vi.mock('@/lib/api/auth', () => ({ createAuthenticatedClient: vi.fn() }))

import { createAuthenticatedClient } from '@/lib/api/auth'
import { PATCH } from '../[ticketId]/route'

const mockedAuth = vi.mocked(createAuthenticatedClient)

// Every edit first checks that the receipt was read (`status`); the next query is the edit itself (`write`).
function signIn(rpc: { data?: unknown; error?: unknown }, status: string | null = 'completed') {
  const { supabase } = createSupabaseMock({ rpcResults: { assign_ticket_store: rpc } })
  supabase.from.mockReturnValue(createQueryBuilder({ data: status ? { ocr_status: status } : null, error: null }))
  mockedAuth.mockResolvedValue({ supabase, user: { id: 'user-1' } } as never)
  return supabase
}

function queueWrite(supabase: ReturnType<typeof signIn>, write: ReturnType<typeof createQueryBuilder>) {
  const guard = createQueryBuilder({ data: { ocr_status: 'completed' }, error: null })
  supabase.from.mockReset()
  supabase.from.mockReturnValueOnce(guard).mockReturnValue(write)
}

const patch = (body: unknown, ticketId = TEST_UUID) =>
  PATCH(
    new Request(`http://localhost/api/v1/tickets/${ticketId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ ticketId }) },
  )

describe('PATCH ticket spending preference', () => {
  it.each([true, false])('saves %s only for an owned standalone receipt', async include => {
    const supabase = signIn({})
    const query = createQueryBuilder({ data: { include_in_spending: include }, error: null })
    queueWrite(supabase, query)

    const response = await patch({ include_in_spending: include })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ data: { include_in_spending: include } })
    expect(query.update).toHaveBeenCalledWith({ include_in_spending: include })
    expect(query.eq).toHaveBeenCalledWith('id', TEST_UUID)
    expect(query.eq).toHaveBeenCalledWith('user_id', 'user-1')
    expect(query.is).toHaveBeenCalledWith('shopping_session_id', null)
    expect(query.is).toHaveBeenCalledWith('uploaded_from_session_id', null)
    if (include) expect(query.gte).toHaveBeenCalledWith('total_amount', 0)
    else expect(query.gte).not.toHaveBeenCalled()
  })

  it('rejects invalid or mixed preferences and reports an invisible or ineligible receipt', async () => {
    const supabase = signIn({})
    expect((await patch({ include_in_spending: 'true' })).status).toBe(422)
    expect((await patch({ include_in_spending: true, store_id: TEST_UUID_2 })).status).toBe(422)
    expect(supabase.from).not.toHaveBeenCalled()
    signIn({}, null)
    expect((await patch({ include_in_spending: true })).status).toBe(404)
  })
})

// Protects: a receipt's date, store, group or spending changing while the worker may still replace them, or before a review settles them.
describe('PATCH /api/v1/tickets/:ticketId on a receipt that was not read', () => {
  beforeEach(() => vi.clearAllMocks())

  it.each(['pending_upload', 'queued', 'processing', 'paused_budget', 'needs_review', 'failed'])('answers 409 and changes nothing while the receipt is %s', async status => {
    const supabase = signIn({ data: { id: TEST_UUID }, error: null }, status)

    for (const body of [{ store_id: TEST_UUID_2 }, { purchase_date: '2026-11-19' }, { include_in_spending: true }, { group_id: TEST_UUID_2 }]) {
      const response = await patch(body)
      expect(response.status).toBe(409)
      expect((await response.json()).error.message).toMatch(/hasn’t been read yet/)
    }
    expect(supabase.rpc).not.toHaveBeenCalled()
    expect(supabase.from).toHaveBeenCalledTimes(4)
  })

  it('lets the person keep a possible duplicate in any state, which only clears the mark', async () => {
    const supabase = signIn({}, 'needs_review')
    const query = createQueryBuilder({ data: { id: TEST_UUID }, error: null })
    supabase.from.mockReturnValue(query)

    const response = await patch({ possible_duplicate_of: null })

    expect(response.status).toBe(200)
    expect(query.update).toHaveBeenCalledWith({ possible_duplicate_of: null })
    expect(query.eq).toHaveBeenCalledWith('user_id', 'user-1')
  })

  it('refuses to set a duplicate mark from the outside', async () => {
    const supabase = signIn({})

    expect((await patch({ possible_duplicate_of: TEST_UUID_2 })).status).toBe(422)
    expect(supabase.from).not.toHaveBeenCalled()
  })
})

describe('PATCH /api/v1/tickets/:ticketId with store_id', () => {
  beforeEach(() => vi.clearAllMocks())

  it('assigns one of the user’s stores through the database function', async () => {
    const supabase = signIn({ data: { id: TEST_UUID, store_id: TEST_UUID_2 }, error: null })

    const response = await patch({ store_id: TEST_UUID_2 })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ data: { id: TEST_UUID, store_id: TEST_UUID_2 } })
    expect(supabase.rpc).toHaveBeenCalledWith('assign_ticket_store', { p_ticket_id: TEST_UUID, p_store_id: TEST_UUID_2 })
  })

  it('clears the store with null', async () => {
    const supabase = signIn({ data: { id: TEST_UUID, store_id: null }, error: null })

    const response = await patch({ store_id: null })

    expect(response.status).toBe(200)
    expect(supabase.rpc).toHaveBeenCalledWith('assign_ticket_store', { p_ticket_id: TEST_UUID, p_store_id: null })
  })

  it('answers 404 for a store that is not the user’s', async () => {
    signIn({ data: null, error: { code: 'P0002', message: 'Store not found' } })

    const response = await patch({ store_id: TEST_UUID_2 })

    expect(response.status).toBe(404)
    expect((await response.json()).error.message).toBe('Store not found')
  })

  it('answers 404 for a receipt that is missing or someone else’s', async () => {
    signIn({ data: null, error: { code: 'P0002', message: 'Ticket not found' } })

    expect((await patch({ store_id: TEST_UUID_2 })).status).toBe(404)
  })

  it('answers 422 for an invalid store id or an empty body, without calling the database', async () => {
    const supabase = signIn({ data: null, error: null })

    expect((await patch({ store_id: 'not-a-uuid' })).status).toBe(422)
    expect((await patch({})).status).toBe(422)
    expect(supabase.rpc).not.toHaveBeenCalled()
  })

  it('answers 401 when signed out', async () => {
    mockedAuth.mockRejectedValue(new ApiServiceError(401, ErrorCode.UNAUTHORIZED, 'Unauthorized'))

    expect((await patch({ store_id: TEST_UUID_2 })).status).toBe(401)
  })
})

// Protects: a wrong purchase date moving a receipt's amount into the wrong month, and a date the person set being refused or mixed with other edits.
describe('PATCH /api/v1/tickets/:ticketId with purchase_date', () => {
  beforeEach(() => vi.clearAllMocks())

  it('saves a day for the owner and marks it as set by the person', async () => {
    const supabase = signIn({})
    const query = createQueryBuilder({ data: { purchase_date: '2026-11-19', purchase_date_by_user: true }, error: null })
    queueWrite(supabase, query)

    const response = await patch({ purchase_date: '2026-11-19' })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ data: { purchase_date: '2026-11-19', purchase_date_by_user: true } })
    expect(query.update).toHaveBeenCalledWith({ purchase_date: '2026-11-19', purchase_date_by_user: true, purchase_date_needs_confirmation: false })
    expect(query.eq).toHaveBeenCalledWith('id', TEST_UUID)
    expect(query.eq).toHaveBeenCalledWith('user_id', 'user-1')
  })

  it('refuses a day after today, a day that does not exist and a mixed payload before touching the database', async () => {
    const supabase = signIn({})
    const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

    expect((await patch({ purchase_date: nextWeek })).status).toBe(422)
    expect((await patch({ purchase_date: '2026-02-31' })).status).toBe(422)
    expect((await patch({ purchase_date: '2026-11-19', store_id: TEST_UUID_2 })).status).toBe(422)
    expect(supabase.from).not.toHaveBeenCalled()
  })
})
