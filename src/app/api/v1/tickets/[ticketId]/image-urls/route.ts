import { success, withProductApiHandler } from '@/lib/api/http'
import { parseRouteParams } from '@/lib/api/zod'
import { ticketIdParamsSchema } from '@/lib/validations/api/common'
import { getTicketImageUrls } from '@/lib/server/services/tickets.service'

export const maxDuration = 30

export async function GET(_: Request, { params }: { params: Promise<unknown> }) {
  return withProductApiHandler(async () => {
    const { ticketId } = await parseRouteParams(params, ticketIdParamsSchema)
    const response = success(await getTicketImageUrls(ticketId))
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  })
}
