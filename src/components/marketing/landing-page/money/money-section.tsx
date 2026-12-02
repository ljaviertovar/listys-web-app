import { ArrowRight02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { LANDING_CTA, LANDING_MONEY } from '@/data/constants'

import { ButtonLink, LearnList, MonoLabel, SectionHead, SectionWrapper } from '../commons'
import { PricesByStoreMock, SpendMonthMock } from '../mockups'

// A deeper drop under the two app cards so they read as screens lifted off the paper.
const LIFT = 'rounded-4xl shadow-xl'

/** 01 — What the receipts add up to: an item's prices by store, and the month's spending on the dashboard. */
export function MoneySection() {
	return (
		<SectionWrapper
			id='spending'
			testId='landing-money'
		>
			<div data-reveal>
				<SectionHead
					title={LANDING_MONEY.title}
					description={LANDING_MONEY.body}
					testId='landing-money-head'
				/>
			</div>
			<div className='grid items-start gap-10 md:grid-cols-2 md:gap-12 min-[67.5rem]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.82fr)] min-[67.5rem]:gap-8 [&>*]:min-w-0'>
				<div
					data-reveal
					className='relative mb-10 md:mb-0'
				>
					<MonoLabel
						as='p'
						className='mb-2.5 px-1'
					>
						{LANDING_MONEY.itemCaption}
					</MonoLabel>
					<div
						aria-hidden='true'
						inert
						className='rounded-t-3xl rounded-b-2xl'
					>
						<PricesByStoreMock />
					</div>
					<p
						data-testid='landing-money-stamp'
						className='absolute -bottom-14.5 right-3 z-10 flex rotate-4 flex-col gap-0.5 rounded-xl border-[1.5px] border-dashed border-foreground bg-card px-3.5 py-3 text-card-foreground shadow-lg md:right-7 md:-bottom-15.5'
					>
						<MonoLabel
							size='sm'
							tone='card-muted'
						>
							{LANDING_MONEY.stamp.above}
						</MonoLabel>
						<b className='font-display text-xl leading-[1.05] tracking-[-0.02em]'>{LANDING_MONEY.stamp.value}</b>
						<MonoLabel
							size='sm'
							tone='store'
						>
							{LANDING_MONEY.stamp.below}
						</MonoLabel>
					</p>
				</div>
				<div
					data-reveal
					className='min-[67.5rem]:mt-16'
				>
					<MonoLabel
						as='p'
						className='mb-2.5 px-1'
					>
						{LANDING_MONEY.dashboardCaption}
					</MonoLabel>
					<div
						aria-hidden='true'
						inert
						className={LIFT}
					>
						<SpendMonthMock />
					</div>
				</div>
				<div
					data-reveal
					className='md:col-span-2 min-[67.5rem]:col-span-1 min-[67.5rem]:mt-6'
				>
					<LearnList
						entries={LANDING_MONEY.learns}
						testId='landing-money-learns'
						className='md:grid md:grid-cols-3 md:gap-x-8 min-[67.5rem]:block'
					/>
					<p className='mt-5 text-base leading-normal text-paper-text'>{LANDING_MONEY.footnote}</p>
					<div
						data-testid='landing-money-cta'
						className='mt-10 flex flex-col items-start gap-3'
					>
						<ButtonLink
							href={LANDING_CTA.href}
							size='2xl'
							testId='landing-money-cta-button'
							className='w-full md:w-auto'
						>
							{LANDING_CTA.label}
							<HugeiconsIcon
								icon={ArrowRight02Icon}
								strokeWidth={2}
								data-icon='inline-end'
							/>
						</ButtonLink>
						<MonoLabel
							as='p'
							className='w-full text-center md:w-auto md:text-left'
						>
							{LANDING_MONEY.ctaNote}
						</MonoLabel>
					</div>
				</div>
			</div>
		</SectionWrapper>
	)
}
