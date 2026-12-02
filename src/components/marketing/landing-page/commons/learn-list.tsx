export type LearnListEntry = {
	/** The one-character printed mark ("%", "∑", "#"). */
	mark: string
	title: string
	text: string
}

type LearnListProps = {
	entries: LearnListEntry[]
	testId: string
	/** External layout only (margins). */
	className?: string
}

/** A short printed list of what Listys keeps or works out, one ruled line per entry. */
export function LearnList({ entries, testId, className }: LearnListProps) {
	return (
		<ul
			data-testid={testId}
			className={className}
		>
			{entries.map(entry => (
				<li
					key={entry.title}
					className='grid grid-cols-[22px_minmax(0,1fr)] gap-x-2.5 gap-y-1 border-b-[1.5px] border-dashed border-paper-line py-3 md:grid-cols-[44px_minmax(0,1fr)] md:gap-x-3 md:py-4'
				>
					<span
						aria-hidden='true'
						className='pt-0.5 font-mono text-sm font-medium text-paper-ink md:text-xs'
					>
						{entry.mark}
					</span>
					<div>
						<b className='block text-base text-paper-ink'>{entry.title}</b>
						<span className='text-base leading-normal'>{entry.text}</span>
					</div>
				</li>
			))}
		</ul>
	)
}
