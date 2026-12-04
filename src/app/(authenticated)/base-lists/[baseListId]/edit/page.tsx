import { notFound, redirect } from 'next/navigation'
import { StarIcon, UserGroupIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { createClient } from '@/lib/supabase/server'

import { PageContainer, PageHeader } from '@/components/app'
import {
	BaseListRealtimeListener,
	BaseListShopping,
	buildStoreFilterOptions,
	resolveStoreFilter,
} from '@/components/features/base-lists'
import { AddItemSheet } from '@/components/features/list-items'
import { ShareListDialog } from '@/components/features/sharing'
import { Badge } from '@/components/ui/badge'

import { getBaseList } from '@/lib/server/services/base-lists.service'
import { baseListIdParamsSchema } from '@/lib/validations/api/common'

import type { BaseListWithItems } from '@/types'

export default async function EditBaseListPage({
	params,
	searchParams,
}: {
	params: Promise<{ baseListId: string }>
	searchParams: Promise<{ store?: string | string[] }>
}) {
	const { baseListId } = await params
	const { store: requestedStore } = await searchParams
	const supabase = await createClient()
	const {
		data: { user },
	} = await supabase.auth.getUser()

	if (!user) {
		redirect('/auth/signin')
	}

	const parsedList = baseListIdParamsSchema.safeParse({ baseListId })
	if (!parsedList.success) notFound()
	const baseList = await getBaseList(parsedList.data.baseListId).catch(() => notFound())

	const isOwner = (baseList as { is_owner?: boolean }).is_owner !== false
	const baseListWithItems = baseList as BaseListWithItems & { is_default?: boolean; collaborators?: Array<{ id: string }> }
	const items = baseListWithItems.items ?? []
	const storeOptions = buildStoreFilterOptions(items)
	const storeFilter = resolveStoreFilter(items, [requestedStore].flat()[0])

	// RLS includes collaborator sessions; the per-list constraint guarantees at most one active result.
	const activeSessionResult = await supabase
		.from('shopping_sessions')
		.select('id, name')
		.eq('base_list_id', baseListId)
		.eq('status', 'active')
		.maybeSingle()

	// This list is being shopped: it is locked until the session ends.
	const isLocked = !!activeSessionResult.data
	const activeSession = activeSessionResult.data
	const { data: lastTrip } = await supabase
		.from('shopping_sessions')
		.select('completed_at')
		.eq('base_list_id', baseListId)
		.eq('status', 'completed')
		.not('completed_at', 'is', null)
		.order('completed_at', { ascending: false })
		.limit(1)
		.maybeSingle()
	const lastTripLabel = lastTrip?.completed_at
		? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(lastTrip.completed_at))
		: 'No trips yet'
	const collaboratorCount = baseListWithItems.collaborators?.length ?? 0

	return (
		<>
			<PageHeader
				layout='detail'
				entity='list'
				back={{ href: '/shopping-lists', label: 'Back to Lists' }}
				title={baseListWithItems.name}
				desc={baseListWithItems.notes ? <p className='line-clamp-2'>{baseListWithItems.notes}</p> : undefined}
				chips={[
					baseListWithItems.is_default ? <Badge key='default' variant='outline'><HugeiconsIcon icon={StarIcon} strokeWidth={1.8} aria-hidden='true' />Default</Badge> : null,
					collaboratorCount > 0 ? <Badge key='shared' variant='outline'><HugeiconsIcon icon={UserGroupIcon} strokeWidth={1.8} aria-hidden='true' />Shared · {collaboratorCount}</Badge> : null,
				]}
				facts={[
					lastTrip?.completed_at ? { value: `Last trip ${lastTripLabel}` } : null,
				]}
			/>

			<PageContainer>
				<BaseListShopping
					baseListId={baseListId}
					baseListName={baseListWithItems.name}
					items={items}
					storeOptions={storeOptions}
					storeFilter={storeFilter}
					isOwner={isOwner}
					activeSessionId={activeSession?.id}
				>
					<div className='grid grid-cols-2 gap-3' data-testid='base-list-actions'>
						{isOwner && (
							<ShareListDialog
								baseListId={baseListId}
								listName={baseListWithItems.name}
								isOwner={isOwner}
								size='default'
								className={isOwner ? 'w-full' : 'col-span-2 w-full'}
							/>
						)}
						<AddItemSheet
							target={{ context: 'base-list', baseListId }}
							isLocked={isLocked}
							size='default'
							className={isOwner ? 'w-full' : 'col-span-2 w-full'}
						/>
					</div>
				</BaseListShopping>
			</PageContainer>

			<BaseListRealtimeListener baseListId={baseListId} />
		</>
	)
}
