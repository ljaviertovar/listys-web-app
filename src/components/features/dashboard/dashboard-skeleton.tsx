import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

import { MonthSpendingSkeleton } from './month-spending-card'

/** Mirrors the dashboard's order and responsive grid while its server data is loading. */
export function DashboardSkeleton() {
	return (
		<div
			data-testid='dashboard-skeleton'
			role='status'
			aria-busy='true'
			className='flex flex-col gap-6 pt-1 md:gap-8 md:pt-0 lg:-mt-3 lg:gap-9'
		>
			<span className='sr-only'>Loading your dashboard</span>
			<div className='flex flex-col gap-6 lg:grid lg:grid-cols-3 lg:items-start'>
				<Card size='spending'>
					<MonthSpendingSkeleton testId='dashboard-month-spending-skeleton' />
				</Card>
				<div className='flex flex-col gap-6 lg:col-span-2'>
					<Card
						data-testid='dashboard-pace-skeleton'
						aria-hidden='true'
						size='spending'
					>
						<div className='flex flex-col gap-4'>
							<Skeleton className='h-6 w-32' />
							<Skeleton className='h-8 w-36' />
							<Skeleton className='h-44 w-full rounded-2xl' />
						</div>
					</Card>
					<div className='grid grid-cols-1 items-stretch gap-5 max-sm:gap-4 md:grid-cols-2'>
						{[0, 1].map(index => (
							<Card
								key={index}
								data-testid={`dashboard-section-skeleton-${index}`}
								aria-hidden='true'
								size='dashboard-compact'
							>
								<div className='flex min-h-10 items-center gap-3 px-2'>
									<Skeleton className='h-5 w-32 min-w-0 flex-1' />
								</div>
								<div className='flex flex-1 flex-col gap-1'>
									{[0, 1, 2].map(row => (
										<div key={row} className='flex min-h-14 items-center gap-2.5 rounded-2xl bg-muted/70 p-2'>
											<Skeleton className='size-10 shrink-0 rounded-2xl' />
											<div className='flex min-w-0 flex-1 flex-col gap-2'>
												<Skeleton className='h-3.5 w-3/4' />
												<Skeleton className='h-3 w-1/2' />
											</div>
											<Skeleton className='h-4 w-14' />
										</div>
									))}
								</div>
							</Card>
						))}
					</div>
				</div>
			</div>
		</div>
	)
}
