# Receipts in the dead-letter queue

Use when the `DeadLetterReceived` alarm fires, or when several receipts end as "We could not read this receipt after several tries".

A receipt reaches the dead-letter queue (DLQ) after its message was delivered 3 times and the worker failed each time. The DLQ consumer then marks the receipt `failed` and releases its budget reservation, so the DLQ is normally empty a few seconds later. Nothing is lost: the photos stay in S3 and the person can read the receipt again from its screen ("Try Again", up to 3 times).

All commands use the environment's AWS profile (`listys-staging` for staging) in `us-east-1`; sign in first with `aws sso login --profile <profile>`. On Git Bash prefix them with `MSYS_NO_PATHCONV=1`.

## 1. Find out why

1. Open the dashboard (CloudWatch → Dashboards → `listys-ocr-<env>`) and check worker errors, the circuit and fallback widgets and the time of the first failure.
2. Read the worker log group (`listys-ocr-<env>-WorkerLogs…`) for `ticket_failed`, and the DLQ consumer's (`…DeadLetterConsumerLogs…`) for `dead_letter_handled`. Both carry the `ticket_id`. The error text holds statuses and names only, never receipt data.

```powershell
aws logs tail <worker-log-group> --since 1h --format short --filter-pattern ticket_failed --profile listys-staging
```

3. Decide: a provider problem goes to [the provider outage runbook](receipt-provider-outage.md); a budget problem to [the budget runbook](receipt-budget-exhausted.md). A malformed message or a code bug needs a fix first.

## 2. Read the failed receipts again

- **A few receipts:** the person taps "Try Again". It counts toward their 3 retries.
- **Many receipts, after the cause is fixed:** hold them in the DLQ before they are closed, then send them back. This needs the DLQ consumer paused **before** the messages arrive, so do it as soon as the alarm fires, or at the start of a known outage.

```powershell
# Pause the DLQ consumer (list its mapping with: aws lambda list-event-source-mappings --function-name <dead-letter-consumer>)
aws lambda update-event-source-mapping --uuid <dlq-consumer-mapping> --no-enabled --profile listys-staging
```

The change takes 1 to 2 minutes. Receipts stay `queued` or `processing` while their messages wait in the DLQ.

3. After the fix is deployed and the worker's mapping is `Enabled`, send the messages back to the main queue. `aws sqs start-message-move-task` does this on a recent AWS CLI; on any version, do it by hand:

```powershell
# For each message: receive from the DLQ, send the same body to the main queue, then delete it from the DLQ
aws sqs receive-message --queue-url <dlq-url> --max-number-of-messages 10 --visibility-timeout 60 --profile listys-staging
aws sqs send-message --queue-url <main-queue-url> --message-body '<body>' --profile listys-staging
aws sqs delete-message --queue-url <dlq-url> --receipt-handle '<handle>' --profile listys-staging
```

Queue URLs: `aws sqs list-queues --profile listys-staging` (the names contain `ReadRequests` and `ReadDeadLetters`). The delivery count starts again at 1, so the receipt gets 3 new tries.

4. Re-enable the DLQ consumer and wait for the mapping to say `Enabled`:

```powershell
aws lambda update-event-source-mapping --uuid <dlq-consumer-mapping> --enabled --profile listys-staging
```

Never leave the consumer paused: receipts whose messages reach the DLQ would stay `queued` until the reconciler requeues them (15 minutes later) and then loop.

## 3. Check

- The DLQ and the main queue show 0 visible and 0 in flight messages.
- The returned receipts end `completed` or `needs_review` (read them with `GET /api/v1/tickets/{id}` as the owner, or in the app).
- The `DeadLetterReceived` alarm returns to `OK` once no consumer invocations happen for a minute.

## Rehearsed in staging

The hold, manual send-back and re-enable steps were followed in staging with a synthetic receipt on 2026-12-19: the receipt went from `queued` (held in the DLQ) to `completed` with its 3 lines. `start-message-move-task` was not available in the AWS CLI used (2.11.7), which is why the manual method is the documented one.
