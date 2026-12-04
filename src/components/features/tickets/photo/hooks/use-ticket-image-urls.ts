'use client'

import { useEffect, useState } from 'react'

interface TicketImageUrls {
	urls: string[]
	loading: boolean
	error: string | null
}

interface Loaded {
	/** The paths these URLs were signed for, so a result that no longer matches the request is not shown. */
	key: string
	urls: string[]
	error: string | null
}

const NO_URLS: string[] = []

/**
 * Loads signed URLs for a receipt's photos. The row, the full-screen viewer and the compare view all show the same
 * photos, so they share one set of signed URLs instead of each asking storage again.
 */
export function useTicketImageUrls(ticketId: string, imagePaths: string[]): TicketImageUrls {
	// The server hands over a fresh array every render; the paths themselves are what identify the request.
	const pathsKey = imagePaths.length ? JSON.stringify([ticketId, imagePaths]) : ''
	const [loaded, setLoaded] = useState<Loaded | null>(null)

	useEffect(() => {
		if (!pathsKey) return

		let mounted = true

		const loadAll = async () => {
			try {
				const response = await fetch('/api/v1/tickets/' + encodeURIComponent(ticketId) + '/image-urls')
				if (!response.ok) throw new Error('Failed to load images')
				const { data } = await response.json() as { data: { urls: string[] } }
				if (mounted) setLoaded({ key: pathsKey, urls: data.urls, error: null })
			} catch (err) {
				console.error('Error loading images:', err)
				if (mounted) setLoaded({ key: pathsKey, urls: [], error: 'Failed to load images' })
			}
		}

		loadAll()

		return () => {
			mounted = false
		}
	}, [pathsKey, ticketId])

	if (!pathsKey) return { urls: NO_URLS, loading: false, error: null }
	if (loaded?.key !== pathsKey) return { urls: NO_URLS, loading: true, error: null }
	return { urls: loaded.urls, loading: false, error: loaded.error }
}
