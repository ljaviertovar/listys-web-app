# Monthly AI budget exhausted

Use when `Budget50Percent`, `Budget80Percent` or `Budget100Percent` fires, or people report receipts "Waiting" for long.

## What happens

Every reading reserves its worst-case cost against the month's budget (`OCR_BUDGET.globalMonthlyUsd` in `src/lib/config/ocr-pipeline.ts`) and settles the real cost afterwards. When a receipt does not fit, it is not read: it becomes `paused_budget` ("Waiting") and the person is not charged a retry. The reconciler (every 5 minutes) puts paused receipts back in the queue while the month has room for them, and the budget renews on the 1st of the month (UTC). The same applies to the per-person daily limit (`ticketsPerUserPerDay`).

The reconciler also publishes `BudgetUsedPercent`, which the three alarms read: 50 %, 80 % and 100 %.

## Steps

1. **Look before spending more.** Dashboard: "Monthly AI budget used" and "Cost per receipt". A cost per receipt far above normal means retries, many pages or a fallback to an expensive model: find out why before raising anything. The reconciler log (`reconciled` event) shows `budgetUsedPercent` and how many receipts it resumed.
2. **At 50 % or 80 % before mid-month:** nothing breaks yet. Check the trend and decide whether to raise the limit.
3. **At 100 %, to let people continue this month:** raise `OCR_BUDGET.globalMonthlyUsd` and deploy through the normal flow. The current month's row in `ocr_budget_periods` keeps the limit it was created with, and the reconciler reads that row to decide how many paused receipts to resume, so it also needs `limit_usd` raised. That is a write to the hosted database: it needs the release owner's explicit go-ahead naming the target project, and it must be an `UPDATE` of that single row, never a delete or a reset.
4. **After the change:** within 5 to 10 minutes the reconciler resumes the paused receipts (up to the room left). Check they leave "Waiting" and that `BudgetUsedPercent` goes down in proportion to the new limit.
5. **If you do nothing:** paused receipts wait and are read after the budget renews. The cards say "Waiting" and the people are not asked to retry.

## Notes

- The settle step records the real cost per receipt, so spending is never counted twice when a message is redelivered.
- Paused receipts are not failures: they do not raise the DLQ alarm and do not use up the person's 3 retries.

## Rehearsed in staging

The alarms were exercised with a synthetic `BudgetUsedPercent` of 55 on 2026-12-19: `Budget50Percent` fired and `Budget80Percent` stayed `OK`. Raising the limit and the paused-receipts resumption were **not** rehearsed end to end.
