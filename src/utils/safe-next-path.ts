const DEFAULT_NEXT_PATH = '/dashboard'
const PARSE_BASE = 'http://listys.invalid'

/**
 * Where to send someone after signing in. `next` comes from the URL, so only a path on this site is kept: anything else
 * (another host, `//host`, `/\host`, a sign-in screen that would loop) falls back to the dashboard.
 */
export function safeNextPath(next: string | null | undefined, fallback = DEFAULT_NEXT_PATH): string {
	if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback

	try {
		const url = new URL(next, PARSE_BASE)
		if (url.origin !== PARSE_BASE || url.pathname.startsWith('/auth')) return fallback
		return `${url.pathname}${url.search}${url.hash}`
	} catch {
		return fallback
	}
}
