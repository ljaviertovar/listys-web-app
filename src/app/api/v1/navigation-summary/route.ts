import { success, withProductApiHandler } from '@/lib/api/http'
import { getNavigationSummary } from '@/lib/server/services/navigation-summary.service'

export const maxDuration = 30

export async function GET() {
  return withProductApiHandler(async () => success(await getNavigationSummary()))
}
