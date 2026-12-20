'use client'

import { HugeiconsIcon } from '@hugeicons/react'
import { PlusSignIcon } from '@hugeicons/core-free-icons'

import { Button, type ButtonProps } from '@/components/ui/button'

import { useIsEditingBaseListItem } from './base-list-editing-context'

type BaseListAddItemButtonProps = ButtonProps & { isLocked?: boolean }

/**
 * "Add Item" on a list screen. While a row's edit form is open, that form is the active region and its "Save Changes" the
 * one primary action, so the button stays in place but disabled: no second flow starts over unsaved changes.
 */
export function BaseListAddItemButton({ children = 'Add Item', isLocked = false, disabled, ...props }: BaseListAddItemButtonProps) {
	const isEditingItem = useIsEditingBaseListItem()
	return (
		<Button type='button' aria-haspopup='dialog' variant='outline' size='lg' {...props} disabled={isLocked || disabled || isEditingItem} data-testid='add-item-button-base-list'>
			<HugeiconsIcon icon={PlusSignIcon} strokeWidth={1.8} aria-hidden='true' className='size-4.5' />
			{children}
		</Button>
	)
}
