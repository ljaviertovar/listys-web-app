/**
 * Receipt-pipeline rules shared by the app and the Lambda worker (S3 → SQS → Lambda). Values only the worker needs live
 * in `workers/ocr/src/config.ts`; AWS sizing lives in `infra/lib/ocr-settings.ts`.
 *
 * It must stay free of imports: the worker and the CDK stack load it through relative paths.
 * The synchronous path still reads `ocr-policy.ts` and `limits.ts`; those values move here when it is retired.
 * Starting values are to be tuned with the golden-set evals and the load test, not trusted as measured.
 */

export const SECOND = 1_000
export const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const MB = 1024 * 1024

export type OcrPageRole = 'full' | 'start' | 'middle' | 'end'

// One receipt per ticket; the position of a photo, not its content, decides which part of the receipt it shows.
export const OCR_PAGES = {
	max: 3,
	rolesByCount: {
		1: ['full'],
		2: ['start', 'end'],
		3: ['start', 'middle', 'end'],
	},
} as const satisfies { max: number; rolesByCount: Record<number, readonly OcrPageRole[]> }

export const OCR_IMAGE = {
	maxBytes: 10 * MB,
	allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic'],
	// Receipts stay legible at this size, and it brings a 10 MB photo down to well under 1 MB before upload.
	resizeMaxSidePx: 2_000,
	jpegQuality: 0.8,
} as const

export const OCR_UPLOAD = {
	presignTtlMs: 5 * MINUTE,
	// Receipts one person can have waiting for photos at once. Each one holds rows and upload links, so without a cap a loop
	// or an abusive client could fill the database for the 7 days before the reconciler deletes them.
	maxPendingPerUser: 3,
	// Counted from the creation of a receipt still in `pending_upload`. The card warns from `warnAfterMs` and the receipt
	// with its photos is deleted at `abandonAfterMs`, so the warning gives the person the last 48 hours.
	warnAfterMs: 5 * DAY,
	abandonAfterMs: 7 * DAY,
} as const

// How many times a person can ask for a failed receipt to be read again. The count is `tickets.ocr_attempts`, which is also part of
// the attempt key the worker uses, so every manual retry is a new attempt for quota and budget.
export const OCR_USER_RETRIES = {
	max: 3,
} as const

export const OCR_BUDGET = {
	ticketsPerUserPerDay: 20,
	globalMonthlyUsd: 10,
	alertThresholds: [0.5, 0.8, 1],
} as const

export function assertOcrPipelineConfig(): void {
	const problems: string[] = []

	if (OCR_UPLOAD.warnAfterMs >= OCR_UPLOAD.abandonAfterMs) problems.push('warnAfterMs must be earlier than abandonAfterMs')

	for (const [count, roles] of Object.entries(OCR_PAGES.rolesByCount)) {
		if (roles.length !== Number(count)) problems.push(`rolesByCount[${count}] must list ${count} roles`)
	}
	if (Object.keys(OCR_PAGES.rolesByCount).length !== OCR_PAGES.max) problems.push('rolesByCount must cover 1..max pages')

	if (problems.length) throw new Error(`Invalid OCR pipeline configuration: ${problems.join('; ')}`)
}
