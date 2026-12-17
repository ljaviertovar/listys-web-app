export const maxDuration = 120

import { withProductApiHandler, success, ApiServiceError, ErrorCode } from '@/lib/api/http'
import { parseSearchParams } from '@/lib/api/zod'
import { ticketsQuerySchema } from '@/lib/validations/api/common'
import { getTickets, uploadTicket } from '@/lib/server/services/tickets.service'
import { createReceiptUpload } from '@/lib/server/services/receipt-upload.service'

export async function GET(request: Request) {
  return withProductApiHandler(async () => {
    const { source } = parseSearchParams(request, ticketsQuerySchema)
    const data = await getTickets(source)
    return success(data)
  })
}

export async function POST(request: Request) {
  return withProductApiHandler(async () => {
    const contentType = request.headers.get('content-type') ?? ''
    // JSON is the S3 pipeline: the photos go straight to S3 with the presigned POSTs this answers with.
    if (/^application\/json(?:;|$)/i.test(contentType)) {
      const body: unknown = await request.json().catch(() => {
        throw new ApiServiceError(400, ErrorCode.BAD_REQUEST, 'Invalid JSON body.')
      })
      return success(await createReceiptUpload(body), 201)
    }
    if (!/^multipart\/form-data(?:;|$)/i.test(contentType)) {
      throw new ApiServiceError(415, ErrorCode.BAD_REQUEST, 'Send the photos as multipart form data.')
    }
    const formData = await request.formData().catch(() => {
      throw new ApiServiceError(400, ErrorCode.BAD_REQUEST, 'Invalid multipart form data.')
    })
    const fields = new Set(['store_name', 'group_id', 'shopping_session_id'])
    for (const field of new Set(formData.keys())) {
      if (field !== 'files' && (!fields.has(field) || formData.getAll(field).length > 1)) {
        throw new ApiServiceError(422, ErrorCode.VALIDATION_ERROR, 'Unexpected or repeated upload field.')
      }
    }
    const data = await uploadTicket(formData)
    return success(data, 202)
  })
}
