'use client'

import { useState, type KeyboardEvent, type ReactNode } from 'react'

import { CategoryHeading, SelectionBar } from '@/components/commons'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { LANDING_MEMORY } from '@/data/constants'
import { cn } from '@/utils'

import { MonoLabel } from '../commons'
import { ItemsPanel, ListRowMock, TripRowMock, type ListRowMockData, type TripRowMockData } from '../mockups'

const FIRST_TRIP: TripRowMockData[] = [
	{ quantity: 1, unit: 'L', name: 'Almond milk', price: 4.5 },
	{ quantity: 12, unit: 'unit', name: 'Free-range eggs', price: 4.8 },
	{ quantity: 1, unit: 'box', name: 'Organic strawberries', price: 5.99 },
	{ quantity: 1, unit: 'unit', name: 'Sourdough bread', price: 5.25 },
]

// The same list before the next trip: each item has picked up its usual store, three carry a note the way a person writes one,
// and two are checked as running out.
const NEXT_LIST: ListRowMockData[] = [
	{ quantity: 1, unit: 'L', name: 'Almond milk', note: 'Unsweetened, not the vanilla', store: 'Market Fresh', alsoAt: 'also at No Frills', needed: true },
	{ quantity: 12, unit: 'unit', name: 'Free-range eggs', store: 'Market Fresh', alsoAt: 'also at No Frills', needed: true },
	{ quantity: 1, unit: 'box', name: 'Organic strawberries', note: 'Check the bottom of the box', store: 'Market Fresh' },
	{ quantity: 1, unit: 'unit', name: 'Sourdough bread', note: 'Sliced, for Noah’s toast', store: 'Mill Bakery' },
]

type TripKey = 'first' | 'later'

const COPY = LANDING_MEMORY.compare

const TRIPS: { id: TripKey; label: string; caption: string; count: string }[] = [
	{ id: 'first', ...COPY.first },
	{ id: 'later', ...COPY.later },
]

/**
 * The same list on its first trip and before a later one. From `md` both trips are laid over each other; on a phone a two-option
 * switch shows one at a time, so the section stays short.
 */
export function TripCompare() {
	const [selected, setSelected] = useState<TripKey>('later')

	// A radio group moves its selection and focus with the arrow keys; with two options every arrow goes to the other one.
	function handleArrowKeys(event: KeyboardEvent<HTMLDivElement>) {
		if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
		event.preventDefault()
		const next = selected === 'first' ? 'later' : 'first'
		setSelected(next)
		event.currentTarget.querySelector<HTMLButtonElement>(`[data-trip="${next}"]`)?.focus()
	}

	return (
		<div data-testid='landing-trip-compare'>
			<p className='sr-only'>
				{COPY.summary}
			</p>
			<div
				role='radiogroup'
				aria-label={COPY.switchLabel}
				onKeyDown={handleArrowKeys}
				className='grid grid-cols-2 gap-2 rounded-2xl bg-secondary p-1 md:hidden'
			>
				{TRIPS.map(trip => (
					<Button
						key={trip.id}
						type='button'
						role='radio'
						aria-checked={selected === trip.id}
						tabIndex={selected === trip.id ? 0 : -1}
						data-trip={trip.id}
						variant='segment'
						size='touch'
						onClick={() => setSelected(trip.id)}
						data-testid={`landing-trip-compare-${trip.id}`}
					>
						{trip.label}
					</Button>
				))}
			</div>

			<div className='relative mt-3.5 grid grid-cols-1 gap-5 md:mt-0 md:block md:pb-5'>
				<div
					className={cn(
						'md:w-[68%] md:-rotate-[2.5deg]',
						selected !== 'first' && 'max-md:hidden',
					)}
				>
					<TripLabel {...TRIPS[0]} />
					<TripShot>
						<Card size='tight'>
							<TripGroup
								count={COPY.groupCount}
								rows={FIRST_TRIP}
								testId='landing-trip-first'
							/>
						</Card>
					</TripShot>
				</div>
				<div
					className={cn(
						'md:relative md:z-10 md:-mt-8 md:ml-auto md:flex md:w-[74%] md:flex-col-reverse',
						selected !== 'later' && 'max-md:hidden',
					)}
				>
					<TripLabel
						{...TRIPS[1]}
						below
					/>
					<TripShot>
						<div className='flex flex-col gap-3'>
							<Card size='tight'>
								<ListGroup
									count={COPY.groupCount}
									rows={NEXT_LIST}
									testId='landing-trip-later'
								/>
							</Card>
							<NextTripBar />
						</div>
					</TripShot>
				</div>
			</div>
		</div>
	)
}

type TripLabelProps = { label: string; caption: string; count: string; below?: boolean }

/** "Trip 1 · First receipt" over a trip on desktop; "First receipt · 4 items" on a phone, where the switch already names the trip. */
function TripLabel({ label, caption, count, below = false }: TripLabelProps) {
	return (
		<div className={cn('mb-2.5 flex flex-wrap items-baseline justify-between gap-x-2.5 gap-y-1 px-1.5', below && 'md:mt-3.5 md:mb-0')}>
			<b className='hidden font-display text-2xl font-extrabold tracking-tight text-paper-ink md:block'>{label}</b>
			<MonoLabel>{caption}</MonoLabel>
			<MonoLabel className='md:hidden'>{count}</MonoLabel>
		</div>
	)
}

/** The app's grey page behind a trip's cards. */
function TripShot({ children }: { children: ReactNode }) {
	return (
		<div
			aria-hidden='true'
			inert
			className='rounded-3xl bg-muted p-3 shadow-xl ring-1 ring-foreground/5'
		>
			{children}
		</div>
	)
}

type TripGroupProps = { count: string; rows: TripRowMockData[]; testId: string }

/** The first trip's category heading and its plain rows. */
function TripGroup({ count, rows, testId }: TripGroupProps) {
	return (
		<div className='flex flex-col gap-1'>
			<GroupHeading
				count={count}
				testId={testId}
			/>
			<ItemsPanel testId={`${testId}-rows`}>
				{rows.map(row => (
					<TripRowMock
						key={row.name}
						{...row}
						checkbox='unchecked'
						testId={`${testId}-${row.name.toLowerCase().replaceAll(' ', '-')}`}
					/>
				))}
			</ItemsPanel>
		</div>
	)
}

type ListGroupProps = { count: string; rows: ListRowMockData[]; testId: string }

/** The list itself a few receipts later, with the checks that decide the next trip. */
function ListGroup({ count, rows, testId }: ListGroupProps) {
	return (
		<div className='flex flex-col gap-1'>
			<GroupHeading
				count={count}
				testId={testId}
			/>
			<ItemsPanel testId={`${testId}-rows`}>
				{rows.map(row => (
					<ListRowMock
						key={row.name}
						{...row}
						testId={`${testId}-${row.name.toLowerCase().replaceAll(' ', '-')}`}
					/>
				))}
			</ItemsPanel>
		</div>
	)
}

function GroupHeading({ count, testId }: { count: string; testId: string }) {
	return (
		<div className='flex items-center gap-2.5 px-1 pt-0.5 pb-2'>
			<CategoryHeading
				category='Pantry'
				count={count}
				testId={`${testId}-heading`}
			/>
		</div>
	)
}

/** The app's checked-items bar, drawn still: what the next trip takes. */
function NextTripBar() {
	return (
		<SelectionBar
			placement='static'
			testId='landing-trip-next-bar'
			ariaLabel={COPY.bar.label}
			summary={
				<>
					<span className='text-sm leading-tight font-medium'>
						<b className='font-mono font-medium tabular-nums'>{COPY.bar.count}</b> {COPY.bar.toBuy}
					</span>
					<span className='truncate text-xs leading-tight text-inverse-muted'>{COPY.bar.detail}</span>
				</>
			}
		>
			<Button
				type='button'
				size='sm'
				tabIndex={-1}
			>
				{COPY.bar.action}
			</Button>
		</SelectionBar>
	)
}
