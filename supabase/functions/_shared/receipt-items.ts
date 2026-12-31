type ReceiptLine = {
	name: string
	quantity: number | null
	unit: string | null
	price: number | null
	productCode?: unknown
	lineType?: unknown
}

/** Extract printed rows first so the model cannot mistake a repeat for a duplicate scan. */
export const RECEIPT_LINE_ITEM_INSTRUCTIONS = `
PRODUCT ROWS AND REPEATS:
- Return one item object for every printed product or adjustment row, in top-to-bottom order. Keep repeated rows separate.
- Use the count or weight for that row only. Default to 1 unit when no quantity is printed. A package size in the product name is not a quantity.
- For product_code, copy the printed SKU, UPC or PLU as a string (including leading zeros), or use null if no code is printed. Keep the product code separate from the name.
- Set line_type to "purchase", "discount", "deposit", "return", or null when uncertain. Include adjustment rows separately and preserve the sign of their amount.
- Price is per unit of quantity. Prefer the explicit unit price or divide the row amount by the quantity when only the row amount is printed. For a single unit, use the printed amount. Use null if the price is unclear.
- Use a printed item count only as a check for omitted items, accounting for quantities and the retailer's counting convention. Never invent rows to match it.
`

/** Combine compatible purchases before saving, keeping adjustments and uncertain entries as printed. */
export function groupReceiptPurchases<T extends ReceiptLine>(lines: readonly T[]): T[] {
	const grouped: T[] = []
	const indexByPurchase = new Map<string, number>()

	for (const line of lines) {
		const name = line.name.trim().replace(/\s+/g, ' ').toLowerCase()
		const code = typeof line.productCode === 'string' ? line.productCode.trim().toUpperCase() : line.productCode
		const unit = line.unit?.trim().toLowerCase() || 'unit'
		const quantity = line.quantity ?? 1

		if (line.lineType !== 'purchase' || !name || name === 'unknown' ||
			(code !== null && (typeof code !== 'string' || !code)) ||
			line.price === null || !Number.isFinite(line.price) || line.price < 0 ||
			!Number.isFinite(quantity) || quantity <= 0) {
			grouped.push(line)
			continue
		}

		const key = JSON.stringify([name, code, unit, line.price])
		const index = indexByPurchase.get(key)
		if (index === undefined) {
			indexByPurchase.set(key, grouped.length)
			grouped.push(line)
		} else {
			const first = grouped[index]
			grouped[index] = { ...first, quantity: (first.quantity ?? 1) + quantity }
		}
	}

	return grouped
}
