// Checks a stored photo before any model sees it: the client chose the name and the type, so only the bytes are trusted.

import { createHash } from 'node:crypto'

import { OCR_IMAGE } from '../../../../src/lib/config/ocr-pipeline.ts'

export type PhotoProblem = 'too_large' | 'unsupported_type' | 'checksum_mismatch'

const ASCII = (bytes: Uint8Array, start: number, end: number) => String.fromCharCode(...bytes.slice(start, end))
const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'mif1', 'msf1', 'heif'])

/** The media type the bytes really are, or null when they are not one of the accepted image formats. */
export function sniffImageType(bytes: Uint8Array): (typeof OCR_IMAGE.allowedMimeTypes)[number] | null {
	if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
	if (bytes.length >= 8 && ASCII(bytes, 1, 4) === 'PNG' && bytes[0] === 0x89) return 'image/png'
	if (bytes.length >= 12 && ASCII(bytes, 0, 4) === 'RIFF' && ASCII(bytes, 8, 12) === 'WEBP') return 'image/webp'
	if (bytes.length >= 12 && ASCII(bytes, 4, 8) === 'ftyp' && HEIC_BRANDS.has(ASCII(bytes, 8, 12))) return 'image/heic'
	return null
}

export function checkPhoto(bytes: Uint8Array, expectedSha256: string): { ok: true; mediaType: string } | { ok: false; problem: PhotoProblem } {
	if (bytes.length > OCR_IMAGE.maxBytes) return { ok: false, problem: 'too_large' }

	const mediaType = sniffImageType(bytes)
	if (!mediaType) return { ok: false, problem: 'unsupported_type' }

	// The hash is also what finds duplicate photos, so a photo that does not match the one registered is not read.
	if (createHash('sha256').update(bytes).digest('hex') !== expectedSha256) return { ok: false, problem: 'checksum_mismatch' }
	return { ok: true, mediaType }
}
