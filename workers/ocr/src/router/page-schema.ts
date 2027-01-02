// The only shape the worker accepts from a model. Zod drops every field it does not list, so anything a model returns
// beyond the prompt's contract (a card number, a name, a barcode) never reaches the consolidation or the database.

import { z } from 'zod'

import type { PageItem, PageReading } from '../../../../supabase/functions/_shared/receipt-consolidation.ts'
import { OCR_VALIDATION } from '../config.ts'

const amount = z.number().finite().nullable()

export const pageOutputSchema = z.object({
	not_a_receipt: z.boolean(),
	multiple_receipts: z.boolean(),
	items: z.array(
		z.object({
			name: z.string(),
			category: z.string().nullable(),
			quantity: z.number().nullable(),
			unit: z.string().nullable(),
			price: amount,
		}),
	),
	store_name: z.string().nullable(),
	purchase_date: z.string().nullable(),
	purchase_date_near_time_or_transaction: z.boolean(),
	purchase_date_order_ambiguous: z.boolean(),
	currency: z.string().nullable(),
	subtotal: amount,
	tax: amount,
	discounts: amount,
	total: amount,
	confidence: z.number(),
})

export type PageOutput = z.infer<typeof pageOutputSchema>

/**
 * Bounds the worker enforces after the answer arrives. They are not in the schema sent to Google: it rejects a schema with
 * array length limits or numeric ranges as too complex to serve ("too many states").
 */
export function isWithinBounds(output: PageOutput): boolean {
	return output.items.length <= OCR_VALIDATION.maxItemsPerTicket && output.confidence >= 0 && output.confidence <= 1
}

// A product name has no reason to hold a long run of digits. When one does, the model copied a barcode, a loyalty or an
// authorization number next to the name, which the prompt forbids and the person never needs.
const LONG_DIGIT_RUN = /\d[\d\s-]{6,}\d/g

function cleanName(name: string): string {
	return name.replace(LONG_DIGIT_RUN, ' ').replace(/\s+/g, ' ').trim()
}

function toItem(item: PageOutput['items'][number]): PageItem | null {
	const name = cleanName(item.name)
	if (!name) return null

	return {
		name,
		category: item.category?.trim() || 'other',
		quantity: item.quantity !== null && item.quantity > 0 ? item.quantity : 1,
		unit: item.unit?.trim() || 'unit',
		price: item.price,
	}
}

export function toPageReading(output: PageOutput): PageReading {
	return {
		notAReceipt: output.not_a_receipt,
		multipleReceipts: output.multiple_receipts,
		items: output.items.flatMap(item => toItem(item) ?? []),
		storeName: output.store_name,
		purchaseDate: output.purchase_date,
		purchaseDateNearTimeOrTransaction: output.purchase_date_near_time_or_transaction,
		purchaseDateOrderAmbiguous: output.purchase_date_order_ambiguous,
		currency: output.currency,
		subtotal: output.subtotal,
		tax: output.tax,
		discounts: output.discounts,
		total: output.total,
		confidence: output.confidence,
	}
}
