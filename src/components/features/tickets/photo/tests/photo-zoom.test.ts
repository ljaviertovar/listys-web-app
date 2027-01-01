// Protects: receipt review remains usable for long receipts whose text is too small at the previous zoom limit.
import { describe, expect, it } from 'vitest'

import { fittedSize, MAX_ZOOM, MIN_ZOOM } from '../helpers/photo-zoom'

describe('receipt zoom', () => {
	it('can fill the available width for a long receipt while keeping the whole photo visible at fit', () => {
		const natural = { width: 600, height: 6000 }
		const room = { width: 390, height: 280 }
		const fit = fittedSize(natural, room, MIN_ZOOM, false)
		const enlarged = fittedSize(natural, room, MAX_ZOOM, false)

		expect(fit.boxHeight).toBeCloseTo(room.height)
		expect(enlarged.boxWidth).toBeCloseTo(room.width)
		expect(enlarged.height / enlarged.width).toBeCloseTo(natural.height / natural.width)
	})
})
