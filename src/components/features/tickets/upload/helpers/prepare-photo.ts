import { OCR_IMAGE } from '@/lib/config/ocr-pipeline'

export interface PreparedPhoto {
	/** The photo as the pipeline reads it: JPEG, at most 2000 px on the long side, with no metadata. */
	blob: Blob
	/** SHA-256 of `blob`, 64 lowercase hex characters; S3 checks the upload against it. */
	sha256: string
}

/** The long side of a photo after resizing; photos that are already smaller keep their size. */
export function fitWithin(width: number, height: number, maxSide: number) {
	const scale = Math.min(1, maxSide / Math.max(width, height))
	return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

async function sha256Hex(blob: Blob): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
	return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

async function encodeJpeg(bitmap: ImageBitmap, width: number, height: number): Promise<Blob> {
	const quality = OCR_IMAGE.jpegQuality
	if (typeof OffscreenCanvas !== 'undefined') {
		const canvas = new OffscreenCanvas(width, height)
		const context = canvas.getContext('2d')
		if (!context) throw new Error('Canvas is not available')
		// A PNG with transparency would turn black in a JPEG.
		context.fillStyle = '#fff'
		context.fillRect(0, 0, width, height)
		context.drawImage(bitmap, 0, 0, width, height)
		return canvas.convertToBlob({ type: 'image/jpeg', quality })
	}
	// Browsers without OffscreenCanvas in a worker (older Safari) draw on the page instead.
	const canvas = document.createElement('canvas')
	canvas.width = width
	canvas.height = height
	const context = canvas.getContext('2d')
	if (!context) throw new Error('Canvas is not available')
	context.fillStyle = '#fff'
	context.fillRect(0, 0, width, height)
	context.drawImage(bitmap, 0, 0, width, height)
	return new Promise<Blob>((resolve, reject) => {
		canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Could not encode the photo'))), 'image/jpeg', quality)
	})
}

/**
 * Turns a photo into what gets uploaded. The photo is drawn on a canvas with its EXIF orientation applied and encoded again,
 * so the result is upright and carries no EXIF, no GPS and no camera data: only pixels survive a canvas.
 * It runs in a Web Worker when the browser has one (see `prepare-photos.ts`), and on the page otherwise.
 */
export async function preparePhoto(file: Blob): Promise<PreparedPhoto> {
	const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
	try {
		const { width, height } = fitWithin(bitmap.width, bitmap.height, OCR_IMAGE.resizeMaxSidePx)
		const blob = await encodeJpeg(bitmap, width, height)
		return { blob, sha256: await sha256Hex(blob) }
	} finally {
		bitmap.close()
	}
}
