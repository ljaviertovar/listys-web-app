import { ensureDefaultPantry } from '@/lib/server/services/default-pantry.service'
import { getBaseLists, getPriceInsights, getShoppingHistory, getTickets } from '@/lib/api/endpoints'
import { createClient } from '@/lib/supabase/server'

import { DashboardLoadError } from './dashboard-load-error'
import { DashboardView } from './dashboard-view'
import { buildDashboardModel } from './helpers/build-dashboard-model'

type DashboardInput = Parameters<typeof buildDashboardModel>[0]

/**
 * Loads everything the dashboard shows. A user with no lists first gets the default Pantry, awaited before the reads so
 * the very first visit already includes it (the layout renders in parallel with the page, so it cannot do this). The
 * provisioning never throws: if it fails the dashboard renders with the data that exists and tries again next visit.
 */
export async function DashboardContent() {
	await ensureDefaultPantry()

	const supabase = await createClient()
	const [userResult, baseListsResult, ticketsResult, historyResult, priceInsightsResult, activeSessionsResult] =
		await Promise.all([
			supabase.auth.getUser(),
			getBaseLists(),
			getTickets(),
			getShoppingHistory(),
			getPriceInsights(),
			supabase
				.from('shopping_sessions')
				.select(`
					*,
					items:shopping_session_items(*),
					base_list:base_lists(
						*,
						collaborators:list_collaborators(id, user_id, role, joined_at)
					),
					store:stores(id, name)
				`)
				.eq('status', 'active')
				.order('started_at', { ascending: false })
				.limit(100),
		])

	// A failed request must not be shown as an empty account: with no data the page would invite the user to start from scratch.
	if ([baseListsResult, ticketsResult, historyResult, activeSessionsResult].some(result => result.error)) {
		return <DashboardLoadError />
	}

	const user = userResult.data.user
	const activeSessions = (activeSessionsResult.data ?? []).map(session => {
		const baseList = session.base_list as { collaborators?: Array<{ user_id: string }> } | null
		return {
			...session,
			collaborators: (baseList?.collaborators ?? []).map(collaborator => ({
				initials: collaborator.user_id.slice(0, 2).toUpperCase(),
				display_name: null,
			})),
		}
	}) as DashboardInput['activeSessions']
	const baseLists = baseListsResult.data ?? []

	const model = buildDashboardModel({
		baseLists,
		tickets: ticketsResult.data ?? [],
		trips: historyResult.data ?? [],
		currentUserId: user?.id ?? null,
		activeSession: activeSessions?.[0] ?? null,
		activeSessions,
	})

	return (
		<DashboardView
			model={model}
			// Price insights are extras: when they fail only their cards say so, the rest of the dashboard still works.
			priceInsights={priceInsightsResult.error ? null : (priceInsightsResult.data ?? null)}
			hasLists={baseLists.length > 0}
			isGuest={!!user && !!activeSessionsResult.data?.[0] && activeSessionsResult.data[0].user_id !== user.id}
		/>
	)
}
