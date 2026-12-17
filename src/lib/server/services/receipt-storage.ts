import { DeleteObjectsCommand, GetObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { createPresignedPost } from '@aws-sdk/s3-presigned-post'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { SendMessageCommand, SQSClient } from '@aws-sdk/client-sqs'
import { awsCredentialsProvider } from '@vercel/oidc-aws-credentials-provider'

import { ApiServiceError, ErrorCode } from '@/lib/api/http'
import { OCR_IMAGE, OCR_UPLOAD } from '@/lib/config/ocr-pipeline'

// The only place the app talks to AWS for receipts. Credentials are never stored: Vercel OIDC trades the deployment's
// identity for short-lived credentials of the app role (`infra/lib/receipt-pipeline-stack.ts`), which can only touch `tickets/*`.
const PHOTO_PREFIX = 'tickets/'
const READ_URL_SECONDS = 60 * 60
const DELETE_BATCH = 1_000

type Clients = { s3: S3Client; sqs: SQSClient; bucket: string; queueUrl: string }

let clients: Clients | undefined

function getClients(): Clients {
  if (clients) return clients

  const { AWS_REGION: region, AWS_ROLE_ARN: roleArn, OCR_RECEIPTS_BUCKET: bucket, OCR_READ_QUEUE_URL: queueUrl } = process.env
  if (!region || !roleArn || !bucket || !queueUrl) {
    // Say what is missing, never the values: this message reaches the client.
    console.error('[receipt-storage] AWS_REGION, AWS_ROLE_ARN, OCR_RECEIPTS_BUCKET or OCR_READ_QUEUE_URL is not set')
    throw new ApiServiceError(503, ErrorCode.INTERNAL_ERROR, 'Receipt uploads are not available right now. Please try again later.')
  }

  const credentials = awsCredentialsProvider({ roleArn })
  clients = { s3: new S3Client({ region, credentials }), sqs: new SQSClient({ region, credentials }), bucket, queueUrl }
  return clients
}

/** S3 wants the checksum as base64 of the raw bytes; the database and the client keep it as hex. */
export function sha256HexToBase64(hex: string): string {
  return Buffer.from(hex, 'hex').toString('base64')
}

function assertPhotoKey(key: string) {
  // Keys come from our own rows, but a wrong prefix would let a bad row aim the app role at another object.
  if (!key.startsWith(PHOTO_PREFIX)) throw new Error('Receipt photo key outside its prefix')
}

export interface PagePost {
  url: string
  fields: Record<string, string>
}

/**
 * One presigned POST for one photo. S3 itself enforces everything that matters, so a modified client cannot bypass it:
 * the exact key, a 1 byte to 10 MB size range, JPEG as content type, and the SHA-256 the person declared.
 */
export async function createPagePost(key: string, sha256Hex: string): Promise<PagePost> {
  assertPhotoKey(key)
  const { s3, bucket } = getClients()
  const checksum = sha256HexToBase64(sha256Hex)
  const fields = { 'Content-Type': 'image/jpeg', 'x-amz-checksum-sha256': checksum }

  const { url, fields: signed } = await createPresignedPost(s3, {
    Bucket: bucket,
    Key: key,
    Fields: fields,
    Conditions: [['content-length-range', 1, OCR_IMAGE.maxBytes], { 'Content-Type': 'image/jpeg' }, { 'x-amz-checksum-sha256': checksum }],
    Expires: OCR_UPLOAD.presignTtlMs / 1_000,
  })
  return { url, fields: signed }
}

export type PageHead = { exists: false } | { exists: true; sizeBytes: number; checksumSha256: string | null }

export async function headPage(key: string): Promise<PageHead> {
  assertPhotoKey(key)
  const { s3, bucket } = getClients()
  try {
    const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key, ChecksumMode: 'ENABLED' }))
    return { exists: true, sizeBytes: head.ContentLength ?? 0, checksumSha256: head.ChecksumSHA256 ?? null }
  } catch (error) {
    if ((error as { name?: string }).name === 'NotFound' || (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) {
      return { exists: false }
    }
    throw error
  }
}

/** Sends the single message the worker reads: only the receipt id, never a link or a photo. */
export async function enqueueRead(ticketId: string): Promise<void> {
  const { sqs, queueUrl } = getClients()
  await sqs.send(new SendMessageCommand({ QueueUrl: queueUrl, MessageBody: JSON.stringify({ ticketId }) }))
}

export async function signPhotoUrl(key: string): Promise<string> {
  assertPhotoKey(key)
  const { s3, bucket } = getClients()
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: READ_URL_SECONDS })
}

/** Deletes photos; a key that is already gone is not an error. Throws if S3 refuses any of them. */
export async function deletePhotos(keys: string[]): Promise<void> {
  keys.forEach(assertPhotoKey)
  const { s3, bucket } = getClients()
  for (let start = 0; start < keys.length; start += DELETE_BATCH) {
    const batch = keys.slice(start, start + DELETE_BATCH)
    const result = await s3.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: batch.map(Key => ({ Key })), Quiet: true } }))
    if (result.Errors?.length) throw new Error(`S3 could not delete ${result.Errors.length} receipt photo(s)`)
  }
}
