'use client'

import { useActionState } from 'react'
import { useRouter } from 'next/navigation'
import type { ApiResult } from '@/lib/api/http'
import { HugeiconsIcon } from '@hugeicons/react'
import { AlertCircleIcon, Loading03Icon } from '@hugeicons/core-free-icons'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

/** The one decision of the invite screen: nobody joins a list until they press the button. */
export function JoinListForm({ token }: { token: string }) {
	const router = useRouter()
	const [state, action, pending] = useActionState(async (): Promise<{ error: string | null }> => {
		const failure = 'We could not add you to the list. Try again.'
		try {
			const response = await fetch('/api/v1/invites/' + encodeURIComponent(token) + '/accept', { method: 'POST' })
			const result = await response.json() as ApiResult<{ active_session_id?: string; base_list_id: string }>
			if ('error' in result) return { error: response.status < 500 ? result.error.message : failure }
			if (!response.ok) return { error: failure }
			const { active_session_id, base_list_id } = result.data
			router.push(active_session_id ? '/shopping/' + active_session_id : '/base-lists/' + base_list_id + '/edit')
			return { error: null }
		} catch {
			return { error: failure }
		}
	}, { error: null })

	return (
		<form
			data-testid='join-list-form'
			action={action}
			className='flex flex-col gap-3'
		>
			{state.error ? (
				<Alert
					variant='destructive'
					data-testid='join-list-error'
				>
					<HugeiconsIcon
						icon={AlertCircleIcon}
						strokeWidth={1.8}
						aria-hidden='true'
						className='size-4.5'
					/>
					<AlertDescription>{state.error}</AlertDescription>
				</Alert>
			) : null}
			<Button
				type='submit'
				variant='cta'
				size='xl'
				disabled={pending}
				aria-busy={pending}
				className='w-full'
			>
				{pending ? (
					<>
						<HugeiconsIcon
							icon={Loading03Icon}
							strokeWidth={2}
							className='animate-spin motion-reduce:animate-none'
						/>
						Joining…
					</>
				) : (
					'Join shared list'
				)}
			</Button>
		</form>
	)
}
