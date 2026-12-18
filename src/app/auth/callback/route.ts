import { createClient } from '@/lib/supabase/server'
import { safeNextPath } from '@/utils'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const authCodeSchema = z.string().min(1)

export async function GET(request: Request) {
  const requestUrl = new URL(request.url)
  const code = authCodeSchema.safeParse(requestUrl.searchParams.get('code'))
  const origin = requestUrl.origin
  const next = safeNextPath(requestUrl.searchParams.get('next'))

  if (code.success) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code.data)
    if (!error && data.session) {
      return NextResponse.redirect(`${origin}${next}`)
    }
  }

  const signInUrl = new URL('/auth/signin', origin)
  signInUrl.searchParams.set('next', next)
  signInUrl.searchParams.set('error', 'callback_failed')
  return NextResponse.redirect(signInUrl)
}
