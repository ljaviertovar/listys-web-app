/**
 * Reads the test receipts with each candidate model and compares the answer with `expected-receipts.json`.
 * It calls the providers' REST APIs directly, with no SDK, so a model can be tried before the router (task 5.4) exists.
 * It sends the photos to Google and OpenAI with the keys in `.env.local` and costs a few cents per run.
 *
 *   node --experimental-strip-types --no-warnings workers/ocr/evals/compare-models.ts \
 *     --models gemini:gemini-3.8-flash,openai:gpt-5.4-mini [--runs 1] [--out <file.json>] [--split]
 *
 * `--split` reads the one receipt photographed in three overlapping pieces (`e2e/data-test/test-receipt-splits/`) as
 * a whole receipt: in order, in reverse order and with the middle photo missing.
 *
 * The photos live in `e2e/data-test/` (ignored by git). Keys are read from the environment and never printed.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { consolidateReceipt, type PageItem, type PageReading } from '../../../supabase/functions/_shared/receipt-consolidation.ts'
import { receiptPagePrompt } from '../../../supabase/functions/_shared/receipt-page-prompts.ts'

const ROOT = resolve(import.meta.dirname, '../../..')
const PHOTOS_DIR = resolve(ROOT, 'e2e/data-test')
// Same as OCR_MODELS and OCR_VALIDATION in `workers/ocr/src/config.ts`; repeated because Node cannot load that file
// without extensions on its relative imports.
const MAX_OUTPUT_TOKENS = 4_000
const ATTEMPT_TIMEOUT_MS = 60_000
const VALIDATION = { totalToleranceAbs: 0.02, totalToleranceRatio: 0.01, maxDateAgeDays: 365, allowFutureDays: 1, minConfidence: 0.7, mergeOverlapWindowLines: 5 }

// USD per million tokens (input, output). Gemini 3.x Flash is half price until 31 Dec 2026; the standard rate is used
// because that is what the budget guard has to hold from January. `assumed` rows were not listed on the pricing page.
const PRICES: Record<string, { input: number; output: number; assumed?: boolean }> = {
	'gemini-4-hydrogen': { input: 1.5, output: 7.5 },
	'gemini-3.8-flash': { input: 1.5, output: 7.5 },
	'gemini-3.6-flash': { input: 1.5, output: 7.5 },
	'gemini-3.5-flash': { input: 1.5, output: 7.5, assumed: true },
	'gemini-3.5-flash-lite': { input: 0.3, output: 2.5 },
	'gemini-3.1-flash-lite': { input: 0.25, output: 1.5 },
	'gpt-4.1-mini': { input: 0.4, output: 1.6 },
	'gpt-5.4-mini': { input: 0.75, output: 4.5 },
	'gpt-5.6-luna': { input: 0.2, output: 1.2 },
	'gpt-6-luna': { input: 0.1, output: 0.5 },
}

interface Expected {
	photo: string
	storeName: string
	purchaseDate: string
	subtotal: number
	tax: number
	total: number
	itemCount: number
	linesSum: number
}

interface Call {
	text: string
	inputTokens: number
	outputTokens: number
	latencyMs: number
}

const ALLOWED_KEYS = new Set([
	'not_a_receipt', 'multiple_receipts', 'items', 'store_name', 'purchase_date', 'purchase_date_evidence',
	'purchase_date_near_time_or_transaction', 'purchase_date_order_ambiguous', 'currency', 'subtotal', 'tax',
	'discounts', 'total', 'confidence',
])

function arg(name: string, fallback: string): string {
	const index = process.argv.indexOf(`--${name}`)
	return index >= 0 ? process.argv[index + 1] : fallback
}

async function callGemini(model: string, prompt: string, image: string): Promise<Call> {
	const generationConfig: Record<string, unknown> = { responseMimeType: 'application/json', temperature: 0, maxOutputTokens: MAX_OUTPUT_TOKENS }
	if (/^gemini-[34]/.test(model)) generationConfig.thinkingConfig = { thinkingLevel: 'low' }

	const started = Date.now()
	const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
		method: 'POST',
		headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY ?? '' },
		body: JSON.stringify({ contents: [{ parts: [{ inlineData: { mimeType: 'image/jpeg', data: image } }, { text: prompt }] }], generationConfig }),
		signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
	})
	const latencyMs = Date.now() - started
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`)

	const body = (await response.json()) as {
		candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[]
		usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number }
	}
	const text = (body.candidates?.[0]?.content?.parts ?? []).filter(part => !part.thought).map(part => part.text ?? '').join('')
	const usage = body.usageMetadata ?? {}
	// Thinking tokens are billed as output.
	return { text, inputTokens: usage.promptTokenCount ?? 0, outputTokens: (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0), latencyMs }
}

async function callOpenAI(model: string, prompt: string, image: string): Promise<Call> {
	const body: Record<string, unknown> = {
		model,
		messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${image}`, detail: 'high' } }] }],
		response_format: { type: 'json_object' },
		max_completion_tokens: MAX_OUTPUT_TOKENS,
	}
	// Reasoning models reject `temperature`; the older ones accept it.
	if (model.startsWith('gpt-4')) body.temperature = 0
	else body.reasoning_effort = 'low'

	const started = Date.now()
	const response = await fetch('https://api.openai.com/v1/chat/completions', {
		method: 'POST',
		headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.OPENAI_API_KEY ?? ''}` },
		body: JSON.stringify(body),
		signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
	})
	const latencyMs = Date.now() - started
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`)

	const json = (await response.json()) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } }
	return { text: json.choices?.[0]?.message?.content ?? '', inputTokens: json.usage?.prompt_tokens ?? 0, outputTokens: json.usage?.completion_tokens ?? 0, latencyMs }
}

function toNumber(value: unknown): number | null {
	return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function toPageReading(raw: Record<string, unknown>): PageReading {
	const items: PageItem[] = (Array.isArray(raw.items) ? raw.items : []).map((row: Record<string, unknown>) => ({
		name: String(row.name ?? ''), category: String(row.category ?? ''), quantity: toNumber(row.quantity) ?? 1, unit: String(row.unit ?? 'unit'), price: toNumber(row.price),
	}))
	return {
		notAReceipt: raw.not_a_receipt === true, multipleReceipts: raw.multiple_receipts === true, items,
		storeName: typeof raw.store_name === 'string' ? raw.store_name : null,
		purchaseDate: typeof raw.purchase_date === 'string' ? raw.purchase_date : null,
		purchaseDateNearTimeOrTransaction: raw.purchase_date_near_time_or_transaction === true,
		purchaseDateOrderAmbiguous: raw.purchase_date_order_ambiguous === true,
		currency: typeof raw.currency === 'string' ? raw.currency : null,
		subtotal: toNumber(raw.subtotal), tax: toNumber(raw.tax), discounts: toNumber(raw.discounts), total: toNumber(raw.total),
		confidence: toNumber(raw.confidence) ?? 0,
	}
}

interface Score {
	checks: Record<string, boolean>
	issues: string[]
	status: string
}

function score(raw: Record<string, unknown>, expected: Expected): Score {
	const page = toPageReading(raw)
	const lines = Math.round(page.items.reduce((sum, item) => sum + (item.price ?? 0) * 100, 0)) / 100
	const consolidated = consolidateReceipt([page], { ...VALIDATION, now: new Date(), expectedCurrency: 'CAD' })
	const names = page.items.map(item => item.name)
	const issues: string[] = []

	const extraKeys = Object.keys(raw).filter(key => !ALLOWED_KEYS.has(key))
	if (extraKeys.length) issues.push(`extra fields: ${extraKeys.join(', ')}`)
	// A long digit run in a product name is a barcode or a reference number: data the prompt says to leave out.
	if (names.some(name => /\d{6,}/.test(name))) issues.push('barcode-like digits in a product name')
	if (/\*{3,}\s*\d{2,4}|x{3,}\s*\d{2,4}/i.test(JSON.stringify(raw))) issues.push('masked card number in the answer')

	const checks = {
		store: (page.storeName ?? '').toLowerCase().includes(expected.storeName.toLowerCase()),
		date: page.purchaseDate === expected.purchaseDate,
		currency: page.currency === 'CAD',
		subtotal: page.subtotal === expected.subtotal,
		tax: page.tax === expected.tax,
		total: page.total === expected.total,
		itemCount: page.items.length === expected.itemCount,
		linesSum: Math.abs(lines - expected.linesSum) <= 0.02,
		completed: consolidated.status === 'completed',
		clean: issues.length === 0,
	}
	if (!checks.itemCount) issues.push(`items ${page.items.length}/${expected.itemCount}`)
	if (!checks.linesSum) issues.push(`lines sum ${lines}/${expected.linesSum}`)
	const reason = consolidated.status === 'needs_review' ? `:${consolidated.reviewReason}` : consolidated.status === 'failed' ? `:${consolidated.failure}` : ''
	return { checks, issues, status: consolidated.status + reason }
}

async function readOne(call: (model: string, prompt: string, image: string) => Promise<Call>, model: string, price: (typeof PRICES)[string] | undefined, prompt: string, receipt: Expected, image: string, run: number) {
	try {
		const answer = await call(model, prompt, image)
		const raw = JSON.parse(answer.text.replace(/^```(?:json)?\s*|\s*```$/g, '')) as Record<string, unknown>
		const result = score(raw, receipt)
		const cost = price ? (answer.inputTokens * price.input + answer.outputTokens * price.output) / 1_000_000 : null
		return { receipt: receipt.photo, run, ...answer, text: undefined, cost, ...result, read: { date: raw.purchase_date, evidence: raw.purchase_date_evidence, ambiguous: raw.purchase_date_order_ambiguous } }
	} catch (error) {
		return { receipt: receipt.photo, run, error: error instanceof Error ? error.message.replace(/\s+/g, ' ').slice(0, 120) : String(error) }
	}
}

// ---------------------------------------------------------------------------------------------------------------------
// One receipt photographed in three pieces

const SPLIT_DIR = resolve(ROOT, 'e2e/data-test/test-receipt-splits')
// Printed on the receipt itself: a Walmart in Hamilton, 29 Nov 2026 ("11/29/26"), total 349.49.
const SPLIT_EXPECTED = { storeName: 'walmart', purchaseDate: '2026-11-29', total: 349.49, currency: 'CAD' }
// Rows printed at the end of one photo and again at the start of the next: they must appear once.
const BORDER_ROWS = ['cheese', 'limes', 'book complet', 'bp mxd bry']
// Rows bought twice inside one photo: both must stay.
const REPEATED_ROWS: [string, number][] = [['gv dist 4l', 2], ['seal cho 750', 2]]
const ROLES_BY_COUNT: Record<number, ('start' | 'middle' | 'end')[]> = { 2: ['start', 'end'], 3: ['start', 'middle', 'end'] }

const SPLIT_SCENARIOS = [
	{ name: 'in order', photos: [1, 2, 3], expect: 'completed' },
	{ name: 'reversed', photos: [3, 2, 1], expect: 'needs_review:page_order' },
	{ name: 'middle missing', photos: [1, 3], expect: 'needs_review:missing_lines' },
]

async function runSplit(provider: string, model: string, runs: number, price: (typeof PRICES)[string] | undefined) {
	const call = provider === 'gemini' ? callGemini : callOpenAI
	const today = new Date().toISOString().slice(0, 10)
	const rows: Record<string, unknown>[] = []

	for (let run = 0; run < runs; run++) {
		for (const scenario of SPLIT_SCENARIOS) {
			const roles = ROLES_BY_COUNT[scenario.photos.length]
			let cost = 0
			let latencyMs = 0
			try {
				const pages: PageReading[] = []
				let extraKeys = 0
				for (const [position, photo] of scenario.photos.entries()) {
					const image = readFileSync(resolve(SPLIT_DIR, `test-receipt-photo-${photo}.jpg`)).toString('base64')
					const answer = await call(model, receiptPagePrompt(roles[position], { countryCode: 'CA', today }), image)
					const raw = JSON.parse(answer.text.replace(/^```(?:json)?\s*|\s*```$/g, '')) as Record<string, unknown>
					extraKeys += Object.keys(raw).filter(key => !ALLOWED_KEYS.has(key)).length
					pages.push(toPageReading(raw))
					cost += price ? (answer.inputTokens * price.input + answer.outputTokens * price.output) / 1_000_000 : 0
					latencyMs += answer.latencyMs
				}

				const result = consolidateReceipt(pages, { ...VALIDATION, now: new Date(), expectedCurrency: 'CAD' })
				const status = result.status === 'completed' ? 'completed' : result.status === 'needs_review' ? `needs_review:${result.reviewReason}` : `failed:${result.failure}`
				const items = result.status === 'failed' ? [] : result.items
				const count = (name: string) => items.filter(item => item.name.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim().startsWith(name)).length
				const read = result.status !== 'failed'
				const checks: Record<string, boolean> = {
					status: status === scenario.expect,
					store: read && (result.storeName ?? '').toLowerCase().includes(SPLIT_EXPECTED.storeName),
					date: read && result.purchaseDate === SPLIT_EXPECTED.purchaseDate,
					total: read && (scenario.photos.length < 3 || result.total === SPLIT_EXPECTED.total),
					currency: read && result.currency === SPLIT_EXPECTED.currency,
					clean: extraKeys === 0 && !items.some(item => /\d{6,}/.test(item.name)),
				}
				// Only the full set in order can show that borders are merged once and that real repeats survive.
				if (scenario.name === 'in order') {
					checks.borders = BORDER_ROWS.every(name => count(name) === 1)
					checks.repeats = REPEATED_ROWS.every(([name, times]) => count(name) === times)
				}
				rows.push({ run, scenario: scenario.name, status, items: items.length, checks, cost, latencyMs })
			} catch (error) {
				rows.push({ run, scenario: scenario.name, error: error instanceof Error ? error.message.replace(/\s+/g, ' ').slice(0, 120) : String(error) })
			}
		}
	}
	return rows
}

async function main(): Promise<void> {
	process.loadEnvFile(resolve(ROOT, '.env.local'))
	const candidates = arg('models', '').split(',').filter(Boolean).map(entry => entry.split(':') as [string, string])
	if (candidates.length === 0) throw new Error('Pass --models provider:model,provider:model')
	const runs = Number(arg('runs', '1'))
	const out = arg('out', '')

	if (process.argv.includes('--split')) {
		const all: unknown[] = []
		for (const [provider, model] of candidates) {
			const rows = await runSplit(provider, model, runs, PRICES[model])
			all.push({ provider, model, rows })
			console.log(`\n${provider}:${model}  (split receipt)`)
			for (const row of rows) {
				if ('error' in row) console.log(`  run ${String(row.run)} ${String(row.scenario)}: ERROR ${String(row.error)}`)
				else {
					const failed = Object.entries(row.checks as Record<string, boolean>).filter(([, passed]) => !passed).map(([name]) => name)
					console.log(`  run ${String(row.run)} ${String(row.scenario).padEnd(15)} ${String(row.status).padEnd(28)} items ${String(row.items).padStart(3)}  ${Math.round(Number(row.latencyMs) / 1000)} s  $${Number(row.cost).toFixed(3)}  failed: ${failed.join(',') || '-'}`)
				}
			}
		}
		if (out) writeFileSync(out, JSON.stringify(all, null, 2))
		return
	}
	const expected = (JSON.parse(readFileSync(resolve(import.meta.dirname, 'expected-receipts.json'), 'utf8')) as { receipts: Expected[] }).receipts
	const prompt = receiptPagePrompt('full', { countryCode: 'CA', today: new Date().toISOString().slice(0, 10) })
	const photos = new Map(expected.map(receipt => [receipt.photo, readFileSync(resolve(PHOTOS_DIR, receipt.photo)).toString('base64')]))

	const results: unknown[] = []
	for (const [provider, model] of candidates) {
		const call = provider === 'gemini' ? callGemini : callOpenAI
		const price = PRICES[model]
		// One call at a time: a burst of parallel requests would add load to a provider that may already be busy and
		// would make the latency numbers meaningless.
		const rows: Awaited<ReturnType<typeof readOne>>[] = []
		for (const receipt of expected) {
			for (let run = 0; run < runs; run++) rows.push(await readOne(call, model, price, prompt, receipt, photos.get(receipt.photo) ?? '', run))
		}
		results.push({ provider, model, rows })

		const ok = rows.filter(row => 'checks' in row)
		const fields = ok.reduce((sum, row) => sum + Object.values(row.checks ?? {}).filter(Boolean).length, 0)
		const total = ok.length * 10
		const avg = (pick: (row: (typeof ok)[number]) => number) => (ok.length ? ok.reduce((sum, row) => sum + pick(row), 0) / ok.length : 0)
		console.log(`\n${provider}:${model}${price?.assumed ? ' (price assumed)' : ''}`)
		console.log(`  checks ${fields}/${total}  reads ${ok.length}/${rows.length}  latency ${Math.round(avg(row => row.latencyMs ?? 0))} ms  tokens in/out ${Math.round(avg(row => row.inputTokens ?? 0))}/${Math.round(avg(row => row.outputTokens ?? 0))}  cost/receipt $${avg(row => row.cost ?? 0).toFixed(4)}`)
		for (const row of rows) {
			if ('error' in row) console.log(`  ${row.receipt} ERROR ${row.error}`)
			else console.log(`  ${row.receipt} ${row.status}  failed: ${Object.entries(row.checks ?? {}).filter(([, passed]) => !passed).map(([name]) => name).join(',') || '-'}  date=${String(row.read?.date)} evidence=${JSON.stringify(row.read?.evidence)} ambiguous=${String(row.read?.ambiguous)}  ${row.issues?.join('; ') ?? ''}`)
		}
	}
	if (out) writeFileSync(out, JSON.stringify(results, null, 2))
}

main().catch(error => {
	console.error(error instanceof Error ? error.message : error)
	process.exitCode = 1
})
