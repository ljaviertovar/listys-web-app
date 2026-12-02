import { ArrowRight02Icon, CheckmarkCircle02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { MonoLabel, SectionWrapper } from '../commons'
import { TripRowMock, type TripRowMockData } from '../mockups'

import { LANDING_RECEIPT_BAND } from '@/data/constants'
import { cn } from '@/utils'

type Outcome = keyof typeof LANDING_RECEIPT_BAND.outcomes
type Pair = { raw: string; rawPrice: string; outcome: Outcome; row: TripRowMockData }

// Lines of the hero receipt, as the review step settles them: two matches the user confirmed or that Listys remembers, and a line
// nothing on the list resembles, which is added as new with the name as printed.
const PAIRS: Pair[] = [
	{ raw: 'ALMND MLK 1L', rawPrice: '4.50', outcome: 'confirmed', row: { quantity: 1, unit: 'L', name: 'Almond milk', store: 'Market Fresh', price: 4.5 } },
	{ raw: 'EGG FR RNG 12C', rawPrice: '4.80', outcome: 'remembered', row: { quantity: 12, unit: 'unit', name: 'Free-range eggs', store: 'Market Fresh', price: 4.8 } },
	{ raw: 'CHRY TMTO 1KG', rawPrice: '3.75', outcome: 'confirmed', row: { quantity: 1, unit: 'kg', name: 'Cherry Tomatoes', store: 'Market Fresh', price: 3.75 } },
	{ raw: 'CHK BRST BNL 1KG', rawPrice: '12.30', outcome: 'added', row: { quantity: 1, unit: 'kg', name: 'Chk Brst Bnl 1kg', store: 'Market Fresh', price: 12.3 } },
]

const PAIR_COLUMNS = 'md:grid-cols-[minmax(0,1fr)_34px_minmax(0,1.15fr)]'

/** The dark band: what a receipt prints next to the list row Listys makes of it. */
export function ReceiptBandSection() {
	return (
		<SectionWrapper
			testId='landing-receipt-band'
			surface='night'
			rhythm='band'
			className="relative isolate overflow-hidden bg-[url('/images/landing/receipts-are-written-mobile.webp')] bg-cover bg-top before:absolute before:inset-0 before:z-0 before:content-[''] md:bg-none md:before:bg-[url('/images/landing/receipts-are-written.webp')] md:before:bg-cover md:before:bg-center"
		>
			<div className='relative z-10 grid gap-6.5 md:gap-11 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)] lg:items-center lg:gap-18 [&>*]:min-w-0'>
				<div data-reveal>
					<h2 className='text-[34px] leading-[0.98] font-extrabold tracking-[-0.04em] text-balance text-white md:text-[clamp(34px,4.4vw,58px)]'>
						<span className='text-night-muted'>{LANDING_RECEIPT_BAND.title.till}</span> {LANDING_RECEIPT_BAND.title.you}
					</h2>
					<p className='mt-4 max-w-[30em] text-base leading-relaxed md:mt-5.5 md:text-lg'>
						{LANDING_RECEIPT_BAND.body}
					</p>
				</div>
				<div data-reveal>
					<div className={cn('mb-3 hidden gap-x-3', PAIR_COLUMNS, 'md:grid')}>
						<MonoLabel tone='on-dark-muted'>{LANDING_RECEIPT_BAND.columns.receipt}</MonoLabel>
						<MonoLabel
							tone='on-dark-muted'
							className='col-start-3'
						>
							{LANDING_RECEIPT_BAND.columns.list}
						</MonoLabel>
					</div>
					<div
						aria-hidden='true'
						inert
						className='flex flex-col gap-4 md:gap-2.5'
					>
						{PAIRS.map((pair, index) => (
							<div
								key={pair.raw}
								className={cn(
									'group/pair grid grid-cols-1 items-center md:gap-3',
									PAIR_COLUMNS,
									index === PAIRS.length - 1 && 'max-md:hidden',
								)}
							>
								<div className='flex justify-between gap-3.5 rounded-t-xl border border-b-0 border-dashed border-night-line px-3.5 py-2.75 font-mono text-xs tracking-wider text-night-text md:rounded-xl md:border-b md:px-4 md:py-3.5 md:text-sm'>
									<span className='min-w-0 truncate'>{pair.raw}</span>
									<span>{pair.rawPrice}</span>
								</div>
								<span className='hidden justify-center text-night-muted/60 md:flex'>
									<HugeiconsIcon
										icon={ArrowRight02Icon}
										strokeWidth={1.8}
										className='size-5.5'
									/>
								</span>
								<div className='overflow-hidden rounded-b-xl bg-card text-card-foreground shadow-lg md:rounded-xl'>
									<TripRowMock
										{...pair.row}
										checkbox='none'
										testId={`landing-receipt-band-row-${index}`}
									/>
									<p className='border-t border-border px-3.5 py-1.5 text-xs text-muted-foreground'>{LANDING_RECEIPT_BAND.outcomes[pair.outcome]}</p>
								</div>
							</div>
						))}
					</div>
					<p
						aria-hidden='true'
						className='mt-4 flex items-center gap-2.5 rounded-2xl border border-night-line bg-night-raised px-3.5 py-3 text-sm font-semibold text-white shadow-lg'
					>
						<HugeiconsIcon
							icon={CheckmarkCircle02Icon}
							strokeWidth={1.8}
							aria-hidden='true'
							className='size-4.5 shrink-0 text-feedback-success'
						/>
						{LANDING_RECEIPT_BAND.result}
					</p>
				</div>
			</div>
		</SectionWrapper>
	)
}
