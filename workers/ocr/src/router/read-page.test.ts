// Protects: a page is read by the next model when one fails for a reason another can fix, never when the failure would repeat, and a receipt never keeps digits or fields the prompt forbids.
import { APICallError } from 'ai'
import { describe, expect, it } from 'vitest'

import { OCR_MODELS } from '../config.ts'
import { CircuitBreaker } from './circuit-breaker.ts'
import type { GenerateAnswer, ModelAnswer } from './google-model.ts'
import { pageOutputSchema } from './page-schema.ts'
import { createPageReader } from './read-page.ts'

const [primary, secondary] = OCR_MODELS
const input = { prompt: 'read', image: new Uint8Array([1]), mediaType: 'image/jpeg' }

const answer = (overrides: Partial<ModelAnswer['output']> = {}): ModelAnswer => ({
	output: {
		not_a_receipt: false,
		multiple_receipts: false,
		items: [{ name: 'Milk 2%', category: 'dairy', quantity: 1, unit: 'unit', price: 4 }],
		store_name: 'Metro',
		purchase_date: '2026-12-10',
		purchase_date_near_time_or_transaction: true,
		purchase_date_order_ambiguous: false,
		currency: 'CAD',
		subtotal: 4,
		tax: null,
		discounts: null,
		total: 4,
		confidence: 0.9,
		...overrides,
	},
	inputTokens: 2_000,
	outputTokens: 1_000,
})

const httpError = (statusCode: number) => new APICallError({ message: `HTTP ${statusCode}`, url: 'https://example.test', requestBodyValues: {}, statusCode })

describe('createPageReader', () => {
	it('reads the page with the next model when the first is rate limited, and prices only the answer it got', async () => {
		const calls: string[] = []
		const generate: GenerateAnswer = async call => {
			calls.push(call.model)
			if (call.model === primary.model) throw httpError(429)
			return answer()
		}

		const result = await createPageReader({ generate })(input)

		expect(calls).toEqual([primary.model, secondary.model])
		expect(result).toMatchObject({ ok: true, model: secondary.model })
		expect(result.attempts.map(attempt => attempt.outcome)).toEqual(['rate_limited', 'ok'])
		const expectedCost = (2_000 * secondary.priceUsdPerMTokIn + 1_000 * secondary.priceUsdPerMTokOut) / 1_000_000
		expect(result.attempts.reduce((sum, attempt) => sum + attempt.costUsd, 0)).toBeCloseTo(expectedCost, 10)
	})

	it('does not ask another model when the credentials are rejected', async () => {
		let calls = 0
		const generate: GenerateAnswer = async () => {
			calls++
			throw httpError(401)
		}

		const result = await createPageReader({ generate })(input)

		expect(calls).toBe(1)
		expect(result).toMatchObject({ ok: false, reason: 'fatal' })
	})

	it('stops asking models once the page budget is spent', async () => {
		let clock = 0
		let calls = 0
		const generate: GenerateAnswer = async () => {
			calls++
			clock += 40_000
			throw httpError(503)
		}

		const result = await createPageReader({ generate, now: () => clock, pageBudgetMs: 70_000 })(input)

		// 40 s after the first model, 30 s remain for the second; after it nothing remains.
		expect(calls).toBe(2)
		expect(result).toMatchObject({ ok: false, reason: 'budget_exhausted' })
	})

	it('skips a model whose circuit is open until the cooldown ends', async () => {
		let clock = 0
		const breaker = new CircuitBreaker({ failureThreshold: 2, cooldownMs: 60_000, now: () => clock })
		const calls: string[] = []
		const generate: GenerateAnswer = async call => {
			calls.push(call.model)
			if (call.model === primary.model) throw httpError(503)
			return answer()
		}
		const opened: string[] = []
		const readPage = createPageReader({ generate, breaker, now: () => clock, onCircuitOpen: model => opened.push(model) })

		await readPage(input)
		expect(opened).toEqual([])
		await readPage(input)
		// The second failure in a row opens it, and the worker reports it once.
		expect(opened).toEqual([primary.model])
		calls.length = 0
		const whileOpen = await readPage(input)
		clock += 61_000
		await readPage(input)

		expect(whileOpen.attempts[0]).toMatchObject({ model: primary.model, outcome: 'circuit_open' })
		expect(calls).toEqual([secondary.model, primary.model, secondary.model])
	})
})

describe('answers outside the bounds', () => {
	it('count as invalid output, are billed, and move on to the next model', async () => {
		const generate: GenerateAnswer = async call => (call.model === primary.model ? answer({ confidence: 7 }) : answer())

		const result = await createPageReader({ generate })(input)

		expect(result).toMatchObject({ ok: true, model: secondary.model })
		expect(result.attempts[0]).toMatchObject({ outcome: 'invalid_output', inputTokens: 2_000 })
		expect(result.attempts[0].costUsd).toBeGreaterThan(0)
	})
})

describe('pageOutputSchema', () => {
	it('drops fields the prompt never asks for', () => {
		const parsed = pageOutputSchema.parse({ ...answer().output, card_number: '4111 1111 1111 1111', customer_name: 'Ana' })

		expect(parsed).not.toHaveProperty('card_number')
		expect(parsed).not.toHaveProperty('customer_name')
	})
})
