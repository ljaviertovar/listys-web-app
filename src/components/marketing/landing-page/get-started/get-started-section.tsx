import { ArrowRight02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import Image from 'next/image'
import Link from 'next/link'
import { Fragment } from 'react'

import { LANDING_CTA, LANDING_GET_STARTED } from '@/data/constants'

import { Button } from '@/components/ui/button'

import { ButtonLink, MonoLabel, SectionWrapper } from '../commons'

/** The close: what Listys costs, printed as a receipt total, and the one call to action. */
export function GetStartedSection() {
	return (
		<SectionWrapper
			id='get-started'
			testId='landing-get-started'
			surface='white'
			rhythm='none'
		>
			<div className='grid items-center gap-7.5 pt-11 pb-10 md:gap-10 md:py-20 min-[62.5rem]:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] min-[62.5rem]:gap-16 min-[62.5rem]:py-28 [&>*]:min-w-0'>
				{/* No scroll reveal here: the close and its action must show even when a jump or a capture skips the scroll. */}
				<div>
					<MonoLabel as='p'>{LANDING_GET_STARTED.priceLabel}</MonoLabel>
					<p className='mt-1 font-mono text-[104px] leading-[0.9] font-medium tracking-[-0.06em] text-paper-ink tabular-nums md:mt-1.5 md:text-[clamp(84px,14vw,190px)]'>
						<span className='sr-only'>{LANDING_GET_STARTED.price.spoken}</span>
						<span aria-hidden='true'>
							{LANDING_GET_STARTED.price.whole}
							<i className='-mx-[0.16em] not-italic'>.</i>
							{LANDING_GET_STARTED.price.cents}
						</span>
					</p>
					<MonoLabel
						as='p'
						className='mt-3 md:mt-3.5'
					>
						{LANDING_GET_STARTED.priceNote}
					</MonoLabel>
					<h2 className='mt-5.5 max-w-[14ch] text-[32px] leading-[1.02] font-extrabold tracking-[-0.04em] text-paper-ink md:mt-7 md:text-[clamp(30px,3.6vw,46px)]'>
						{LANDING_GET_STARTED.title}
					</h2>
					<p className='mt-3 max-w-[30em] text-base md:mt-4 md:text-lg'>
						{LANDING_GET_STARTED.body}
					</p>
					<ButtonLink
						href={LANDING_CTA.href}
						size='2xl'
						testId='landing-get-started-cta'
						className='mt-5.5 w-full md:mt-7.5 md:w-auto'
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
						className='mt-3 text-center md:mt-3.5 md:text-left'
					>
						{LANDING_GET_STARTED.signIn}
					</MonoLabel>
					<div
						data-testid='landing-get-started-legal'
						className='mt-3 flex flex-wrap items-center justify-center gap-x-1 md:justify-start'
					>
						<MonoLabel>{LANDING_GET_STARTED.consent}</MonoLabel>
						{LANDING_GET_STARTED.legal.map((link, index) => (
							<Fragment key={link.href}>
								{index > 0 ? <MonoLabel>{LANDING_GET_STARTED.and}</MonoLabel> : null}
								<Button
									asChild
									variant='paper-link'
									size='touch'
								>
									<Link href={link.href}>{link.label}</Link>
								</Button>
							</Fragment>
						))}
					</div>
				</div>
				<div
					className='relative aspect-4/3 overflow-hidden rounded-2xl shadow-2xl md:aspect-16/10 min-[62.5rem]:aspect-4/5'
				>
					<Image
						src={LANDING_GET_STARTED.image.src}
						alt={LANDING_GET_STARTED.image.alt}
						fill
						sizes='(min-width: 1000px) 480px, 100vw'
						className='object-cover object-[72%_center]'
					/>
				</div>
			</div>
		</SectionWrapper>
	)
}
