const LEGACY_SUNSET = 'Sat, 05 Dec 2026 05:59:59 GMT'

/** Advertise a successor and record the alias template without logging request identifiers. */
export function advertiseLegacyRoute(response: Response, route: string, successor: string) {
  response.headers.set('Deprecation', 'true')
  response.headers.set('Link', '<' + successor + '>; rel="successor-version"')
  const sunset = process.env.API_LEGACY_SUNSET
  const date = sunset ? new Date(sunset) : null
  response.headers.set('Sunset', date && Number.isFinite(date.getTime()) ? date.toUTCString() : LEGACY_SUNSET)

  console.info(JSON.stringify({ event: 'api.legacy_request', route, status: response.status }))
  return response
}
