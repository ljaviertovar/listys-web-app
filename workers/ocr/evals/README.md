# OCR evals

`expected-receipts.json` is what each test receipt really says: store, purchase date, amounts and number of product rows.
The eval script compares what the providers read against it.

The photos are **not** in the repository. They show the last digits of a payment card, so they stay in `e2e/data-test/`
(ignored by git) and the file above points to them by name. Keep new photos out of git too.

The three receipts are single photos, so they do not cover overlap between photos, photo order or a missing middle photo.
They catch gross errors; they are not enough to tune the thresholds in `OCR_VALIDATION`. The golden set of 50–100
receipts (task 1.1 of `async-receipt-reading-pipeline`) is still pending.

## Comparing models

`compare-models.ts` reads each test receipt with the models you name and scores the answer against the expected file
(store, date, currency, subtotal, tax, total, row count, sum of rows, and whether the consolidation completes it). It
calls the providers' REST APIs with the keys in `.env.local`, one request at a time, and prints latency, tokens and an
estimated cost.

```powershell
node --experimental-strip-types --no-warnings workers/ocr/evals/compare-models.ts --models gemini:gemini-3.5-flash-lite,openai:gpt-5.4-mini --runs 2
```

It sends the photos to Google and OpenAI. Treat one run as a sample: a busy provider answers 503 or times out, and those
count as failed reads.
