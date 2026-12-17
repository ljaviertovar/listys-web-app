// One tiny PostgREST client shared by the worker, the dead-letter consumer and the reconciler. Only the name of the call
// and the HTTP status reach an error: the body can echo the arguments, which include receipt data.

export interface SupabaseConnection {
	url: string
	serviceKey: string
	fetchImpl?: typeof fetch
}

export type SupabaseRequest = <T>(path: string, init: RequestInit & { prefer?: string }, what: string) => Promise<T>

export function createSupabaseRequest(connection: SupabaseConnection): SupabaseRequest {
	const doFetch = connection.fetchImpl ?? fetch
	const base = connection.url.replace(/\/+$/, '')

	return async <T>(path: string, { prefer, ...init }: RequestInit & { prefer?: string }, what: string): Promise<T> => {
		const headers: Record<string, string> = {
			apikey: connection.serviceKey,
			authorization: `Bearer ${connection.serviceKey}`,
			'content-type': 'application/json',
			...(prefer ? { prefer } : {}),
		}
		const response = await doFetch(`${base}${path}`, { ...init, headers })
		if (!response.ok) throw new Error(`Supabase ${what} failed with HTTP ${response.status}`)
		const text = await response.text()
		return (text ? JSON.parse(text) : null) as T
	}
}
