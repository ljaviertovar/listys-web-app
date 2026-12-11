import { AuthScreen } from '@/components/features/auth'
import { safeNextPath } from '@/utils'

type SearchParams = { next?: string | string[] }

export default async function SignInPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
	const { next } = await searchParams
	return (
		<AuthScreen
			mode='signin'
			next={safeNextPath(Array.isArray(next) ? next[0] : next)}
		/>
	)
}
