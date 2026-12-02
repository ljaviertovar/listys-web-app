import Link from 'next/link'

import { Perforation } from '@/components/commons/perforation'
import { Brand, MonoLabel, Shell } from './landing-page'

import { LANDING_FOOTER, MARKETING_SECTION_LINKS } from '@/data/constants'

const LINK =
	'flex min-h-11 items-center rounded-lg font-mono text-xs tracking-widest text-night-text uppercase transition-colors hover:text-white'

/** The dark foot of the receipt: brand and tagline, two link columns, then the barcode and the printed sign-off. */
export default function Footer() {
	return (
		<footer
			data-testid='marketing-footer'
			className='bg-night pt-3 pb-10 text-night-muted md:pb-8.5'
		>
			<Shell testId='marketing-footer-perforation'>
				<Perforation tone='night' />
			</Shell>
			<Shell
				testId='marketing-footer-shell'
				className='grid gap-x-10 gap-y-8 pt-8 md:grid-cols-12 md:pt-12'
			>
				<div
					data-testid='marketing-footer-brand'
					className='md:col-span-6 lg:col-span-5'
				>
					<Brand tone='on-dark' />
					<p className='mt-4 max-w-[22ch] font-brand text-2xl leading-tight font-semibold tracking-tight text-night-text md:text-3xl'>
						{LANDING_FOOTER.tagline}
					</p>
					<div
						aria-hidden='true'
						className='mt-8 flex flex-col gap-2'
					>
						<MonoLabel
							tone='on-dark-muted'
							size='sm'
						>
							{LANDING_FOOTER.thanks}
						</MonoLabel>
						<div className='receipt-barcode h-7.5 w-48 text-night-line' />
					</div>
				</div>

				<div className='grid grid-cols-2 gap-x-6 md:col-span-6 lg:col-span-6 lg:col-start-7'>
					<FooterLinks
						testId='marketing-footer-sections'
						title={LANDING_FOOTER.sectionsTitle}
						label={LANDING_FOOTER.navLabel}
						links={MARKETING_SECTION_LINKS}
					/>
					<FooterLinks
						testId='marketing-footer-legal'
						title={LANDING_FOOTER.legalLabel}
						label={LANDING_FOOTER.legalLabel}
						links={LANDING_FOOTER.legal}
					/>
				</div>

				<div
					data-testid='marketing-footer-signoff'
					className='flex flex-col border-t border-dashed border-night-line pt-3 md:col-span-12 md:flex-row md:items-center md:justify-between'
				>
					<p className='flex flex-col font-mono text-xs leading-relaxed md:contents'>
						<span>© {new Date().getFullYear()} Listys</span>
						<span className='flex min-h-11 items-center'>
							{LANDING_FOOTER.builtBy}&nbsp;
							<a
								href={LANDING_FOOTER.author.href}
								target='_blank'
								rel='noopener noreferrer'
								className='inline-flex min-h-11 items-center text-night-text underline underline-offset-4 transition-colors hover:text-white'
							>
								{LANDING_FOOTER.author.label}
							</a>
						</span>
					</p>
				</div>
			</Shell>
		</footer>
	)
}

type FooterLinksProps = {
	testId: string
	title: string
	label: string
	links: readonly { label: string; href: string }[]
}

/** One printed column: a mono head over its links, a landmark of its own. */
function FooterLinks({ testId, title, label, links }: FooterLinksProps) {
	return (
		<nav
			aria-label={label}
			data-testid={testId}
		>
			<MonoLabel
				tone='on-dark-muted'
				size='sm'
				as='p'
				className='mb-2 border-b border-dashed border-night-line pb-2'
			>
				{title}
			</MonoLabel>
			<ul className='flex flex-col gap-2'>
				{links.map(link => (
					<li key={link.href}>
						<Link
							href={link.href}
							className={LINK}
						>
							{link.label}
						</Link>
					</li>
				))}
			</ul>
		</nav>
	)
}
