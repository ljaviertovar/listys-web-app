// Protects: the sign-in journey when an email confirmation code cannot establish a session.
import { expect, it, vi } from 'vitest'
import { GET } from '../route'

const { exchangeCodeForSession } = vi.hoisted(() => ({
  exchangeCodeForSession: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { exchangeCodeForSession } }),
}))

it('returns to sign-in and preserves the destination after a failed code exchange', async () => {
  exchangeCodeForSession.mockResolvedValue({ data: { session: null }, error: new Error('expired') })

  const response = await GET(new Request('http://localhost/auth/callback?code=expired-code&next=%2Flists'))
  const location = new URL(response.headers.get('location')!)

  expect(exchangeCodeForSession).toHaveBeenCalledWith('expired-code')
  expect(location.pathname).toBe('/auth/signin')
  expect(location.searchParams.get('next')).toBe('/lists')
  expect(location.searchParams.get('error')).toBe('callback_failed')
  expect(location.searchParams.has('code')).toBe(false)
})
