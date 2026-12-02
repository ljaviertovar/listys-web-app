import { TornPaper } from '@/components/commons/torn-paper'
import { LANDING_FAQ } from '@/data/constants'
import { MonoLabel, SectionHead, SectionWrapper } from '../commons'

/** Questions, printed as a receipt: one numbered line per question, the answer under it. */
export function FaqSection() {
	return (
		<SectionWrapper
			id='faq'
			testId='landing-faq'
		>
			<div className='grid items-start gap-6 md:gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16 [&>*]:min-w-0'>
				<div
					data-reveal
					className='lg:sticky lg:top-24'
				>
					<SectionHead
						layout='stack'
						titleSize='faq'
						title={LANDING_FAQ.title}
						description={LANDING_FAQ.body}
						testId='landing-faq-head'
					/>
				</div>
				<div data-reveal>
					<TornPaper
						padding='sheet'
						testId='landing-faq-sheet'
					>
						<div className='flex justify-between gap-3 border-b-[1.5px] border-dashed border-paper-line pb-2.5 md:pb-3.5'>
							<MonoLabel>{LANDING_FAQ.sheetTitle}</MonoLabel>
							<MonoLabel>{LANDING_FAQ.count(LANDING_FAQ.items.length)}</MonoLabel>
						</div>
						{LANDING_FAQ.items.map((faq, index) => (
							<details
								key={faq.question}
								open={index === 0}
								className='group border-b-[1.5px] border-dashed border-paper-line'
							>
								<summary className='grid min-h-13 cursor-pointer list-none grid-cols-[30px_minmax(0,1fr)_16px] items-baseline gap-2 rounded-md py-3.5 text-base leading-snug font-bold tracking-normal text-paper-ink transition-colors hover:text-primary md:min-h-15 md:grid-cols-[40px_minmax(0,1fr)_20px] md:gap-2.5 md:py-4.5 md:text-lg [&::-webkit-details-marker]:hidden'>
									<span className='font-mono text-xs font-medium tracking-widest text-paper-muted group-open:text-paper-ink'>
										{LANDING_FAQ.itemPrefix}
										{index + 1}
									</span>
									<span>{faq.question}</span>
									<span
										aria-hidden='true'
										className='relative size-3.5 self-center'
									>
										<span className='absolute inset-x-0 top-1.5 h-0.5 rounded-xs bg-paper-ink' />
										<span className='absolute inset-x-0 top-1.5 h-0.5 rotate-90 rounded-xs bg-paper-ink transition-transform duration-200 group-open:rotate-0 motion-reduce:transition-none' />
									</span>
								</summary>
								<p className='max-w-[44em] pr-1 pb-4 pl-9.5 text-base leading-relaxed md:pr-7.5 md:pb-5.5 md:pl-12.5'>
									{faq.answer}
								</p>
							</details>
						))}
					</TornPaper>
				</div>
			</div>
		</SectionWrapper>
	)
}
