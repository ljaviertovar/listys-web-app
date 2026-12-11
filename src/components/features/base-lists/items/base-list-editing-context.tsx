'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

type BaseListEditingValue = { isEditingItem: boolean; beginItemEdit: () => () => void }
const BaseListEditingContext = createContext<BaseListEditingValue | null>(null)

/** Knows when a row of the list is in its edit form, so the list's own actions step back while it is open. */
export function BaseListEditingProvider({ children }: { children: ReactNode }) {
	const [openEdits, setOpenEdits] = useState(0)
	const beginItemEdit = useCallback(() => {
		setOpenEdits(count => count + 1)
		return () => setOpenEdits(count => Math.max(0, count - 1))
	}, [])
	const value = useMemo(() => ({ isEditingItem: openEdits > 0, beginItemEdit }), [openEdits, beginItemEdit])
	return <BaseListEditingContext.Provider value={value}>{children}</BaseListEditingContext.Provider>
}

/** True while any row of the list shows its edit form. False outside a provider. */
export const useIsEditingBaseListItem = () => useContext(BaseListEditingContext)?.isEditingItem ?? false

/** A row reports its edit form while it is open; closing or unmounting the row ends the report. */
export function useReportBaseListItemEditing(editing: boolean) {
	const beginItemEdit = useContext(BaseListEditingContext)?.beginItemEdit
	useEffect(() => {
		if (!editing || !beginItemEdit) return
		return beginItemEdit()
	}, [editing, beginItemEdit])
}
