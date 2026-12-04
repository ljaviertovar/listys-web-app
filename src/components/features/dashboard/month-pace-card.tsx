'use client'

import { useMemo } from 'react'
import { Calendar03Icon, ChartLineData01Icon, TradeDownIcon, TradeUpIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Area, CartesianGrid, ComposedChart, Line, XAxis } from 'recharts'

import { StatTile } from '@/components/commons'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Skeleton } from '@/components/ui/skeleton'
import { formatCurrency } from '@/utils'
import { pluralize } from './helpers/build-dashboard-model'
import { buildMonthPace, type MonthPace } from './helpers/build-month-pace'
import { useMonthSpending } from './month-spending-provider'

// The month is the strong blue; last month a neutral line, so the two never read as two stores of the spending donut.
const CHART_CONFIG = {
	current: { label: 'This month', theme: { light: 'var(--chart-4)', dark: 'var(--chart-2)' } },
	previous: { label: 'Last month', color: 'var(--muted-foreground)' },
	projection: { label: 'Projection', theme: { light: 'var(--chart-4)', dark: 'var(--chart-2)' } },
} satisfies ChartConfig

/** This month's receipt spend against last month's by the same day, with the month-end projection. */
export function MonthPaceCard() {
	const spending = useMonthSpending()
	const pace = useMemo(
		() => (spending.status === 'ready' ? buildMonthPace(spending.summary, new Date(), spending.timeZone) : null),
		[spending],
	)

	if (spending.status === 'loading') return <MonthPaceSkeleton />
	// The spending card next to it already explains the failure and offers to retry; one message is enough.
	if (spending.status === 'error' || !pace) return null

	return (
		<Card
			data-testid='dashboard-month-pace-card'
			size='spending'
		>
			<section
				aria-labelledby='dashboard-month-pace-title'
				className='flex flex-col gap-4'
			>
				<div className='flex min-h-8 items-center justify-between gap-3'>
					<h2
						id='dashboard-month-pace-title'
						className='font-display text-base leading-6 font-semibold'
					>
						Month Pace
					</h2>
					<PaceBadge pace={pace} />
				</div>
				<div className='flex flex-col gap-1'>
					<p
						data-testid='dashboard-month-pace-delta'
						className='font-mono text-2xl leading-none font-medium tracking-tight tabular-nums'
					>
						{pace.delta > 0 ? '+' : pace.delta < 0 ? '−' : ''}
						{formatCurrency(Math.abs(pace.delta))}
					</p>
					<p className='text-sm text-muted-foreground'>
						vs {pace.previousMonthName} by day {pace.today}{' '}
						<span className='font-mono tabular-nums'>({formatCurrency(pace.previousToDate)} then)</span> · {pluralize(pace.daysLeft, 'day')} left
					</p>
				</div>
				<div className='flex gap-2'>
					{pace.projectedTotal !== null ? (
						<StatTile
							className='flex-1'
							testId='dashboard-month-pace-projected'
							icon={ChartLineData01Icon}
							iconTone='primary'
							value={formatCurrency(pace.projectedTotal)}
							label={`Projected ${pace.monthName}`}
						/>
					) : null}
					<StatTile
						className='flex-1'
						testId='dashboard-month-pace-previous-total'
						icon={Calendar03Icon}
						value={formatCurrency(pace.previousMonthTotal)}
						label={`${pace.previousMonthName} total`}
					/>
				</div>
				<PaceChart pace={pace} />
				<p className='text-xs leading-normal text-muted-foreground'>Receipts by purchase date. Trips without a receipt aren’t counted.</p>
			</section>
		</Card>
	)
}

function PaceBadge({ pace }: { pace: MonthPace }) {
	if (pace.delta === 0) return null
	const ahead = pace.delta > 0
	return (
		<Badge
			variant={ahead ? 'warning' : 'outline'}
			data-testid='dashboard-month-pace-badge'
		>
			<HugeiconsIcon
				icon={ahead ? TradeUpIcon : TradeDownIcon}
				strokeWidth={1.8}
				aria-hidden='true'
			/>
			{ahead ? 'Above' : 'Below'} {pace.previousMonthName}
		</Badge>
	)
}

function PaceChart({ pace }: { pace: MonthPace }) {
	const lastDay = pace.points.length
	// Before day 7 there is no projection line, so the legend does not name one.
	const config = pace.projectedTotal === null ? { current: CHART_CONFIG.current, previous: CHART_CONFIG.previous } : CHART_CONFIG
	const summary = `${pace.monthName} so far ${formatCurrency(pace.spentToDate)}, ${pace.previousMonthName} by the same day ${formatCurrency(pace.previousToDate)}`

	return (
		// The wrapper sets the chart's height; the container fills it, as the spending donut does.
		<div className='h-44 w-full'>
			<ChartContainer
				id='month-pace'
				config={config}
				role='img'
				aria-label={summary}
				data-testid='dashboard-month-pace-chart'
				className='aspect-auto size-full'
			>
				<ComposedChart
					data={pace.points}
					margin={{ top: 8, right: 8, bottom: 0, left: 8 }}
				>
					<defs>
						<linearGradient
							id='month-pace-fill'
							x1='0'
							y1='0'
							x2='0'
							y2='1'
						>
							<stop offset='0%' stopColor='var(--color-current)' stopOpacity={0.24} />
							<stop offset='100%' stopColor='var(--color-current)' stopOpacity={0} />
						</linearGradient>
					</defs>
					<CartesianGrid vertical={false} />
					<XAxis
						dataKey='day'
						type='number'
						domain={[1, lastDay]}
						ticks={[1, 8, 15, 22, lastDay]}
						tickLine={false}
						axisLine={false}
						tickMargin={8}
					/>
					<ChartTooltip
						cursor={false}
						content={
							<ChartTooltipContent
								labelFormatter={(_, payload) => `Day ${payload?.[0]?.payload?.day ?? ''}`}
								formatter={(value, name) => (
									<>
										<span className='flex-1 text-muted-foreground'>{CHART_CONFIG[name as keyof typeof CHART_CONFIG]?.label ?? name}</span>
										<span className='font-mono font-medium text-foreground tabular-nums'>{formatCurrency(Number(value))}</span>
									</>
								)}
							/>
						}
					/>
					<Line
						dataKey='previous'
						type='monotone'
						stroke='var(--color-previous)'
						strokeWidth={2}
						strokeDasharray='4 4'
						dot={false}
						isAnimationActive={false}
					/>
					{pace.projectedTotal !== null ? (
						<Line
							dataKey='projection'
							type='linear'
							stroke='var(--color-projection)'
							strokeWidth={2}
							strokeDasharray='2 6'
							strokeLinecap='round'
							dot={false}
							isAnimationActive={false}
							connectNulls={false}
						/>
					) : null}
					<Area
						dataKey='current'
						type='monotone'
						stroke='var(--color-current)'
						strokeWidth={3}
						fill='url(#month-pace-fill)'
						dot={false}
						activeDot={{ r: 5 }}
						isAnimationActive={false}
						connectNulls={false}
					/>
					<ChartLegend content={<ChartLegendContent />} />
				</ComposedChart>
			</ChartContainer>
		</div>
	)
}

function MonthPaceSkeleton() {
	return (
		<Card
			data-testid='dashboard-month-pace-loading'
			size='spending'
			role='status'
			aria-busy='true'
			aria-label='Loading month pace'
		>
			<div
				aria-hidden='true'
				className='flex flex-col gap-4'
			>
				<div className='flex items-center justify-between gap-3'>
					<Skeleton className='h-6 w-32' />
					<Skeleton className='h-5 w-24 rounded-3xl' />
				</div>
				<Skeleton className='h-8 w-36' />
				<div className='grid grid-cols-2 gap-2'>
					<Skeleton className='h-19 rounded-2xl' />
					<Skeleton className='h-19 rounded-2xl' />
				</div>
				<Skeleton className='h-44 w-full rounded-2xl' />
			</div>
		</Card>
	)
}
