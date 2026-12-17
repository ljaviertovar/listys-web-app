import { DeleteObjectsCommand, GetObjectCommand, S3Client } from '@aws-sdk/client-s3'

import { OCR_IMAGE } from '../../../../src/lib/config/ocr-pipeline.ts'
import type { PhotoDeleter } from './maintenance.ts'
import type { PhotoStorage } from './ports.ts'

export function createS3Storage(bucket: string, client = new S3Client({})): PhotoStorage {
	return {
		async read(storageKey) {
			const object = await client.send(new GetObjectCommand({ Bucket: bucket, Key: storageKey }))
			// An object larger than the limit is rejected before it is downloaded, so a huge file cannot fill the Lambda's memory.
			if ((object.ContentLength ?? 0) > OCR_IMAGE.maxBytes) throw new Error('Stored photo is larger than the allowed size')
			if (!object.Body) throw new Error('Stored photo is empty')
			return object.Body.transformToByteArray()
		},
	}
}

const PHOTO_PREFIX = 'tickets/'
const DELETE_BATCH = 1_000

export function createS3Deleter(bucket: string, client = new S3Client({})): PhotoDeleter {
	return {
		async deleteAll(storageKeys) {
			// The keys come from the database; only the photo prefix is ever deleted, whatever a row says.
			if (storageKeys.some(key => !key.startsWith(PHOTO_PREFIX))) throw new Error('Refusing to delete a key outside the photo prefix')

			for (let start = 0; start < storageKeys.length; start += DELETE_BATCH) {
				const batch = storageKeys.slice(start, start + DELETE_BATCH)
				const result = await client.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: batch.map(Key => ({ Key })), Quiet: true } }))
				if (result.Errors?.length) throw new Error(`S3 could not delete ${result.Errors.length} photo(s)`)
			}
		},
	}
}
