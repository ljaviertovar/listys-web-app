import { advertiseLegacyRoute } from '@/lib/api/legacy-route'
import { withApiHandler, success } from '@/lib/api/http'
import { getActiveShoppingSession } from '@/lib/server/services/shopping-sessions.service'

export async function GET() {
  const response = await withApiHandler(async () => {
    const data = await getActiveShoppingSession()
    return success(data)
  })

  return advertiseLegacyRoute(response, 'GET /api/v1/shopping-sessions/active', '/api/v1/shopping-sessions?status=active')
}
