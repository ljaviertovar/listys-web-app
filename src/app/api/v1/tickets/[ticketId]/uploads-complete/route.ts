// Served as `/api/v1/tickets/{id}/uploads:complete` (see the rewrite in next.config.ts): Windows cannot name a folder with a colon.
import { withApiHandler, success } from '@/lib/api/http'
import { parseRouteParams } from '@/lib/api/zod'
import { ticketIdParamsSchema } from '@/lib/validations/api/common'
import { completeReceiptUpload } from '@/lib/server/services/receipt-upload.service'

export async function POST(_: Request, { params }: { params: Promise<unknown> }) {
  return withApiHandler(async () => {
    const { ticketId } = await parseRouteParams(params, ticketIdParamsSchema)
    return success(await completeReceiptUpload(ticketId), 202)
  })
}
