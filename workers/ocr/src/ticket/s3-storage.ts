import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3'

import { OCR_IMAGE } from '../../../../src/lib/config/ocr-pipeline.ts'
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
