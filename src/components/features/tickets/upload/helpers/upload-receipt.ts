import { createReceiptUpload, completeReceiptUpload, refreshReceiptUpload, type ReceiptUploadLink } from '@/lib/api/endpoints/tickets'

import { preparePhotos } from './prepare-photos'
import type { PreparedPhoto } from './prepare-photo'

// A link lives 5 minutes. When one runs out (a slow connection, a phone put away) the server hands out new ones for the
// photos that are still missing, and this many rounds are tried before giving up; the receipt stays waiting for its photos.
const MAX_ROUNDS = 3

/** An error whose message is safe to show to the person. */
export class ReceiptUploadError extends Error {}

async function sendToS3(link: ReceiptUploadLink, photo: PreparedPhoto): Promise<void> {
	const body = new FormData()
	// S3 reads the fields in order and needs the file last.
	for (const [name, value] of Object.entries(link.fields)) body.append(name, value)
	body.append('file', photo.blob, 'photo.jpg')
	const response = await fetch(link.url, { method: 'POST', body })
	if (!response.ok) throw new Error(`S3 answered ${response.status}`)
}

/**
 * Sends a receipt the way the pipeline expects: the photos are resized and cleaned in a worker, go straight to S3 with the
 * links the app prepared, and the app is told when they are all there. No photo passes through the app's server.
 * Returns the id of the receipt, which the worker is already reading.
 */
export async function uploadReceipt(files: readonly File[], shoppingSessionId?: string): Promise<string> {
	const photos = await preparePhotos(files).catch(() => {
		throw new ReceiptUploadError('We couldn’t prepare one of your photos. Try a different photo.')
	})

	const created = await createReceiptUpload({
		page_count: photos.length,
		sha256: photos.map(photo => photo.sha256),
		...(shoppingSessionId ? { shopping_session_id: shoppingSessionId } : {}),
	})
	if (!created.data) {
		// The server's own words are for the person: a fourth waiting receipt, for instance, says what to do about it.
		const known = created.status === 409 || created.status === 422
		throw new ReceiptUploadError(known && created.error ? created.error : 'We couldn’t upload your receipt. Check your connection and try again.')
	}
	const ticketId = created.data.ticket_id

	let links = created.data.uploads
	for (let round = 0; round < MAX_ROUNDS; round++) {
		// A photo that fails here is not an error yet: the server checks S3 itself and says which ones are missing.
		await Promise.allSettled(links.map(link => sendToS3(link, photos[link.page_index])))

		const done = await completeReceiptUpload(ticketId)
		if (!done.error) return ticketId
		if (done.status !== 409) break

		const renewed = await refreshReceiptUpload(ticketId)
		if (!renewed.data) break
		links = renewed.data.uploads
	}
	throw new ReceiptUploadError('Some photos did not go up. Check your connection and try again.')
}

/** S3 checks the upload against the checksum in base64; the page keeps it in hex. */
function hexToBase64(hex: string): string {
	return btoa(String.fromCharCode(...(hex.match(/../g) ?? []).map(pair => parseInt(pair, 16))))
}

/**
 * Finishes a receipt whose upload stopped halfway, usually after the app was closed: the photos are not kept anywhere on the
 * device, so the person chooses them again. Each one is matched to a missing page by its checksum, because S3 only accepts
 * the exact photo that was declared. Returns how many pages are still missing afterwards (0 means the receipt is queued).
 */
export async function resumeReceiptUpload(ticketId: string, files: readonly File[]): Promise<number> {
	const photos = await preparePhotos(files).catch(() => {
		throw new ReceiptUploadError('We couldn’t prepare one of your photos. Try a different photo.')
	})
	const byChecksum = new Map(photos.map(photo => [hexToBase64(photo.sha256), photo]))

	const renewed = await refreshReceiptUpload(ticketId)
	if (!renewed.data) {
		if (renewed.status === 409) throw new ReceiptUploadError('This receipt is already being read.')
		if (renewed.status === 404) throw new ReceiptUploadError('This receipt is no longer available.')
		throw new ReceiptUploadError('We couldn’t continue the upload. Check your connection and try again.')
	}

	const missing = renewed.data.uploads
	const matches = missing.flatMap(link => {
		const photo = byChecksum.get(link.fields['x-amz-checksum-sha256'])
		return photo ? [{ link, photo }] : []
	})
	if (missing.length > 0 && matches.length === 0) {
		throw new ReceiptUploadError('Those photos aren’t the ones missing from this receipt. Choose the photos you took for it.')
	}

	await Promise.allSettled(matches.map(({ link, photo }) => sendToS3(link, photo)))

	const done = await completeReceiptUpload(ticketId)
	if (!done.error) return 0
	if (done.status !== 409) throw new ReceiptUploadError('We couldn’t finish the upload. Check your connection and try again.')
	// Asks again, to count what is still missing after this round.
	const left = await refreshReceiptUpload(ticketId)
	return left.data ? left.data.uploads.length : missing.length - matches.length
}
