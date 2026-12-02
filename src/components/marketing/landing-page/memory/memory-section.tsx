import { LANDING_MEMORY } from '@/data/constants'

import { LearnList, SectionHead, SectionWrapper } from '../commons'

import { TripCompare } from './trip-compare'

/** 02 — What it remembers: the same list on its first trip and a few receipts later. */
export function MemorySection() {
	return (
		<SectionWrapper
			id='what-it-remembers'
			testId='landing-memory'
			surface='sunken'
		>
			<div className='grid items-start gap-6.5 md:gap-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16 [&>*]:min-w-0'>
				<div
					data-reveal
					className='lg:sticky lg:top-24'
				>
					<SectionHead
						layout='stack'
						titleSize='lg'
						title={LANDING_MEMORY.title}
						description={LANDING_MEMORY.body}
						testId='landing-memory-head'
					/>
					<LearnList
						entries={LANDING_MEMORY.learns}
						testId='landing-memory-learns'
						className='mt-8.5 max-lg:hidden'
					/>
				</div>
				<div data-reveal>
					<TripCompare />
					<LearnList
						entries={LANDING_MEMORY.learns}
						testId='landing-memory-learns-compact'
						className='mt-5.5 lg:hidden'
					/>
				</div>
			</div>
		</SectionWrapper>
	)
}
