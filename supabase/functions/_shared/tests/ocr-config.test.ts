import { describe, expect, it } from 'vitest'

import { OCR_PAGES, OCR_PROVIDERS, OCR_QUEUE, OCR_TIMEOUTS, assertOcrConfig, worstCasePageCostUsd } from '../ocr-config.ts'

describe('OCR configuration', () => {
  it('keeps the timeout chain consistent', () => {
    expect(() => assertOcrConfig()).not.toThrow()
  })

  it('outlasts every worker run before SQS redelivers a message', () => {
    expect(OCR_QUEUE.visibilityTimeoutMs).toBeGreaterThanOrEqual(OCR_TIMEOUTS.workerMs * 6)
  })

  it('reads one receipt from up to three ordered photos', () => {
    expect(OCR_PAGES.max).toBe(3)
    expect(OCR_PAGES.rolesByCount[1]).toEqual(['full'])
    expect(OCR_PAGES.rolesByCount[2]).toEqual(['start', 'end'])
    expect(OCR_PAGES.rolesByCount[3]).toEqual(['start', 'middle', 'end'])
  })

  it('asks Gemini first and falls back to OpenAI', () => {
    expect(OCR_PROVIDERS.map(provider => provider.name)).toEqual(['gemini', 'openai'])
  })

  it('reserves the full cost of the largest possible answer', () => {
    const [gemini] = OCR_PROVIDERS
    expect(worstCasePageCostUsd(gemini)).toBeCloseTo((3_000 * 0.75 + 4_000 * 3.75) / 1_000_000)
  })
})
