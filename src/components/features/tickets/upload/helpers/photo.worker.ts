import { preparePhoto } from './prepare-photo'

// One photo in, one message out; the page matches them by `id`.
self.onmessage = async (event: MessageEvent<{ id: number; file: Blob }>) => {
	const { id, file } = event.data
	try {
		self.postMessage({ id, result: await preparePhoto(file) })
	} catch (error) {
		self.postMessage({ id, error: error instanceof Error ? error.message : 'Could not prepare the photo' })
	}
}
