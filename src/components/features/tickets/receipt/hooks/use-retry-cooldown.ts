'use client'

import { useEffect, useState } from 'react'

/**
 * Seconds left until a retry may be sent, counted down once a second. `null` until the first tick on the client: the server
 * and the browser read different clocks, so the count is never part of the server render.
 */
export function useRetryCooldown(availableAt: number | null): number | null {
	const [now, setNow] = useState<number | null>(null)

	useEffect(() => {
		if (availableAt === null) return
		const tick = () => {
			const current = Date.now()
			setNow(current)
			if (current >= availableAt) window.clearInterval(timer)
		}
		const first = window.setTimeout(tick, 0)
		const timer = window.setInterval(tick, 1000)
		return () => {
			window.clearTimeout(first)
			window.clearInterval(timer)
		}
	}, [availableAt])

	if (availableAt === null) return 0
	if (now === null) return null
	return Math.max(0, Math.ceil((availableAt - now) / 1000))
}
