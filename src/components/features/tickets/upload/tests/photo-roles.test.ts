// Protects: the order of the photos being the order of the receipt's pages (it decides which part each photo is read as), and the same photo never being added twice.
import { describe, expect, it } from 'vitest'

import { moveItem, photoFingerprint, photoRoleLabels } from '../helpers/photo-roles'
import { rejectionMessage, rejectionReason } from '../helpers/classify-photo'

describe('photoRoleLabels', () => {
	it('names each photo by its position: Full, Start and End, or Start, Middle and End', () => {
		expect(photoRoleLabels(1)).toEqual(['Full'])
		expect(photoRoleLabels(2)).toEqual(['Start', 'End'])
		expect(photoRoleLabels(3)).toEqual(['Start', 'Middle', 'End'])
		expect(photoRoleLabels(0)).toEqual([])
	})
})

describe('moveItem', () => {
	it('moves the last photo to the front, so it becomes Start and the others shift', () => {
		const photos = ['a', 'b', 'c']
		const moved = moveItem(photos, 2, 0)

		expect(moved).toEqual(['c', 'a', 'b'])
		expect(photos).toEqual(['a', 'b', 'c'])
		expect(photoRoleLabels(moved.length).map((role, index) => `${moved[index]}:${role}`)).toEqual(['c:Start', 'a:Middle', 'b:End'])
	})

	it('leaves the order alone for a move outside the list', () => {
		expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b'])
		expect(moveItem(['a', 'b'], 1, 2)).toEqual(['a', 'b'])
	})
})

describe('photoFingerprint', () => {
	it('is the same for the same bytes under another name, and different for another photo', async () => {
		const one = new File([new Uint8Array([1, 2, 3])], 'one.jpg')
		const copy = new File([new Uint8Array([1, 2, 3])], 'IMG_0001 (1).jpg')
		const other = new File([new Uint8Array([1, 2, 4])], 'two.jpg')

		expect(await photoFingerprint(one)).toBe(await photoFingerprint(copy))
		expect(await photoFingerprint(one)).not.toBe(await photoFingerprint(other))
	})
})

describe('a refused duplicate', () => {
	it('says the photo is already in the receipt and what to do', () => {
		expect(rejectionReason('duplicate')).toBe('Already in this receipt')
		expect(rejectionMessage('a.jpg', 'duplicate')).toEqual({ title: 'a.jpg is already in this receipt', hint: expect.stringContaining('different part') })
	})
})
