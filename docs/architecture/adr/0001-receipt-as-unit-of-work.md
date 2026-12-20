# ADR 0001: The receipt is the unit of work

Status: accepted (2026-12). Change: `async-receipt-reading-pipeline`.

## Context
A receipt is one to three photos. The header is on the first, the total on the last, and lines repeat at the borders, so a page means little on its own.

## Decision
One SQS message per receipt. The worker reads every page and consolidates them before writing anything, in one transaction.

## Alternatives
- One message per page with a fan-in step: needs a counter, a way to know all pages finished and a partial state to clean up.
- One photo per receipt: rules out long receipts.

## Consequences
The page limit (3) bounds the time of one message, which the queue visibility timeout must cover. A failed page retries the whole receipt; the attempt ledger keeps it from being charged twice.
