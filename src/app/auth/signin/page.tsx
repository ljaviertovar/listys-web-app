import { AuthScreen } from '@/components/features/auth'
import { safeNextPath } from '@/utils'

type SearchParams = { next?: string | string[]; error?: string | string[] }

export default async function SignInPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
	const { next, error } = await searchParams
	return (
		<AuthScreen
			mode='signin'
			next={safeNextPath(Array.isArray(next) ? next[0] : next)}
			callbackFailed={error === 'callback_failed'}
		/>
	)
}
