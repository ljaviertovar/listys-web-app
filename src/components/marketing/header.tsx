'use client'

import Link from 'next/link'

import { AuthButtons } from '@/components/features/auth'
// The commons barrel, not the landing barrel: this client header must not pull every section into the client bundle.
import { Brand, ButtonLink, Shell } from './landing-page/commons'

import { LANDING_CTA, LANDING_HEADER, MARKETING_SECTION_LINKS } from '@/data/constants'
import { useScrollPosition } from '@/hooks'
import { cn } from '@/utils'

/** The paper header: brand, the section links in the receipt's mono voice, then sign in and the call to action. Solid once scrolled. */
export default function Header() {
	const scrollPosition = useScrollPosition()
	const scrolled = scrollPosition > 18

	return (
		<header
			data-testid='marketing-header'
			className={cn(
				'sticky top-0 z-60 border-b border-transparent transition-colors duration-200',
				scrolled && 'border-paper-line bg-paper/92 backdrop-blur-md',
			)}
		>
			<Shell className='flex min-h-14 flex-wrap items-center gap-x-2 gap-y-2 px-4 py-1.5 md:h-17 md:flex-nowrap md:gap-x-5.5 md:px-8 md:py-0'>
				<Brand />
				<nav
					aria-label={LANDING_HEADER.navLabel}
					className='hidden gap-2 min-[66.25rem]:flex'
				>
					{MARKETING_SECTION_LINKS.map(link => (
						<Link
							key={link.href}
							href={link.href}
							className='flex min-h-11 items-center rounded-lg px-2.5 whitespace-nowrap font-mono text-xs tracking-widest text-paper-text uppercase transition-colors hover:text-primary'
						>
							{link.label}
						</Link>
					))}
				</nav>
				<div className='ml-auto flex max-w-full items-center'>
					<AuthButtons
						signedOut={
							<div className='flex flex-wrap items-center justify-end gap-2 md:flex-nowrap md:gap-3'>
								<Link
									href='/auth/signin'
									data-testid='marketing-header-sign-in'
									className='flex min-h-11 items-center rounded-md px-1 text-sm whitespace-nowrap font-semibold text-paper-ink hover:text-primary md:px-2.5 md:text-base'
								>
									{LANDING_HEADER.signIn}
								</Link>
								{/* The phone takes the 44px header-link size and the short label, so the row fits at 320px. */}
								<ButtonLink
									href={LANDING_CTA.href}
									size='touch'
									testId='marketing-header-sign-up'
									className='md:hidden'
								>
									{LANDING_CTA.shortLabel}
								</ButtonLink>
								<ButtonLink
									href={LANDING_CTA.href}
									size='xl'
									testId='marketing-header-sign-up-wide'
									className='hidden md:inline-flex'
								>
									{LANDING_CTA.label}
								</ButtonLink>
							</div>
						}
					/>
				</div>
			</Shell>
		</header>
	)
}
