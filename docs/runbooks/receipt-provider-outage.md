# Reading provider outage

Use when the `CircuitOpen` alarm fires, the fallback rate on the dashboard climbs, or receipts fail with "busy", "unavailable" or "timed out" messages.

## How the worker reacts by itself

Each page is read by a chain of models (`OCR_MODELS` in `workers/ocr/src/config.ts`), one attempt per model, within the page budget. A timeout, 429, 5xx or invalid answer moves on to the next model; bad credentials or a rejected request (401, 403, 400) end the page without fallback. After repeated failures a model's circuit opens in that Lambda instance, so its next calls skip it until the cooldown passes. When every model fails, the message goes back to SQS (3 deliveries), then to the DLQ.

So a single model failing needs no action: the receipts still complete and only the fallback rate and cost rise. Act when **every** model is failing, or when the primary has been failing for hours.

## Steps

1. **Confirm it is the provider.** Dashboard: worker errors and `CircuitOpened` up, `PagesWithFallback` high, time to result growing. Worker log group: `circuit_opened` events name the model; check the provider's status page.
2. **Credentials problem** (every model fails right after a deploy or a key change): read the worker log for `fatal` outcomes. The secret lives in SSM Parameter Store under `/listys/<env>/ocr/`; replace it with the new key without printing it. A receipt failed for credentials is closed with "The receipt could not be read. Try again later."
3. **One model is down for a long time:** set `enabled: false` for it in `OCR_MODELS`, keeping at least one model enabled (`assertOcrWorkerConfig` rejects the change otherwise and the first two enabled attempts must fit the page budget). Merge through the normal flow (feature branch → `staging` → `main`); CI deploys the infrastructure. Turn it back on the same way once the provider recovers.
4. **Every model is down:** do not change anything in the worker. To keep the receipts for later instead of closing them, pause the DLQ consumer as in [the dead-letter runbook](receipt-dead-letters.md#2-read-the-failed-receipts-again) and send the messages back when the provider recovers. Otherwise the people retry from their receipt screen ("Try Again", 3 tries each).
5. **After recovery:** check the `CircuitOpen` alarm returns to `OK`, the fallback rate falls, and read a synthetic receipt end to end.

## What the person sees

Receipts waiting for a retry stay "In queue" or "Reading"; those that ran out of tries show the approved failure message and the "Try Again" button. Nothing about the provider is shown to them.

## Rehearsed in staging

On 2026-12-16 the primary model was replaced temporarily by a name that does not exist: the worker logged the failure, read the receipt with the next model and completed it. The change was reverted and redeployed. The `circuit_opened` event and the alarm were exercised with a synthetic metric on 2026-12-19, not with a real open circuit.
