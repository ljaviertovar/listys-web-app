import { advertiseLegacyRoute } from '@/lib/api/legacy-route'
import { z } from 'zod'

import { withApiHandler, success } from '@/lib/api/http'
import { parseJsonBody, parseRouteParams } from '@/lib/api/zod'
import { ticketIdParamsSchema } from '@/lib/validations/api/common'
import { assignTicketToGroup } from '@/lib/server/services/tickets.service'

const assignGroupSchema = z.object({
  groupId: z.string().uuid(),
})

export async function POST(request: Request, { params }: { params: Promise<unknown> }) {
  let successor = '/api/v1/tickets/{ticketId}'
  const response = await withApiHandler(async () => {
    const { ticketId } = await parseRouteParams(params, ticketIdParamsSchema)
    successor = '/api/v1/tickets/' + ticketId
    const body = await parseJsonBody(request, assignGroupSchema)
    const data = await assignTicketToGroup(ticketId, body.groupId)
    return success(data)
  })

  return advertiseLegacyRoute(response, 'POST /api/v1/tickets/{ticketId}/assign-group', successor)
}
