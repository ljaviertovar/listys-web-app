// Protects: private receipt photos from disclosure to accounts that do not own the receipt.
import { expect, it, vi } from 'vitest'

import { createAuthenticatedClient } from '@/lib/api/auth'
import { createQueryBuilder, createSupabaseMock } from '@/test/helpers'

import { getTicketImageUrls } from '../tickets.service'

vi.mock('@/lib/api/auth', () => ({ createAuthenticatedClient: vi.fn() }))

it('requires the receipt owner before asking Storage to sign any photo', async () => {
  const { supabase } = createSupabaseMock()
  const receipt = createQueryBuilder({ data: null, error: null })
  supabase.from = vi.fn().mockReturnValue(receipt)
  vi.mocked(createAuthenticatedClient).mockResolvedValue({ supabase, user: { id: 'viewer' } } as never)

  await expect(getTicketImageUrls('private-receipt')).rejects.toMatchObject({ status: 404 })
  expect(receipt.eq).toHaveBeenCalledWith('id', 'private-receipt')
  expect(receipt.eq).toHaveBeenCalledWith('user_id', 'viewer')
  expect(supabase.storage.from).not.toHaveBeenCalled()
})
