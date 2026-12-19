# ADR 0004: A chain of Gemini models, with no second provider in this iteration

Status: accepted (2026-12).

## Context
Reading fails on timeouts, rate limits, server errors and invalid output. On the test receipts, dates were the field models got wrong.

## Decision
`gemini-4-hydrogen`, then `gemini-3.8-flash`, then `gemini-3.5-flash`: one attempt each inside a page budget, with a per-instance circuit breaker. The order and timeouts live in `workers/ocr/src/config.ts`.

## Alternatives
- OpenAI as fallback: its key has no credit and `gpt-4.1-mini` is being retired.
- Amazon Bedrock: does not offer Gemini and adds a second integration.
- Flash-Lite models: rejected for misreading `YY/MM/DD` dates.

## Consequences
A Google-wide outage stops reading: receipts retry, reach the DLQ and can be read again by hand. Prices in the configuration feed the budget guard and must be checked; `gemini-3.5-flash` is not on Google's pricing page and its price is assumed.
