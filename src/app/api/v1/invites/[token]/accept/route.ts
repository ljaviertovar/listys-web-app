import { withProductApiHandler, success } from '@/lib/api/http'
import { parseRouteParams } from '@/lib/api/zod'
import { tokenParamsSchema } from '@/lib/validations/sharing'
import { acceptInvite } from '@/lib/server/services/sharing.service'

export const maxDuration = 30

export async function POST(_: Request, { params }: { params: Promise<unknown> }) {
  return withProductApiHandler(async () => {
    const { token } = await parseRouteParams(params, tokenParamsSchema)
    const data = await acceptInvite(token)
    return success(data)
  })
}
