import { EntityLabel } from '@/components/commons'
import { ItemNote, ItemQuantityChip } from '@/components/features/list-items'
import { Checkbox } from '@/components/ui/checkbox'
import { Item } from '@/components/ui/item'

export type ListRowMockData = {
	quantity: number
	unit: string
	name: string
	/** What the user wrote on the item, drawn as the app's note line. */
	note?: string
	/** The usual store, drawn as the app's store label. */
	store?: string
	/** "also at No Frills". */
	alsoAt?: string
	/** Checked as running out, so the next trip takes it. */
	needed?: boolean
}

type ListRowMockProps = ListRowMockData & { testId: string }

/** A base-list row for the landing's product pictures: the pieces of the app's BaseListItemRow, without its menu and editing. */
export function ListRowMock({ quantity, unit, name, note, store, alsoAt, needed = false, testId }: ListRowMockProps) {
	return (
		<Item
			size='xs'
			className='min-h-14 items-start'
			data-testid={testId}
		>
			<span className='-mt-3 -mr-2 -ml-2.5 flex size-11 shrink-0 items-center justify-center'>
				<Checkbox
					size='lg'
					checked={needed}
					aria-label={`Add ${name} to next trip`}
				/>
			</span>
			<div className='flex min-w-0 flex-1 flex-col'>
				<div className='flex items-start gap-2'>
					<ItemQuantityChip
						quantity={quantity}
						unit={unit}
						testId={`${testId}-quantity`}
					/>
					<span className='line-clamp-2 min-w-0 flex-1 text-sm leading-5 font-semibold break-words'>{name}</span>
				</div>
				{note ? (
					<ItemNote
						className='mt-0.5'
						testId={`${testId}-note`}
					>
						{note}
					</ItemNote>
				) : null}
				{store ? (
					<span className='mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5'>
						<EntityLabel
							name={store}
							size='row'
							testId={`${testId}-store`}
						/>
						{alsoAt ? <span className='min-w-0 text-xs leading-4 break-words text-muted-foreground'>{alsoAt}</span> : null}
					</span>
				) : null}
			</div>
		</Item>
	)
}
