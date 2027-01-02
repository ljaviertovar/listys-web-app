# Stuck receipts

Use when a receipt stays "In queue" or "Reading" for much longer than the usual few seconds, or the `QueueTooOld` alarm fires.

## Who moves a receipt

| State | Who moves it | When |
| --- | --- | --- |
| `pending_upload` ("Upload incomplete") | The person, by choosing the missing photos | Warned on day 5; the reconciler deletes it on day 7 |
| `queued` | The worker, as soon as it takes the message | The reconciler sends it again if it is still `queued` after 15 minutes |
| `processing` | The worker that holds it (a lease of 150 s) | The reconciler sends it again once the lease has expired |
| `paused_budget` ("Waiting") | The reconciler, while the month has room | See [the budget runbook](receipt-budget-exhausted.md) |
| `failed` | The person ("Try Again", 3 times) | See [the dead-letter runbook](receipt-dead-letters.md) |

`pending_upload` is not stuck: it waits for the person.

## Steps

1. **Check the pipeline is on.** Both event source mappings (the worker's and the DLQ consumer's) must be `Enabled`; a mapping left `Disabled` after a test or incident stops all reading.

```powershell
aws lambda list-event-source-mappings --profile listys-staging --query "EventSourceMappings[].[FunctionArn,State]" --output text
```

2. **Check the queue.** Messages visible but not taken: the worker is not running (mapping, throttles, concurrency). Messages in flight for long: the worker is slow or crashing; read its log group. No message at all for a `queued` receipt: the message was lost and the reconciler will send it again.

```powershell
aws sqs get-queue-attributes --queue-url <main-queue-url> --attribute-names All --profile listys-staging --query "Attributes.[ApproximateNumberOfMessages,ApproximateNumberOfMessagesNotVisible,ApproximateAgeOfOldestMessage]" --output text
```

3. **Run the reconciler now** instead of waiting up to 5 minutes. It is safe to repeat: it only sends receipts the worker is allowed to take.

```powershell
aws lambda invoke --function-name <reconciler-function> --payload '{}' --cli-binary-format raw-in-base64-out out.json --profile listys-staging
aws logs tail <reconciler-log-group> --since 5m --format short --profile listys-staging
```

The `reconciled` event counts `requeuedStuck`, `resumedPaused`, `sendFailures` and `abandonedUploads`. `sendFailures` above 0 means the queue could not be reached: check the function's permissions and the queue.

4. **List the receipts that are still stuck** with a read-only query in the database's SQL editor (never an update):

```sql
select id, ocr_status, ocr_attempts, claimed_until, created_at
from tickets
where image_storage = 's3'
  and ocr_status in ('queued', 'processing', 'paused_budget')
  and created_at < now() - interval '15 minutes'
order by created_at;
```

5. **Follow one receipt** through the logs by its `ticket_id` (worker, DLQ consumer and reconciler log groups). A receipt that keeps returning `skipped` is already done or held by another worker.
6. **If nothing moves it:** the receipt can be deleted by its owner and uploaded again, or read again if it is `failed`. Do not edit receipt rows by hand.

## Rehearsed in staging

On 2026-12-16 a receipt's queue message was removed on purpose (worker mapping paused): the reconciler sent the receipt again about 17 minutes later and the worker completed it. The manual reconciler run above was executed on 2026-12-19 and returned its summary. The expired-lease case (a worker dying mid-read) was **not** rehearsed.
