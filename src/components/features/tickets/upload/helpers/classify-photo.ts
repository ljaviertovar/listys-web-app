import { MAX_TICKET_IMAGE_MB } from '@/lib/config/limits'

export type PhotoVerdict = 'ok' | 'format' | 'size'

/** Why a photo was left out: it cannot be used, or the receipt already has it. */
export type PhotoRefusal = Exclude<PhotoVerdict, 'ok'> | 'duplicate'

type PhotoLike = Pick<File, 'name' | 'type' | 'size'>

const MAX_BYTES = MAX_TICKET_IMAGE_MB * 1024 * 1024

/** iPhones save HEIC by default and the OCR cannot read it, so the person is told to export to JPG or PNG. */
export function isHeic(file: PhotoLike): boolean {
	const type = (file.type || '').toLowerCase()
	return type.includes('heic') || type.includes('heif') || /\.(heic|heif)$/i.test(file.name)
}

export function classifyPhoto(file: PhotoLike): PhotoVerdict {
	if (isHeic(file)) return 'format'

	const type = file.type.toLowerCase()
	const supportedExtension = /\.(jpe?g|png)$/i.test(file.name)
	const supportedMime = !type || type === 'image/jpeg' || type === 'image/png'
	if (!supportedExtension || !supportedMime) return 'format'

	if (file.size > MAX_BYTES) return 'size'
	if (file.size === 0) return 'format'
	return 'ok'
}

/** Rejects renamed text and truncated images before they are sent for OCR. */
export async function isDecodablePhoto(file: File): Promise<boolean> {
	if (typeof createImageBitmap !== 'function') return false
	try {
		const bitmap = await createImageBitmap(file)
		bitmap.close()
		return true
	} catch {
		return false
	}
}

/** The size of a photo the way people read it ("2.1 MB"). */
export function formatPhotoSize(bytes: number): string {
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** The short reason shown beside a refused photo's size. */
export function rejectionReason(verdict: PhotoRefusal): string {
	if (verdict === 'duplicate') return 'Already in this receipt'
	return verdict === 'size' ? 'Too large' : 'Format not supported'
}

/** What is wrong with a photo that was left out, in words that say how to fix it. */
export function rejectionMessage(name: string, verdict: PhotoRefusal): { title: string; hint: string } {
	if (verdict === 'duplicate') {
		return { title: `${name} is already in this receipt`, hint: 'You already added this photo. Choose a different part of the receipt.' }
	}
	return verdict === 'format'
		? {
				title: `${name} can’t be used`,
				hint: isHeic({ name, type: '', size: 0 })
					? 'HEIC isn’t supported yet. Export it as JPG or PNG and add it again.'
					: 'Choose a JPG or PNG image and add it again.',
			}
		: {
				title: `${name} is too large`,
				hint: `Photos must be under ${MAX_TICKET_IMAGE_MB} MB. Retake it with the flash off, or lower the camera quality.`,
			}
}
