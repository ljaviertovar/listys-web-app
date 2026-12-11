import { describe, it, expect } from 'vitest'
import { safeNextPath } from '../safe-next-path'

describe('safeNextPath', () => {
	it('keeps a path on this site, with its query', () => {
		expect(safeNextPath('/invite/abc')).toBe('/invite/abc')
		expect(safeNextPath('/trips?list=1')).toBe('/trips?list=1')
	})

	it('falls back to the dashboard when there is no next', () => {
		expect(safeNextPath(null)).toBe('/dashboard')
		expect(safeNextPath('')).toBe('/dashboard')
	})

	it.each(['https://evil.example', '//evil.example', '/\\evil.example', 'dashboard', 'javascript:alert(1)'])(
		'rejects %s',
		next => {
			expect(safeNextPath(next)).toBe('/dashboard')
		},
	)

	it('never sends back to a sign-in screen', () => {
		expect(safeNextPath('/auth/signin')).toBe('/dashboard')
	})
})
