import { Button } from '@/components/ui/button'
import { LANDING_HEADER } from '@/data/constants'

/** The first keyboard stop of the marketing pages: visually hidden until focused, it jumps past the header to the content. */
export default function SkipLink() {
	return (
		<div
			data-testid='marketing-skip-link'
			className='fixed top-1.5 left-2 z-70 not-focus-within:sr-only'
		>
			<Button
				asChild
				size='xl'
			>
				<a href='#main-container'>{LANDING_HEADER.skip}</a>
			</Button>
		</div>
	)
}
