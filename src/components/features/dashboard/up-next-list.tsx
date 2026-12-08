import { Fragment } from 'react'
import Link from 'next/link'
import { ArrowRight01Icon, Attachment01Icon, Invoice01Icon, ShoppingCart02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'

import { Badge } from '@/components/ui/badge'
import { cn } from '@/utils'
import { RowIcon } from '@/components/commons'
import { DashboardSectionCard } from './dashboard-section-card'
import type { UpNextItem, UpNextKind } from './helpers/build-dashboard-model'

// The icon tone identifies the object; the title and detail communicate its current state.
const KINDS: Record<UpNextKind, { icon: IconSvgElement; tone: 'ocr' | 'success' | 'primary' }> = {
	'receipt-waiting': { icon: Invoice01Icon, tone: 'ocr' },
	'receipt-failed': { icon: Invoice01Icon, tone: 'ocr' },
	'trip-no-receipt': { icon: Attachment01Icon, tone: 'success' },
	'partner-shopping': { icon: ShoppingCart02Icon, tone: 'success' },
	'list-stale': { icon: ShoppingCart02Icon, tone: 'primary' },
}

interface Props {
	items: UpNextItem[]
}

/** Things the household can act on now. Every entry is derived from real receipts, lists and sessions; nothing is a tip. */
export function UpNextList({ items }: Props) {
	if (items.length === 0) return null

	return (
		<DashboardSectionCard
			testId='dashboard-up-next'
			title='Up Next'
			aside={<Badge variant='outline'>{items.length} to review</Badge>}
		>
			<ul className='flex flex-col'>
				{items.map((item, index) => {
					const kind = KINDS[item.kind]
					return (
						<Fragment key={item.id}>
							{index > 0 ? (
								<li
									aria-hidden='true'
									className='mr-3 ml-16 h-px bg-border'
								/>
							) : null}
							<li>
								<Link
									href={item.href}
									data-testid={`dashboard-up-next-${item.kind}`}
									className={cn(
										'flex min-h-16 items-center gap-3 rounded-2xl bg-muted/70 px-3 py-2.5 transition-colors duration-150 dark:bg-muted/50',
										'hover:bg-muted dark:hover:bg-muted',
										'focus-ring',
									)}
								>
									<RowIcon
										icon={kind.icon}
										tone={kind.tone}
										size='lg'
										emphasis='medium'
									/>
									<span className='flex min-w-0 flex-1 flex-col gap-1'>
										<span className='truncate text-sm leading-5 font-semibold text-foreground'>{item.title}</span>
										<span className='text-xs leading-4 text-muted-foreground'>{item.detail}</span>
									</span>
									<HugeiconsIcon
										icon={ArrowRight01Icon}
										strokeWidth={2}
										aria-hidden='true'
										className='size-4.5 shrink-0 text-muted-foreground'
									/>
								</Link>
							</li>
						</Fragment>
					)
				})}
			</ul>
		</DashboardSectionCard>
	)
}
