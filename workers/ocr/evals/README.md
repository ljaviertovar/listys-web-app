# OCR evals

`expected-receipts.json` is what each test receipt really says: store, purchase date, amounts and number of product rows.
The eval script compares what the providers read against it.

The photos are **not** in the repository. They show the last digits of a payment card, so they stay in `e2e/data-test/`
(ignored by git) and the file above points to them by name. Keep new photos out of git too.

The three receipts are single photos, so they do not cover overlap between photos, photo order or a missing middle photo.
They catch gross errors; they are not enough to tune the thresholds in `OCR_VALIDATION`. The golden set of 50–100
receipts (task 1.1 of `async-receipt-reading-pipeline`) is still pending.
