import { LEGAL_UPDATED_LABEL, type LegalDocument } from '@/data/constants'

import { MonoLabel, Shell } from './landing-page/commons'

type LegalPageProps = {
	document: LegalDocument
}

/** A Privacy or Terms page: the title, the date it was last updated and its sections, in one readable column on the paper. */
export default function LegalPage({ document }: LegalPageProps) {
	return (
		<section
			data-testid={`legal-page-${document.path.slice(1)}`}
			className='py-13 md:py-22'
		>
			<Shell>
				<article className='mx-auto max-w-2xl'>
					<MonoLabel as='p'>
						{LEGAL_UPDATED_LABEL} · {document.updated}
					</MonoLabel>
					<h1 className='mt-3 text-4xl leading-tight font-extrabold tracking-tight text-balance text-paper-ink md:text-5xl'>
						{document.title}
					</h1>
					<p className='mt-4 text-lg leading-relaxed text-pretty'>{document.intro}</p>
					{document.sections.map(section => (
						<section
							key={section.title}
							className='mt-10 border-t-[1.5px] border-dashed border-paper-line pt-6'
						>
							<h2 className='text-xl font-bold tracking-tight text-paper-ink'>{section.title}</h2>
							{section.paragraphs?.map(paragraph => (
								<p
									key={paragraph}
									className='mt-3 text-base leading-relaxed text-pretty'
								>
									{paragraph}
								</p>
							))}
							{section.items ? (
								<ul className='mt-3 list-disc space-y-2 pl-5 text-base leading-relaxed marker:text-paper-muted'>
									{section.items.map(item => (
										<li key={item}>{item}</li>
									))}
								</ul>
							) : null}
						</section>
					))}
				</article>
			</Shell>
		</section>
	)
}
