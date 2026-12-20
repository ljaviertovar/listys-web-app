'use client'

import { useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'

export function SessionRedirect() {
  useEffect(() => {
    const { data: { subscription } } = createClient().auth.onAuthStateChange((event) => {
      if (event !== 'SIGNED_OUT') return

      const { pathname, search, hash } = window.location
      const params = new URLSearchParams({ next: `${pathname}${search}${hash}` })
      // A document navigation discards protected pages cached by the client router.
      window.location.replace(`/auth/signin?${params}`)
    })

    return () => subscription.unsubscribe()
  }, [])

  return null
}
