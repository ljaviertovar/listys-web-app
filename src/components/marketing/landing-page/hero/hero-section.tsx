import { ArrowRight02Icon, ArrowDown01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { ButtonLink, MonoLabel, Shell } from '../commons'
import { HeroPhone, ReceiptPaper } from '../mockups'

import { LANDING_CTA, LANDING_HERO } from '@/data/constants'
import { cn } from '@/utils'

type TallyLine = { term: string; value: string }

// Load choreography: the copy rises in order, then the receipt and the phone slide in.
const RISE =
	'animate-in fade-in slide-in-from-bottom-4 fill-mode-both duration-900 ease-out motion-reduce:animate-none'

/** The first screen: the promise, the call to action, the tally of what it costs, and a receipt turning into a running trip. */
export function HeroSection() {
	return (
		<section
			data-testid='landing-hero'
			className='pt-5.5 md:pt-9 md:pb-18 min-[66.25rem]:pt-14 min-[66.25rem]:pb-24'
		>
			<Shell
				testId='landing-hero-shell'
				className='grid items-start gap-6 md:gap-12 min-[66.25rem]:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] min-[66.25rem]:gap-10 [&>*]:min-w-0'
			>
				<div>
					<p
						className={cn(
							'flex max-w-160 flex-wrap gap-x-4.5 gap-y-1.5 border-b-[1.5px] border-dashed border-paper-line pb-3 md:border-paper-ink md:pb-4.5',
							RISE,
							'delay-50',
						)}
					>
						<MonoLabel size='sm'>{LANDING_HERO.eyebrow[0]}</MonoLabel>
						<MonoLabel size='sm'>{LANDING_HERO.eyebrow[1]}</MonoLabel>
						<MonoLabel
							size='sm'
							className='ml-auto'
						>
							{LANDING_HERO.eyebrow[2]}
						</MonoLabel>
					</p>
					<h1
						className={cn(
							'mt-5.5 max-w-[11ch] text-[46px] leading-[0.94] font-extrabold tracking-[-0.04em] text-paper-ink md:mt-7 md:text-[clamp(50px,7vw,96px)] md:tracking-[-0.038em]',
							RISE,
							'delay-150',
						)}
					>
						{LANDING_HERO.title.lead} <span className='hero-strike'>{LANDING_HERO.title.struck}</span>
					</h1>
					<p
						className={cn(
							'mt-3 max-w-[31em] text-base leading-normal text-paper-text md:mt-5 md:text-lg min-[66.25rem]:text-xl',
							RISE,
							'delay-250',
						)}
					>
						{LANDING_HERO.body}
					</p>
					<div
						className={cn(
							'mt-8 flex flex-col items-stretch gap-2 md:mt-10 md:flex-row md:flex-wrap md:items-center md:gap-x-6.5 md:gap-y-3',
							RISE,
							'delay-350',
						)}
					>
						<ButtonLink
							href={LANDING_CTA.href}
							size='2xl'
							testId='landing-hero-cta'
							className='w-full md:w-auto'
						>
							{LANDING_CTA.label}
							<HugeiconsIcon
								icon={ArrowRight02Icon}
								strokeWidth={2}
								data-icon='inline-end'
							/>
						</ButtonLink>
						<ButtonLink
							href='#how-it-works'
							variant='ghost'
							size='xl'
							data-testid='landing-hero-how-link'
							className='w-full md:w-auto'
						>
							{LANDING_HERO.howLink}
							<HugeiconsIcon
								icon={ArrowDown01Icon}
								strokeWidth={2}
								className='size-3.5'
							/>
						</ButtonLink>
					</div>

					<dl
						data-testid='landing-hero-tally'
						className={cn(
							'mt-10 hidden max-w-115 font-mono text-sm text-paper-text md:block',
							RISE,
							'delay-450',
						)}
					>
						{LANDING_HERO.tally.map(line => (
							<TallyRow
								key={line.term}
								line={line}
							/>
						))}
						<TallyRow
							line={LANDING_HERO.tallyTotal}
							total
						/>
					</dl>
					<dl
						data-testid='landing-hero-tally-compact'
						className={cn('mt-6 grid grid-cols-2 border-y-[1.5px] border-paper-ink md:hidden', RISE, 'delay-450')}
					>
						{LANDING_HERO.tallyCompact.map((line, index) => (
							<div
								key={line.term}
								className={cn(
									'px-1.5 py-2.25 text-center',
									index % 2 === 1 && 'border-l-[1.5px] border-dashed border-paper-line',
									index > 1 && 'border-t-[1.5px] border-dashed border-paper-line',
								)}
							>
								<dt>
									<MonoLabel size='sm'>{line.term}</MonoLabel>
								</dt>
								<dd className='mt-0.75 font-mono text-sm font-semibold text-paper-ink uppercase'>
									{line.value}
								</dd>
							</div>
						))}
					</dl>
				</div>

				<HeroStage />
			</Shell>
		</section>
	)
}

type TallyRowProps = {
	line: TallyLine
	/** The ruled last line. */
	total?: boolean
}

/** One dotted line of the tally: the term, the leader dots and the value, as a receipt prints them. */
function TallyRow({ line, total = false }: TallyRowProps) {
	return (
		<div
			className={cn('flex items-baseline gap-2.5 py-1.75', total && 'mt-1.5 border-t-[1.5px] border-paper-ink pt-3')}
		>
			<dt className='tracking-wider uppercase'>{line.term}</dt>
			<i
				aria-hidden='true'
				className='flex-1 -translate-y-1 border-b-[1.5px] border-dotted border-paper-muted/50'
			/>
			<dd className='font-semibold text-paper-ink uppercase'>{line.value}</dd>
		</div>
	)
}

/**
 * The receipt and the phone. On a phone they are cropped into a short, fading strip under the copy; from `md` they stand at full
 * size, the receipt tilted behind the phone.
 */
function HeroStage() {
	return (
		<div
			data-testid='landing-hero-stage'
			className='relative -mx-5 h-82.5 overflow-hidden mask-[linear-gradient(#000_62%,transparent)] md:mx-0 md:flex md:h-auto md:min-h-175 md:justify-center md:overflow-visible md:mask-none'
		>
			<p className='sr-only'>
				{LANDING_HERO.pictureSummary}
			</p>
			<div
				aria-hidden='true'
				inert
				className='absolute top-10 -left-8.5 z-10 w-65.5 origin-top-left scale-80 -rotate-7 md:top-1.5 md:left-[calc(50%-300px)] md:scale-100 md:-rotate-6 min-[66.25rem]:-left-8'
			>
				<div className='animate-in fade-in slide-in-from-bottom-8 slide-in-from-left-8 fill-mode-both delay-200 duration-1100 ease-out motion-reduce:animate-none'>
					<ReceiptPaper />
				</div>
			</div>
			<div
				aria-hidden='true'
				inert
				className='absolute top-7.5 -right-4.5 z-20 origin-top-right scale-82 rotate-4 md:relative md:top-auto md:right-auto md:mt-14.5 md:translate-x-30 md:scale-100 md:rotate-2 min-[66.25rem]:translate-x-26'
			>
				<div className='animate-in fade-in slide-in-from-bottom-10 slide-in-from-right-8 fill-mode-both delay-350 duration-1100 ease-out motion-reduce:animate-none'>
					<HeroPhone />
				</div>
			</div>
		</div>
	)
}
