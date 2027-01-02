import { preparePhoto, type PreparedPhoto } from './prepare-photo'

type WorkerReply = { id: number; result?: PreparedPhoto; error?: string }

/** Prepares the photos in a Web Worker so the page keeps responding; without one it does the same work on the page. */
export async function preparePhotos(files: readonly Blob[]): Promise<PreparedPhoto[]> {
	if (typeof Worker === 'undefined') return Promise.all(files.map(preparePhoto))

	let worker: Worker
	try {
		worker = new Worker(new URL('./photo.worker.ts', import.meta.url), { type: 'module' })
	} catch {
		return Promise.all(files.map(preparePhoto))
	}

	try {
		return await Promise.all(
			files.map(
				(file, id) =>
					new Promise<PreparedPhoto>((resolve, reject) => {
						const onMessage = (event: MessageEvent<WorkerReply>) => {
							if (event.data.id !== id) return
							worker.removeEventListener('message', onMessage)
							if (event.data.result) resolve(event.data.result)
							else reject(new Error(event.data.error ?? 'Could not prepare the photo'))
						}
						worker.addEventListener('message', onMessage)
						worker.addEventListener('error', () => reject(new Error('Could not prepare the photo')), { once: true })
						worker.postMessage({ id, file })
					}),
			),
		)
	} finally {
		worker.terminate()
	}
}
