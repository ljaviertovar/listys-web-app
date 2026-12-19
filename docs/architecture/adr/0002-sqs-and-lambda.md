# ADR 0002: SQS and Lambda, not Step Functions

Status: accepted (2026-12).

## Context
Reading takes seconds to a minute, depends on an external provider and must survive redelivery and outages without losing a receipt.

## Decision
The API sends a message to a standard SQS queue with a dead-letter queue; a Lambda with bounded concurrency consumes it. A scheduled reconciler covers stuck, paused and abandoned receipts. State lives in Postgres, claimed with a lease.

## Alternatives
- Step Functions: visual retries and history, but a second place for state and more to operate for a flow with one real step.
- Supabase Edge Functions called from the request (the previous path): the person waits, and there is no durable retry.

## Consequences
Delivery is at least once, so every database step is idempotent per attempt. SQS owns retries: provider SDKs do not retry. Retries, DLQ and the reconciler are ours to monitor (see `docs/runbooks/`).
