import { advertiseLegacyRoute } from '@/lib/api/legacy-route'
import { withApiHandler, success } from '@/lib/api/http'
import { parseRouteParams } from '@/lib/api/zod'
import { sessionIdParamsSchema } from '@/lib/validations/api/common'
import { cancelShoppingSession } from '@/lib/server/services/shopping-sessions.service'

export async function POST(_: Request, { params }: { params: Promise<unknown> }) {
  let successor = '/api/v1/shopping-sessions/{sessionId}'
  const response = await withApiHandler(async () => {
    const { sessionId } = await parseRouteParams(params, sessionIdParamsSchema)
    successor = '/api/v1/shopping-sessions/' + sessionId
    const data = await cancelShoppingSession(sessionId)
    return success(data)
  })

  return advertiseLegacyRoute(response, 'POST /api/v1/shopping-sessions/{sessionId}/cancel', successor)
}
