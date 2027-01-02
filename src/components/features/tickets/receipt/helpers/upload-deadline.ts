import { OCR_UPLOAD } from '@/lib/config/ocr-pipeline'

const HOUR_MS = 60 * 60 * 1000

/**
 * Hours a receipt that never got all its photos has left before it is deleted, or null while it is too early to warn.
 * The warning starts at `warnAfterMs` and the deletion happens at `abandonAfterMs`, both counted from the receipt's creation.
 */
export function getUploadHoursLeft(createdAt: string | null, now: number = Date.now()): number | null {
	if (!createdAt) return null
	const age = now - new Date(createdAt).getTime()
	if (!Number.isFinite(age) || age < OCR_UPLOAD.warnAfterMs) return null
	return Math.max(1, Math.ceil((new Date(createdAt).getTime() + OCR_UPLOAD.abandonAfterMs - now) / HOUR_MS))
}
