import type { SpendingSummary } from '@/lib/api/endpoints'

/** Before this day a month-end projection swings on a single receipt, so it is not shown. */
export const MIN_DAYS_FOR_PROJECTION = 7

export type MonthPacePoint = {
	day: number
	/** Spent this month up to the end of `day`; null after today. */
	current: number | null
	/** Spent last month up to the end of `day`; null past last month's length. */
	previous: number | null
	/** The straight line from today's total to the projected month total; null before today. */
	projection: number | null
}

export type MonthPace = {
	/** This month so far minus last month by the same day: positive means spending is ahead. */
	delta: number
	spentToDate: number
	previousToDate: number
	previousMonthTotal: number
	projectedTotal: number | null
	today: number
	daysInMonth: number
	daysLeft: number
	monthName: string
	previousMonthName: string
	points: MonthPacePoint[]
}

type DayTotal = { date: string; total: number }

const roundMoney = (value: number) => Math.round(value * 100) / 100

function localDate(now: Date, timeZone: string) {
	const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now)
	const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find(entry => entry.type === type)?.value)
	return { year: part('year'), month: part('month'), day: part('day') }
}

const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()
const monthName = (year: number, month: number) => new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, 1)))

/** Running totals by day of month for the days of one calendar month; a receipt dated after `lastDay` counts on `lastDay`. */
function cumulativeByDay(totals: DayTotal[], year: number, month: number, lastDay: number) {
	const prefix = `${year}-${String(month).padStart(2, '0')}-`
	const perDay = Array.from({ length: lastDay + 1 }, () => 0)
	for (const { date, total } of totals) {
		if (!date.startsWith(prefix)) continue
		const day = Math.min(Number(date.slice(prefix.length)), lastDay)
		if (day >= 1) perDay[day] += total
	}
	for (let day = 1; day <= lastDay; day += 1) perDay[day] += perDay[day - 1]
	return perDay.map(roundMoney)
}

/**
 * How this month's receipt spend compares with last month's by the same day, and where the month is heading. Null when there is
 * nothing to compare: no daily figures, or no receipts last month.
 */
export function buildMonthPace(summary: SpendingSummary, now: Date, timeZone: string): MonthPace | null {
	if (!summary.daily_totals || !summary.previous_daily_totals) return null
	const { year, month, day: today } = localDate(now, timeZone)
	const previousYear = month === 1 ? year - 1 : year
	const previousMonth = month === 1 ? 12 : month - 1
	const daysInMonth = daysIn(year, month)
	const previousDays = daysIn(previousYear, previousMonth)

	const current = cumulativeByDay(summary.daily_totals, year, month, today)
	const previous = cumulativeByDay(summary.previous_daily_totals, previousYear, previousMonth, previousDays)
	const previousMonthTotal = previous[previousDays]
	if (previousMonthTotal <= 0) return null

	const spentToDate = current[today]
	const previousToDate = previous[Math.min(today, previousDays)]
	const projectedTotal = today >= MIN_DAYS_FOR_PROJECTION ? roundMoney((spentToDate / today) * daysInMonth) : null

	const points = Array.from({ length: Math.max(daysInMonth, previousDays) }, (_, index): MonthPacePoint => {
		const day = index + 1
		const projection = projectedTotal !== null && day >= today && day <= daysInMonth
			? roundMoney(spentToDate + ((projectedTotal - spentToDate) * (day - today)) / Math.max(daysInMonth - today, 1))
			: null
		return { day, current: day <= today ? current[day] : null, previous: day <= previousDays ? previous[day] : null, projection }
	})

	return {
		delta: roundMoney(spentToDate - previousToDate),
		spentToDate,
		previousToDate,
		previousMonthTotal,
		projectedTotal,
		today,
		daysInMonth,
		daysLeft: daysInMonth - today,
		monthName: monthName(year, month),
		previousMonthName: monthName(previousYear, previousMonth),
		points,
	}
}
