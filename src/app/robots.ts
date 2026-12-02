import type { MetadataRoute } from 'next'

/** Crawl rules: the public pages are open; the API and invite links (their URLs carry a token) stay out. */
export default function robots(): MetadataRoute.Robots {
	return {
		rules: {
			userAgent: '*',
			allow: '/',
			disallow: ['/api/', '/invite/'],
		},
	}
}
