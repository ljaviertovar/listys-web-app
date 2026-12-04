import { advertiseLegacyRoute } from '@/lib/api/legacy-route'
import { NextResponse } from 'next/server'
import { fromUnknownError } from '@/lib/api/http'
import { parseRouteParams } from '@/lib/api/zod'
import { ticketIdParamsSchema } from '@/lib/validations/api/common'
import { getTicketStatus } from '@/lib/server/services/tickets.service'

export async function GET(_: Request, { params }: { params: Promise<unknown> }) {
  let successor = '/api/v1/tickets/{ticketId}/status'
  const advertise = (response: Response) => advertiseLegacyRoute(response, 'GET /api/tickets/{ticketId}/status', successor)
  const requestId = crypto.randomUUID()
  try {
    const { ticketId } = await parseRouteParams(params, ticketIdParamsSchema)
    successor = '/api/v1/tickets/' + ticketId + '/status'
    const data = await getTicketStatus(ticketId)
    return advertise(NextResponse.json(data))
  } catch (error) {
    const response = fromUnknownError(error, requestId)
    const payload = (await response.json()) as { error?: { message?: string } }
    return advertise(NextResponse.json({ error: payload.error?.message ?? 'Internal error' }, { status: response.status }))
  }
}
