'use client'

import type { ComponentProps } from 'react'

import { AddItemSheet } from '@/components/features/list-items'

import { useIsEditingBaseListItem } from './base-list-editing-context'

type BaseListAddItemButtonProps = Omit<ComponentProps<typeof AddItemSheet>, 'target'> & { baseListId: string }

/**
 * "Add Item" on a list screen. While a row's edit form is open, that form is the active region and its "Save Changes" the
 * one primary action, so the button stays in place but disabled: no second flow starts over unsaved changes.
 */
export function BaseListAddItemButton({ baseListId, disabled, ...props }: BaseListAddItemButtonProps) {
	const isEditingItem = useIsEditingBaseListItem()
	return (
		<AddItemSheet
			target={{ context: 'base-list', baseListId }}
			{...props}
			disabled={disabled || isEditingItem}
		/>
	)
}
