import { withApiHandler, success } from '@/lib/api/http'
import { parseRouteParams } from '@/lib/api/zod'
import { ticketIdParamsSchema } from '@/lib/validations/api/common'
import { refreshReceiptUpload } from '@/lib/server/services/receipt-upload.service'

// New presigned POSTs for the photos of a receipt that are not in S3 yet.
export async function POST(_: Request, { params }: { params: Promise<unknown> }) {
  return withApiHandler(async () => {
    const { ticketId } = await parseRouteParams(params, ticketIdParamsSchema)
    return success(await refreshReceiptUpload(ticketId))
  })
}
