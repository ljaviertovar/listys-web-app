'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import { admitFiles } from '../helpers/admit-files'
import { classifyPhoto, isDecodablePhoto, type PhotoRefusal } from '../helpers/classify-photo'
import { moveItem, photoFingerprint } from '../helpers/photo-roles'

export interface PhotoPreview {
	id: string
	file: File
	url: string
	/** SHA-256 of the bytes, to tell that the same photo is not added twice. */
	fingerprint: string
}

export interface PhotoRejection {
	id: string
	name: string
	/** Bytes, so the list can say how big the refused file was. */
	size: number
	reason: PhotoRefusal
}

/**
 * The photos chosen for a receipt: the accepted ones with a preview each, and the ones that were left out with the reason, so
 * the form can say which file failed instead of a toast that disappears.
 */
export function usePhotoPicker(max: number) {
	const [previews, setPreviews] = useState<PhotoPreview[]>([])
	const [rejections, setRejections] = useState<PhotoRejection[]>([])
	// Object URLs are released when a photo is removed and when the form goes away.
	const liveUrls = useRef(new Set<string>())

	useEffect(() => {
		const urls = liveUrls.current
		return () => {
			urls.forEach(url => URL.revokeObjectURL(url))
			urls.clear()
		}
	}, [])

	const addFiles = useCallback(
		async (incoming: FileList | File[]) => {
			const { slots, admitted, dropped } = admitFiles(Array.from(incoming), previews.length, max)

			if (slots <= 0) {
				toast.error(`Maximum ${max} images allowed`)
				return
			}
			if (dropped > 0) {
				toast.warning(`Only ${slots} more image(s) can be added`)
			}

			const accepted: PhotoPreview[] = []
			const refused: PhotoRejection[] = []
			const known = new Set(previews.map(photo => photo.fingerprint))
			for (const file of admitted) {
				let verdict: PhotoRefusal | 'ok' = classifyPhoto(file)
				if (verdict === 'ok' && !(await isDecodablePhoto(file))) verdict = 'format'
				const fingerprint = verdict === 'ok' ? await photoFingerprint(file) : ''
				if (verdict === 'ok' && known.has(fingerprint)) verdict = 'duplicate'
				if (verdict === 'ok') {
					known.add(fingerprint)
					const url = URL.createObjectURL(file)
					liveUrls.current.add(url)
					accepted.push({ id: crypto.randomUUID(), file, url, fingerprint })
				} else {
					refused.push({ id: crypto.randomUUID(), name: file.name, size: file.size, reason: verdict })
				}
			}

			if (accepted.length > 0) setPreviews(prev => [...prev, ...accepted])
			// A new attempt replaces the earlier complaints instead of piling them up.
			setRejections(refused)
		},
		[max, previews],
	)

	const removePhoto = useCallback((id: string) => {
		setPreviews(prev => {
			const removed = prev.find(photo => photo.id === id)
			if (removed) {
				URL.revokeObjectURL(removed.url)
				liveUrls.current.delete(removed.url)
			}
			return prev.filter(photo => photo.id !== id)
		})
	}, [])

	/** Moves a photo one place earlier (-1) or later (1); its label follows its new position. */
	const movePhoto = useCallback((id: string, step: -1 | 1) => {
		setPreviews(prev => {
			const index = prev.findIndex(photo => photo.id === id)
			return index < 0 ? prev : moveItem(prev, index, index + step)
		})
	}, [])

	const dismissRejection = useCallback((id: string) => {
		setRejections(prev => prev.filter(rejection => rejection.id !== id))
	}, [])

	return { previews, rejections, addFiles, removePhoto, movePhoto, dismissRejection }
}
