# ADR 0005: A daily quota per person and a monthly global budget

Status: accepted (2026-12).

## Context
AI reading costs money per page, and one account could consume it all.

## Decision
A daily number of receipts per person and a monthly cap in USD for everyone. The worker reserves the worst-case cost before reading and settles the real cost after. A receipt that does not fit waits as `paused_budget` and is read later.

## Alternatives
- Only a provider-side budget alert: stops nothing.
- Rejecting the upload when the budget is spent: the person loses the capture.

## Consequences
The cap is soft: it bounds reservations, not the provider invoice. The configured limit is the one that counts. Alarms fire at 50, 80 and 100 %.
