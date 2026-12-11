import { PageHeader } from '@/components/app'

import { CreateBaseListDialog } from './create-base-list-dialog'

interface BaseListsPageHeaderProps {
	/** Left out while the lists load, so the header renders without a count. */
	count?: number
}

export function BaseListsPageHeader({ count }: BaseListsPageHeaderProps) {
	return (
		<PageHeader
			title='Lists'
			entity='list'
			desc='All your lists in one place. Start with the things you always buy.'
			back={{ href: '/dashboard', label: 'Back to Dashboard' }}
			aside={<CreateBaseListDialog size='lg' />}
			count={count === undefined ? undefined : { value: count, one: 'list', many: 'lists' }}
			testId='base-lists-page-header'
		/>
	)
}
