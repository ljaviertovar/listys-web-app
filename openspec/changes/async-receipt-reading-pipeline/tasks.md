# Tasks

## 1. Baseline and decisions

- [ ] 1.1 Build a golden set of 50–100 real, annotated receipts (1, 2 and 3 photos; dates at the top and at the bottom; mixed number formats) under a git-ignored fixtures folder and an evals script that reports per-field accuracy, `needs_review` rate and cost per receipt; verify by running it against the current synchronous path and recording the baseline in `docs/architecture/receipt-scanning-pipeline.md`.
- [ ] 1.2 Write the ADRs (ticket as the unit of work, SQS + Lambda over Step Functions, presigned POST, Gemini model chain (no OpenAI in this iteration), per-user quota + global budget) in `docs/architecture/adr/`; verify each one names its context, alternatives and consequences.
- [ ] 1.3 Confirm the Supabase project region and the current Gemini prices (including `gemini-3.5-flash`, which Google does not list), and update `workers/ocr/src/config.ts` (and `src/lib/config/ocr-pipeline.ts` if a shared value changes); verify `assertOcrConfig()` still passes.
- [x] 1.4 Trim the OCR configuration test (`infra/lib/tests/ocr-settings.test.ts`) to the timeout-chain invariant with a `// Protects:` line (SQS must not redeliver live work) and drop the cases that only read config values; verify `pnpm test:ci` passes.

## 2. Workspace and infrastructure

- [x] 2.1 Add `packages: ['infra', 'workers/*']` to `pnpm-workspace.yaml` and scaffold `infra/` (AWS CDK, TypeScript) and `workers/ocr/` (Node.js 22, TypeScript); verify `pnpm install`, `pnpm typecheck` and `cdk synth` succeed.
- [ ] 2.2 Define the stack: private S3 bucket (encryption, TLS only, Block Public Access, CORS for the app origin, lifecycle for abandoned uploads), SQS + DLQ, worker Lambda with a max-concurrency event source mapping, DLQ consumer, reconciler Lambda on EventBridge Scheduler, and read-only access for each Lambda to the SSM Parameter Store `SecureString` parameters under `/listys/{env}/ocr/` (created by hand, outside CDK), all sized from `infra/lib/ocr-settings.ts` and `workers/ocr/src/config.ts`; verify `cdk synth` shows a visibility timeout of 6 × the worker timeout and `maxReceiveCount = 3`.
- [ ] 2.3 Add the GitHub Actions deployment workflow with OIDC and no long-lived keys: a push to `staging` runs `cdk deploy -c env=staging` with the `staging` role, and a merge into `main` runs `cdk deploy -c env=prod` with the `prod` role, each role trusting only its own GitHub environment (or branch, where the plan has no environments); verify that a push to `staging` deploys and its stack outputs (bucket, queue) exist in the staging account.
- [ ] 2.4 Add the Vercel OIDC identity provider and one least-privilege role per environment (sign presigned POST on `tickets/*`, `HeadObject`/GET, delete under `tickets/`, `SendMessage` on the queue) as stack outputs, and set the Vercel variables (`AWS_REGION`, `AWS_ROLE_ARN`, `OCR_RECEIPTS_BUCKET`, `OCR_READ_QUEUE_URL`) for Preview (staging) and Production (prod); verify that a Preview deployment signs a presigned POST and sends to the queue with no AWS access key stored in Vercel.
- [ ] 2.5 Create the long-lived `staging` branch from `main` (flow: feature branch → `staging` → `main`), keep `main` as the Vercel production branch and assign a staging domain to the `staging` branch; verify that a push to `staging` produces a Preview deployment on that domain and does not change production.
- [ ] 2.6 Configure the staging environment end to end with a Supabase project separate from production: Vercel Preview variables scoped to the `staging` branch (Supabase and AWS values), GitHub `staging` variables (`AWS_ROLE_ARN`, `AWS_REGION`), the SSM parameters of the staging account, and the new variable names in `.env.example` without values; verify that a receipt uploaded on the staging domain appears only in the staging Supabase project and AWS account.
- [ ] 2.7 Let each environment override the rollout mode and percent through an environment variable, defaulting to `off`, so merging a configuration tested in staging never turns the pipeline on in production; verify that staging runs `on` while production stays `off` on the same commit.
- [ ] 2.8 Enable the automatic production deployment (Lambdas through GitHub Actions, app through Vercel) only after the prod account is bootstrapped and has its parameters, roles and variables; apply reviewed additive migrations to production by hand before merging; verify that a merge into `main` deploys the stack and the app.

## 3. Data model and RPCs

- [ ] 3.1 Write additive migrations: new `ocr_status` values; `tickets` columns (`image_storage`, `page_count`, `review_reason`, `purchase_date_needs_confirmation`, `possible_duplicate_of`, `currency`, `extractor_version`, `claimed_until`); tables `ticket_pages`, `extraction_attempts`, `ocr_user_usage` and `ocr_budget_periods` with RLS; review explicitly that nothing removes records; verify the migration applies locally and `pnpm gen:types` updates the types.
- [ ] 3.2 Implement the RPCs `consume_ocr_user_quota`, `claim_ticket_extraction`, `reserve_ocr_budget`, `settle_ocr_budget` and `complete_ticket_extraction` (single transaction; keeps `purchase_date_by_user` and an existing store name; execution granted only to the worker role); verify by calling them against the local database.
- [ ] 3.3 Add one integration test against local Postgres for the RPCs: double delivery leaves one set of lines and one budget charge, a failure midway keeps the previous lines, and parallel reservations never exceed the limit. Protects: state/concurrency guarantee and wrong money.

## 4. Upload API

- [ ] 4.1 Make `POST /api/v1/tickets` (new path, behind the rollout flag) accept `{ page_count (1–3), sha256[] }`, create the receipt as `pending_upload` with its `ticket_pages` and return one presigned POST per page (size range, fixed key, checksum, 5-minute TTL); verify with a request in staging that an 11 MB upload is rejected by S3.
- [ ] 4.2 Add `POST /api/v1/tickets/{id}/uploads:complete`: owner check, `HeadObject` of each declared page, transition to `queued` and send one SQS message; respond with the missing page when one is absent; verify in staging that a completed upload produces exactly one message.
- [ ] 4.3 Make `getTicketImageUrls` sign either Supabase Storage or S3 URLs according to `image_storage`, and make ticket and account deletion remove the S3 objects; verify that an old receipt and a new receipt both show their photos, and that deleting a new receipt removes its objects.
- [ ] 4.4 Add one unit test for the upload service: page-count limit, owner check on `uploads:complete` and refusal when a page is missing. Protects: data loss/leak at the upload boundary.
- [ ] 4.5 Document the new endpoints in `docs/reference/api-v1.md`; verify that the documented request and response shapes match the Zod schemas.

## 5. Reading worker

- [ ] 5.1 Write per-role prompts (full, start, middle, end) in `_shared`, derived from `receiptMetadataInstructions`, asking every page for the date with its evidence, the ISO currency and "not a receipt / several receipts", with the user's country as a hint; bump `OCR_EXTRACTOR.promptVersion`; verify with the evals script on the golden set.
- [ ] 5.2 Implement the dependency-free page consolidation and validation in `_shared`: store from start then end, date candidates with tie-break and needs-confirmation flag, totals from the last page, de-duplication at page borders, the sum-versus-total check, the order signal (total on a non-last page with none on the last), currency and confidence checks, and review reasons; verify with the evals script.
- [ ] 5.3 Add one unit test for consolidation: border de-duplication keeps legitimate repeated lines and the sum-versus-total tolerance sends a missing middle photo to review. Protects: wrong money (totals).
- [ ] 5.4 Implement the model router with the AI SDK over the `OCR_MODELS` chain (Hydrogen first, then the Gemini fallbacks in order): one attempt per model with its `attemptMs`, stopping at `pageBudgetMs`, no inline retries, fallback only on timeout, 429, 5xx or invalid output, structured output with a schema that drops extra fields and long digit runs in product names, a per-instance circuit breaker, and token and cost recording in `extraction_attempts`; verify in staging by forcing a 429 on the primary model and seeing the receipt completed by the next one.
- [ ] 5.5 Implement the worker handler: claim with lease → quota → budget reservation (`paused_budget` when it does not fit) → validate stored objects (magic bytes, size, sha256) → read pages → consolidate → `complete_ticket_extraction` → settle → ACK, with non-receipt failures not counting as manual retries and duplicate detection setting `possible_duplicate_of`; verify by running a 3-photo receipt end to end in staging.
- [ ] 5.6 Implement the DLQ consumer (marks the receipt `failed` with an approved message) and the reconciler (deletes the photos and then the receipt of an upload left in `pending_upload` for 7 days, requeues stale `queued`/`processing` receipts once, requeues `paused_budget` when there is room, cleans up abandoned uploads); verify in staging by stopping the worker mid-read and watching the reconciler finish the receipt.
- [ ] 5.7 Make `retry-ocr` requeue receipts on the new path (up to `userManualRetries`) and stop `expireTicketReads` from acting on them; verify that a failed receipt can be retried three times and then the retry is no longer offered.

## 6. Receipt screen

- [ ] 6.1 Guard `updateTicket` and `assignTicketToGroup` so they only change `completed` receipts and answer 409 otherwise; disable the date, store, group and spending controls outside `completed`; verify that a PATCH on a `queued` receipt returns 409 and that the controls look disabled on a phone.
- [ ] 6.2 Add one unit test for the edit guard. Protects: data corruption from editing a receipt that is still being read.
- [ ] 6.3 Extend `TicketStatus`, the status chip and `useTicketStatus` with the new states (with `needs_review` as terminal); show the review reason with its re-read actions (reorder, add or replace a photo, read again), the date-to-confirm notice and the possible-duplicate notice (keep or delete); verify the states visually with Chrome DevTools on phone and desktop against `docs/design/DESIGN.md`.

## 7. Capture and upload UI

- [ ] 7.1 Lower `MAX_IMAGES_PER_TICKET` to 3 by reading it from `ocr-pipeline.ts`, and update its comment and `docs/reference/limits.md`; verify `pnpm verify:limits-reference` passes.
- [ ] 7.2 Show Full / Start / Middle / End labels on the selected photos with reordering by pointer and keyboard, and reject an identical photo already in the receipt; verify on a phone with Chrome DevTools.
- [ ] 7.3 Move resizing (2000 px, JPEG 0.8), EXIF orientation and GPS stripping to a Web Worker, then upload directly to S3 per page with retry when a presigned URL expires, and call `uploads:complete`; verify in staging that no image bytes reach Next.js (network panel) and that an uploaded photo has no GPS metadata.
- [ ] 7.4 Show "upload incomplete" receipts with a retry for the missing pages after the app is reopened; verify by cutting the network after the first of three photos.

## 8. Trip receipt card

- [ ] 8.1 Map `queued` and `paused_budget` to the blue reading card (with the "will be read automatically" text while waiting), `needs_review` to its reason plus "Open Receipt", and `pending_upload` to an upload retry that, from day 5 after creation, also says the receipt will be deleted in 48 hours if the upload is not finished; verify visually on a trip with Chrome DevTools.

## 9. Observability and operations

- [ ] 9.1 Emit structured logs and EMF metrics with `ticket_id` as the correlation id (time to result, oldest message age, fallback rate, `needs_review` rate, cost per receipt) with no photos, signed URLs or receipt text; add X-Ray tracing; verify the metrics appear in the staging dashboard.
- [ ] 9.2 Create the CloudWatch alarms (DLQ ≥ 1, oldest message age, Lambda errors and throttles, open circuit, budget at 50/80/100 %) and the dashboard per environment; verify by forcing a message into the DLQ in staging and receiving the alarm.
- [ ] 9.3 Write runbooks in `docs/runbooks/` for DLQ redrive, a provider outage, budget exhaustion and stuck receipts; verify each runbook can be followed in staging.

## 10. Rollout

- [ ] 10.1 Implement `OCR_ROLLOUT` (`off` | `shadow` | `on`, percent by `user_id` hash) and shadow mode, which stores the new result only in `extraction_attempts`; verify in prod with `shadow` that people still see the synchronous result.
- [ ] 10.2 Compare shadow results with the synchronous path on the golden set and on real traffic (accuracy, latency, cost) and record the result; verify that parity or improvement is reached before turning `on`.
- [ ] 10.3 Add one Playwright E2E for the core journey (upload a 3-photo receipt, leave and come back, see it read) against the local Supabase stack. Protects: the receipt upload core user journey.
- [ ] 10.4 Turn `on` at 10 % → 50 % → 100 %, watching the SLOs and the `needs_review` rate; verify the dashboard stays within SLO at each step.

## 11. Load test and retirement

- [ ] 11.1 Run k6 in staging: a peak of 100 users/min with 1- and 3-photo receipts, a 30–60-minute sustained profile, and runs with a provider down, with 429s and with the budget exhausted; tune `workerMaxConcurrency` and the timeouts in `infra/lib/ocr-settings.ts` and `workers/ocr/src/config.ts`; verify that the processing rate stays above the arrival rate and the queue drains within SLO.
- [ ] 11.2 Remove the multipart path of `POST /api/v1/tickets`, the synchronous `requestTicketOcr`, the Edge Functions `process-ticket-ocr*` and the values that moved from `ocr-policy.ts`/`limits.ts` to the pipeline configuration files, deleting tests that no longer pass the gate; verify `pnpm typecheck`, `pnpm lint` and `pnpm test:ci` pass.
- [ ] 11.3 Update `docs/architecture/architecture.md`, `docs/reference/implementation-status.md` and `CHANGELOG.md` to describe the pipeline as implemented, and mark `docs/architecture/receipt-scanning-pipeline.md` as done; verify the links in `docs/README.md` resolve.

## Workflow follow-up

- Archive this change after `edit-receipt-purchase-date` is archived, since both add to `receipt-review`.
- Verify the archived specs (`receipt-reading-pipeline`, `receipt-scanning`, `store-extraction`, `receipt-review`, `trip-receipts`) after archiving.
