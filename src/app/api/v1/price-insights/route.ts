import { success, withApiHandler } from '@/lib/api/http'
import { getPriceInsights } from '@/lib/server/services/price-insights.service'

export async function GET() {
	return withApiHandler(async () => {
		const insights = await getPriceInsights()
		return success(insights)
	})
}
