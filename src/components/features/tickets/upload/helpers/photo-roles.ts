import { OCR_PAGES } from '@/lib/config/ocr-pipeline'

const LABELS = { full: 'Full', start: 'Start', middle: 'Middle', end: 'End' } as const

/** The part of the receipt each photo covers, by position: Full alone; Start and End with two; Start, Middle and End with three. */
export function photoRoleLabels(count: number): string[] {
	const roles = OCR_PAGES.rolesByCount[count as keyof typeof OCR_PAGES.rolesByCount]
	return roles ? roles.map(role => LABELS[role]) : []
}

/** A copy of the list with the item at `from` moved to `to`; the same list when either place is outside it. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
	if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list]
	const next = [...list]
	const [item] = next.splice(from, 1)
	next.splice(to, 0, item)
	return next
}

/** SHA-256 of a photo's bytes in hex: two files with the same bytes are the same photo, whatever their names. */
export async function photoFingerprint(file: Blob): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
	return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}
