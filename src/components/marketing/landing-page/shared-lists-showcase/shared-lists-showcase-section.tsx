import Image from 'next/image'

import { LANDING_SHARED } from '@/data/constants'

import { MonoLabel, SectionHead, SectionWrapper } from '../commons'
import { SharedTripMock } from '../mockups'

/**
 * 04 — Shared lists: the head, one contained photo, then each person's phone under that person. Maya, at home, is on the
 * left of the photo and Noah, in the aisle, on the right; on a phone the order tells cause before effect.
 */
export function SharedListsShowcaseSection() {
	return (
		<SectionWrapper
			id='shared-lists'
			testId='landing-shared-lists'
		>
			<div data-reveal>
				<SectionHead
					title={LANDING_SHARED.title}
					description={LANDING_SHARED.body}
					testId='landing-shared-lists-head'
				/>
			</div>
			<div
				data-reveal
				className='relative aspect-4/5 overflow-hidden rounded-2xl md:aspect-2/1'
			>
				<Image
					src='/images/landing/shared-lists-mobile.webp'
					alt={LANDING_SHARED.photoAlt}
					fill
					sizes='100vw'
					className='object-cover object-center md:hidden'
				/>
				<Image
					src='/images/landing/shared-lists-desktop.webp'
					alt={LANDING_SHARED.photoAlt}
					fill
					sizes='(min-width: 1200px) 1136px, 100vw'
					className='hidden object-cover object-top md:block'
				/>
			</div>
			<div className='relative z-10 mt-6 grid gap-6 md:-mt-14 md:grid-cols-2 md:items-start md:px-6 lg:grid-cols-3 [&>*]:min-w-0'>
				<Device
					who={LANDING_SHARED.noah.who}
					testId='landing-shared-noah'
					className='md:order-2 lg:order-3'
				/>
				<Device
					who={LANDING_SHARED.maya.who}
					checkedBy={LANDING_SHARED.noah.name}
					testId='landing-shared-maya'
					className='ml-7 md:order-1 md:ml-0'
				/>
				<div
					data-reveal
					data-testid='landing-shared-offline'
					className='self-end rounded-2xl border-[1.5px] border-dashed border-paper-line px-4 py-3.5 text-base leading-normal text-paper-text md:order-3 md:col-span-2 lg:order-2 lg:col-span-1'
				>
					<MonoLabel
						as='p'
						tone='ink'
						className='mb-1'
					>
						{LANDING_SHARED.offline.title}
					</MonoLabel>
					{LANDING_SHARED.offline.text}
				</div>
			</div>
		</SectionWrapper>
	)
}

type DeviceProps = {
	who: string
	/** The person whose check just arrived on this phone. */
	checkedBy?: string
	testId: string
	/** External layout only (offsets, order). */
	className?: string
}

/** One person's phone: their view of the shared trip, captioned with who and where (above on a phone, below from `md`). */
function Device({ who, checkedBy, testId, className }: DeviceProps) {
	return (
		<div
			data-reveal
			className={className}
		>
			<div className='flex flex-col gap-2.5 md:flex-col-reverse'>
				<p className='ml-1 flex items-center gap-2'>
					<span className='size-2 rounded-full bg-paper-ink' />
					<MonoLabel>{who}</MonoLabel>
				</p>
				{checkedBy ? <p className='sr-only'>{LANDING_SHARED.syncSummary}</p> : null}
				<div
					aria-hidden='true'
					inert
				>
					<SharedTripMock
						testId={testId}
						checkedBy={checkedBy}
					/>
				</div>
			</div>
		</div>
	)
}
