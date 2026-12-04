// Protects: a wrong amount of money (how far this month's spend is from last month's by the same day).
import { describe, expect, it } from 'vitest'

import type { SpendingSummary } from '@/lib/api/endpoints'
import { buildMonthPace } from '../helpers/build-month-pace'

const base: SpendingSummary = { from: '2026-12-01T00:00:00Z', to: '2027-01-01T00:00:00Z', receipts_count: 0, total: 0, trips_count: 0, trips_without_total: 0 }

describe('buildMonthPace', () => {
	it('compares the month so far with last month up to the same day and projects from day 7', () => {
		const summary: SpendingSummary = {
			...base,
			daily_totals: [{ date: '2026-12-02', total: 60 }, { date: '2026-12-09', total: 40 }],
			previous_daily_totals: [{ date: '2026-11-03', total: 50 }, { date: '2026-11-10', total: 30 }, { date: '2026-11-25', total: 100 }],
		}

		const pace = buildMonthPace(summary, new Date('2026-12-10T15:00:00Z'), 'UTC')

		expect(pace).toMatchObject({ spentToDate: 100, previousToDate: 80, delta: 20, previousMonthTotal: 180, projectedTotal: 310, daysLeft: 21 })
		const early = { ...summary, daily_totals: [{ date: '2026-12-02', total: 60 }] }
		expect(buildMonthPace(early, new Date('2026-12-04T15:00:00Z'), 'UTC')).toMatchObject({ spentToDate: 60, previousToDate: 50, delta: 10, projectedTotal: null })
		expect(buildMonthPace({ ...summary, previous_daily_totals: [] }, new Date('2026-12-10T15:00:00Z'), 'UTC')).toBeNull()
	})
})
