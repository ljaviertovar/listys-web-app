import type { ComponentProps, ReactNode, Ref } from 'react'

import { LogoMark } from '@/components/commons/logo'
import { cn } from '@/utils'

interface SystemPageProps extends Omit<ComponentProps<'div'>, 'title'> {
	testId: string
	/** The page owns the whole viewport and shows the Listys lockup; inside the app the top bar already shows the mark. */
	fullScreen?: boolean
	paper: ReactNode
	/** A short label in the paper's mono above the title, toned like the paper's badge, for a state that needs naming. */
	eyebrow?: { label: string; tone: 'error' | 'warning' | 'info' }
	title?: ReactNode
	/** A page owns its h1; a state shown inside a page that already has one uses an h2. */
	headingLevel?: 1 | 2
	titleId?: string
	titleRef?: Ref<HTMLHeadingElement>
	description?: ReactNode
	actions?: ReactNode
	/** Classes of the group under the ground, for the delayed reveal of the loading screen. */
	contentClassName?: string
}

/**
 * The page behind loading, error and not found: the page ground, the lockup, the receipt paper that tells which of the three
 * it is, then an optional title, line and actions. The three share it so a system page always looks like the same receipt.
 */
export function SystemPage({
	testId,
	fullScreen = false,
	paper,
	eyebrow,
	title,
	headingLevel = 1,
	titleId,
	titleRef,
	description,
	actions,
	contentClassName,
	className,
	children,
	...rest
}: SystemPageProps) {
	const Heading = headingLevel === 1 ? 'h1' : 'h2'
	return (
		<div
			data-testid={testId}
			{...rest}
			className={cn(
				'flex items-center justify-center px-4 py-8',
				fullScreen ? 'min-h-dvh bg-paper dark:bg-sidebar' : 'min-h-full',
				className,
			)}
		>
			<div className={cn('flex w-full max-w-sm flex-col items-center text-center', contentClassName)}>
				{fullScreen ? (
					<div
						data-testid={`${testId}-lockup`}
						className='flex flex-col items-center gap-3'
					>
						<LogoMark className='size-10' />
						<span className='font-brand text-xl leading-7 font-semibold tracking-tight'>Listys</span>
					</div>
				) : null}
				<div className={cn(fullScreen && 'mt-5.5')}>{paper}</div>
				{eyebrow ? (
					<p
						data-testid={`${testId}-eyebrow`}
						className={cn(
							'mt-8 font-mono text-[11px] leading-4 font-medium tracking-[0.1em] uppercase',
							eyebrow.tone === 'error' ? 'text-feedback-error' : eyebrow.tone === 'warning' ? 'text-feedback-warning' : 'text-feedback-info',
						)}
					>
						{eyebrow.label}
					</p>
				) : null}
				{title ? (
					<Heading
						id={titleId}
						ref={titleRef}
						tabIndex={titleRef ? -1 : undefined}
						className={cn(
							'text-2xl leading-8 font-bold tracking-tight text-paper-ink outline-none dark:text-foreground',
							eyebrow ? 'mt-1.5' : 'mt-8',
						)}
					>
						{title}
					</Heading>
				) : null}
				{description ? <p className='mt-2 max-w-75 text-base text-paper-text dark:text-muted-foreground'>{description}</p> : null}
				{actions ? <div className='mt-6 flex w-full flex-col gap-3'>{actions}</div> : null}
				{children}
			</div>
		</div>
	)
}
