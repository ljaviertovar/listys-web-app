import { createAuthenticatedClient } from '@/lib/api/auth'

export async function getNavigationSummary() {
  const { supabase, user } = await createAuthenticatedClient()
  const [lists, receipts] = await Promise.all([
    supabase.from('base_lists').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
    supabase.from('tickets').select('id', { count: 'exact', head: true })
      .eq('user_id', user.id).eq('ocr_status', 'completed').is('base_list_id', null),
  ])
  return { listsCount: lists.count, receiptsWaiting: receipts.count }
}
