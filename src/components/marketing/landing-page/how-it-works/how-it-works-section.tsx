import Image from 'next/image'
import type { ReactNode } from 'react'

import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { SessionSummaryCard } from '@/components/features/shopping-sessions'
import { LANDING_HOW_IT_WORKS } from '@/data/constants'
import { cn } from '@/utils'

import { TornPaper } from '@/components/commons/torn-paper'
import { MonoLabel, SectionHead, SectionWrapper } from '../commons'

import { ReviewFragment } from './review-fragment'

type Step = (typeof LANDING_HOW_IT_WORKS.steps)[number] & { fragment: ReactNode }

// The app screen each step happens on, in the order of the copy's steps.
const FRAGMENTS: ReactNode[] = [
	<UploadFragment key='upload' />,
	<ReviewFragment key='review' />,
	<SessionSummaryCard
		key='trip'
		mode='active'
		checked={11}
		total={12}
		estimate={{ total: 48.1, pricedCount: 9, itemCount: 11 }}
		testId='landing-step-03-progress'
	/>,
]

const STEPS: Step[] = LANDING_HOW_IT_WORKS.steps.map((step, index) => ({ ...step, fragment: FRAGMENTS[index] }))

/** 03 — How it works: three receipt tickets, one per step, each with the app screen that step happens on. */
export function HowItWorksSection() {
	return (
		<SectionWrapper
			id='how-it-works'
			testId='landing-how-it-works'
			contained={false}
		>
			<div className='mx-auto max-w-300 px-5 md:px-8'>
				<div data-reveal>
					<SectionHead
						title={LANDING_HOW_IT_WORKS.title}
						description={LANDING_HOW_IT_WORKS.body}
						testId='landing-how-head'
					/>
				</div>
			</div>
			<MonoLabel
				as='p'
				tone='ink'
				className='mb-3 block px-5 md:px-8 lg:hidden'
			>
				{LANDING_HOW_IT_WORKS.swipeHint}
			</MonoLabel>
			<ol
				data-testid='landing-how-steps'
				className='mx-auto flex max-w-300 snap-x snap-mandatory scroll-px-5 gap-3.5 overflow-x-auto px-5 pt-1 pb-6.5 no-scrollbar md:px-8 lg:grid lg:snap-none lg:grid-cols-3 lg:items-start lg:gap-7 lg:overflow-visible lg:pb-0'
			>
				{STEPS.map((step, index) => (
					<li
						key={step.number}
						data-reveal
						className={cn(
							'shrink-0 basis-4/5 snap-start sm:basis-3/5 lg:basis-auto',
							index === 1 && 'lg:mt-14',
							index === 2 && 'lg:mt-28',
						)}
					>
						<StepTicket step={step} />
					</li>
				))}
			</ol>
		</SectionWrapper>
	)
}

/** One step as a torn ticket: its number, the photo, the app fragment overlapping the photo, the text and a printed footer line. */
function StepTicket({ step }: { step: Step }) {
	return (
		<TornPaper
			lift
			testId={`landing-step-${step.number}`}
		>
			<div className='mb-3 flex justify-between gap-2.5 border-b-[1.5px] border-dashed border-paper-line px-1 pt-1 pb-3'>
				<MonoLabel>
					{LANDING_HOW_IT_WORKS.stepLabel} <b className='font-semibold text-paper-ink'>{step.number}</b>
				</MonoLabel>
				<MonoLabel>{step.verb}</MonoLabel>
			</div>
			<div className='relative aspect-4/3 overflow-hidden rounded-lg'>
				<Image
					src={step.image.src}
					alt={step.image.alt}
					fill
					sizes='(min-width: 1024px) 360px, 84vw'
					className='object-cover'
				/>
			</div>
			<div
				aria-hidden='true'
				inert
				className='relative z-10 mx-2 -mt-11.5 text-sm md:mx-2.5 md:-mt-14.5'
			>
				{step.fragment}
			</div>
			<div className='px-1.5 pt-4 md:pt-5.5'>
				<h3 className='text-[23px] leading-[1.05] font-extrabold tracking-[-0.035em] text-paper-ink md:text-[clamp(24px,2.3vw,30px)]'>
					{step.title}
				</h3>
				<p className='mt-2 text-base leading-relaxed md:mt-2.5'>{step.text}</p>
				<div className='mt-3.5 flex justify-between gap-3 border-t-[1.5px] border-dashed border-paper-line pt-2.5 md:mt-5 md:pt-3'>
					<MonoLabel tone='ink'>{step.footTerm}</MonoLabel>
					<MonoLabel tone='ink'>{step.footValue}</MonoLabel>
				</div>
			</div>
		</TornPaper>
	)
}

/** Step 01: a receipt photo in the Receipts list while Listys reads it. */
function UploadFragment() {
	return (
		<Card size='tight'>
			<div className='flex items-center gap-3'>
				<span className='relative flex h-14 w-11 shrink-0 flex-col gap-1 overflow-hidden rounded-lg bg-card px-1.5 py-1.75 ring-1 ring-border'>
					{[100, 70, 100, 55, 100].map((width, index) => (
						<i
							key={index}
							className='block h-0.5 rounded-xs bg-slate-300'
							style={{ width: `${width}%` }}
						/>
					))}
					<span className='absolute inset-x-0 top-[55%] h-0.5 bg-linear-to-r from-transparent via-sky-400 to-transparent shadow-sm shadow-sky-400/40' />
				</span>
				<div className='min-w-0 flex-1'>
					<div className='text-sm font-semibold'>{LANDING_HOW_IT_WORKS.upload.store}</div>
					<div className='text-xs text-muted-foreground'>{LANDING_HOW_IT_WORKS.upload.detail}</div>
				</div>
				<Badge
					variant='processing'
					dot
				>
					{LANDING_HOW_IT_WORKS.upload.status}
				</Badge>
			</div>
		</Card>
	)
}
