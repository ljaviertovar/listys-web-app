'use client'

import { createContext, useContext, type ReactNode } from 'react'

import { useSpendingSummary } from './hooks/use-spending-summary'

type MonthSpending = ReturnType<typeof useSpendingSummary>

const MonthSpendingContext = createContext<MonthSpending | null>(null)

/**
 * Reads this month's spending once for every card that shows it (the spending card and the month pace), so the dashboard asks
 * the API one time and both cards agree. It renders no element of its own.
 */
export function MonthSpendingProvider({ children }: { children: ReactNode }) {
	const spending = useSpendingSummary('month')
	return <MonthSpendingContext.Provider value={spending}>{children}</MonthSpendingContext.Provider>
}

export function useMonthSpending(): MonthSpending {
	const spending = useContext(MonthSpendingContext)
	if (!spending) throw new Error('useMonthSpending must be used inside MonthSpendingProvider')
	return spending
}
