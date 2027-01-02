# API v1 repository reference

Route Handler reference updated on 2026-12-03. This inventory describes current behavior; it is not a complete OpenAPI
contract or proof of policy compliance. [AGENTS.md](../../AGENTS.md) defines the API baseline, and the `nextjs-saas-rest-api` skill it names holds the detailed rules.

## Authentication and responses

Product handlers use the signed-in Supabase cookie session via
[`createAuthenticatedClient`](../../src/lib/api/auth.ts). Private reads/writes require server authorization and RLS;
experimental sharing adds collaborator checks. This audit did not verify installed remote policies.

- Successful responses generally use `{ "data": ... }`; no-body deletes use `204`.
- Errors use `{ "error": { "code": "...", "message": "...", "details": {}, "request_id": "..." } }` through
  [`http.ts`](../../src/lib/api/http.ts). `details` and `request_id` are optional in the type; wrapped failures get a
  generated request ID. Some error messages currently propagate internal errors; see the [audit findings](implementation-status.md#audit-findings-and-follow-up).
- JSON bodies are parsed with Zod. Malformed JSON returns `400`; schema failures return `422`. Request schemas are
  generally non-strict objects that strip unknown fields. Upload uses multipart handling with manual checks.
- Many responses directly expose selected row shapes; response allowlists/versioned schemas and full collection
  pagination remain follow-up work. Do not assume every collection is bounded or returns `meta` and `links`.
- The shared helper does not add a `Location` header to creations. Content negotiation, idempotency keys, conditional
  updates and rate limiting are not established by this inventory.

| HTTP status | Observed meaning |
| --- | --- |
| `200` | Successful read/update/action. |
| `201` | Creation for groups, lists, items, sessions and experimental invite links. |
| `202` | Ticket accepted for asynchronous OCR; completion is a separate status. |
| `204` | Successful delete without a response body. |
| `400` | Malformed JSON or upload/domain request rejection. |
| `401` | No authenticated user. |
| `403` / `404` | Permission denial or invisible/missing resource, depending on the service. |
| `409` | Duplicate/state/limit conflict. |
| `410` | Experimental invite expired or exhausted. |
| `422` | Zod validation failure. |
| `500` | Internal/database/provider failure; current services do not consistently map dependency failures to `503`. |

Error codes declared in `http.ts`: `UNAUTHORIZED`, `VALIDATION_ERROR`, `NOT_FOUND`, `CONFLICT`, `LIMIT_EXCEEDED`,
`INTERNAL_ERROR`, and `BAD_REQUEST`. A code does not uniquely determine a status; invite expiry uses `BAD_REQUEST`/`410`.

## Route inventory

All paths below begin with `/api/v1`. Brace segments are route parameters, normally UUIDs; invite tokens are nonempty
strings. The inventory maps directly to [`src/app/api/v1/`](../../src/app/api/v1/).

| Path | Methods | Purpose |
| --- | --- | --- |
| `/groups` | GET, POST | List/create owner groups. Unchanged; the web app stopped using the `/groups*` endpoints in PRD v3 Phase 2 (groups are internal), and they stay for existing clients. |
| `/groups/{groupId}` | GET, PATCH, DELETE | Read/update/delete a group. |
| `/groups/{groupId}/base-lists` | GET | Lists in an owner group. |
| `/groups/history` | GET | Groups with completed sessions; existing specialized read. |
| `/base-lists` | GET, POST | List the owner's base lists (name, notes, group, creation date, item count; ordered by name, then creation) / create one; `group_id` is optional on create. |
| `/base-lists/default-pantry` | POST | Give the account a default list on request (no body): returns `{ id, outcome }`. |
| `/base-lists/{baseListId}` | GET, PATCH, DELETE | Read, update, or delete a list. DELETE returns `409 CONFLICT` while the list has an active trip. Each item in a list read includes its usual-store summary. Shared reads are experimental. |
| `/base-lists/{baseListId}/items` | POST | Create an item; list ID comes from the path. |
| `/base-lists/{baseListId}/items` | PATCH | Check or uncheck items for the next trip in one request: strict body `{ "changes": [{ "item_id", "needed" }] }`, 1–250 entries, each item once. Returns `{ "data": { "updated" } }`, the rows that changed; sending the same body again is safe. See [next-trip checks](#next-trip-checks). |
| `/navigation-summary` | GET | Returns `data.listsCount` for owned lists and `data.receiptsWaiting` for completed owned receipts without a base list. |
| `/spending` | GET | `?from=<ISO datetime with offset>&to=<ISO datetime with offset>` returns the caller's known spending totals for a range of at most 92 days. |
| `/base-list-items/{itemId}` | PATCH, DELETE | Update/delete an item; PATCH can set or clear its usual store. |
| `/shopping-sessions` | GET, POST | History/default completed read, or create a session optionally scoped to a store. `?status=active` returns the most recent visible active session or null. Add `&view=summary` for up to 100 visible trips with `id`, `name`, `base_list_id`, `store_id`, `started_at`, and `isOwned`, newest first. |
| `/shopping-sessions/{sessionId}` | GET, PATCH, DELETE | Read/update a session, including its store and each item's scope flag; DELETE invokes cancellation. PATCH cannot set `status` to `completed`. |
| `/shopping-sessions/{sessionId}/complete` | POST | Complete the session and always apply its checked items to the base list, in one database transaction. Requires at least one checked item; an empty trip returns `409` and may be cancelled instead. |
| `/shopping-sessions/{sessionId}/items` | POST | Create a session item. |
| `/shopping-sessions/{sessionId}/available-receipts` | GET | List the caller's receipts that can still be attached to this trip. |
| `/shopping-session-items/{itemId}` | PATCH, DELETE | PATCH retired: `410 CLIENT_UPDATE_REQUIRED`, reload and use the [v2 conditional editor](api-v2.md). DELETE remains an explicit active-trip operation. |
| `/shopping-sessions/active` | GET | Deprecated alias; see compatibility table. |
| `/shopping-sessions/{sessionId}/cancel` | POST | Deprecated alias; see compatibility table. |
| `/tickets` | GET, POST | List receipts (each with `store`: the confirmed store's `id` and `name`, or null) or upload photos: multipart through the app, or JSON to get one presigned S3 POST per photo (receipt pipeline). Optional `?source=direct` lists receipts uploaded outside a trip; without it, GET retains the full collection. |
| `/tickets/{ticketId}` | GET, PATCH, DELETE | Read receipt/items (with `store` and `store_suggestion`), assign or clear its store and update group assignment, or delete. Date, store, group and spending change only on a `completed` receipt: any other state answers `409 CONFLICT`. `{ "possible_duplicate_of": null }` keeps a receipt flagged as a possible duplicate and works in any state. |
| `/tickets/{ticketId}/image-urls` | GET | Returns `data.urls` in stored photo order, from Supabase Storage or S3 according to where the receipt keeps its photos. Only the receipt owner may request them. URLs expire after one hour. |
| `/tickets/{ticketId}/status` | GET | `{ "data": { "ocr_status": "pending" } }`; status can also be processing/completed/failed. |
| `/tickets/{ticketId}/retry-ocr` | POST | Clear extracted items and restart processing. For a receipt of the S3 pipeline it queues a `failed` or `needs_review` receipt again, at most 3 times (`409 LIMIT_EXCEEDED` after that, `409` when the receipt is in another state); the count is `ocr_attempts`. |
| `/tickets/{ticketId}/uploads` | POST | Receipt pipeline only: new presigned POSTs for the photos of a receipt still waiting for photos that are not in S3 yet or arrived damaged. |
| `/tickets/{ticketId}/uploads:complete` | POST | Receipt pipeline only: confirms that every photo reached S3 and queues the receipt for reading. Repeating it never queues the receipt twice. |
| `/tickets/{ticketId}/matches` | GET | Optional `?base_list_id=`; when omitted, chooses the receipt's own list, its latest prior list, then the owner's oldest list. Returns match and suggestion data for each receipt line plus the selected list in `meta.base_list`. |
| `/tickets/{ticketId}/session-candidates` | GET | The trip this receipt was uploaded from, when it is still eligible. |
| `/tickets/{ticketId}/session-matches` | GET | `?shopping_session_id=` required: match receipt lines against items in the selected session. |
| `/tickets/{ticketId}/attach-to-session` | POST | Atomically attach a read receipt to an eligible session, reconcile selected lines, and optionally complete an active session. |
| `/tickets/{ticketId}/merge-to-base-list` | POST | Merge selected receipt items into an existing list, applying optional `links` from the review step. |
| `/tickets/{ticketId}/create-base-list` | POST | Create a list from selected receipt items; currently returns `200`. |
| `/tickets/{ticketId}/assign-group` | POST | Deprecated alias; see compatibility table. |
| `/base-lists/{baseListId}/invites` | GET, POST | Experimental owner invite management. |
| `/base-lists/{baseListId}/invites/{inviteId}` | DELETE | Experimental invite revocation. |
| `/base-lists/{baseListId}/collaborators` | GET | Experimental collaborator list. |
| `/base-lists/{baseListId}/collaborators/{userId}` | DELETE | Experimental collaborator removal. |
| `/invites/{token}/accept` | POST | Experimental acceptance; grants list access. |
| `/stores` | GET, POST | List the caller's stores (`id`, `name`, `receipt_count`, timestamps, `last_visit`; ordered by name; `meta.count` and `meta.limit`) / create one (`201` with `Location`). |
| `/stores/{storeId}` | PATCH | Rename a store; its previous name keeps resolving to it. |
| `/stores/{storeId}/merge` | POST | Move another store's receipts and names into this one and remove the other store, in one transaction. |

Maintenance handlers are not safe diagnostics by default: inspect database function authorization and affected scope
before invoking them. This audit did not execute them.

### Next-trip checks

`PATCH /api/v1/base-lists/{baseListId}/items` sets or clears `needed_at` for the owner or a collaborator of the list.
For example, `{ "changes": [{ "item_id": "<uuid>", "needed": true }, { "item_id": "<uuid>", "needed": false }] }`
returns `200` with `{ "data": { "updated": 2 } }` when both rows change.

- The server sets the date. Checking an already checked item keeps its first date.
- `updated` counts only rows that changed. Item ids that do not belong to the path list change nothing and are not counted.
- The body is strict: unknown fields, a repeated `item_id`, an empty array or more than `MAX_ITEMS_PER_BASE_LIST`
  entries return `422`. A missing session returns `401`; a list the caller cannot see returns `404`.
- Checked and unchecked rows are written by two separate statements, so the request is not atomic. A `500` can leave
  one of the two applied; sending the same body again reaches the requested state.
- No `Idempotency-Key` is used, because each change states an absolute value. Concurrent writers are not detected: the
  last write wins.

The web client groups taps before calling this operation; see
[client synchronization](../architecture/architecture.md#next-trip-check-synchronization). To start a trip with the
checked items, `POST /shopping-sessions` accepts `only_needed` (see [request boundaries](#request-boundaries)). A successful start clears the checks of the included items in the same transaction; other checks remain unchanged.

### Likely-needed items (removed)

`GET /api/v1/base-list-items?filter=likely_needed` was removed on 2026-11-28 (`06a64a0`) together with the dashboard
card that used it. `/base-list-items/{itemId}` is unaffected.

### Spending

`GET /api/v1/spending?from=2026-10-01T00:00:00Z&to=2026-11-01T00:00:00Z` returns `{ "data": { "from", "to", "total", "trips_count", "receipts_count", "trips_without_total" } }`. For a bounded query, both endpoints are ISO datetimes with a timezone offset. The end must follow the start and the half-open range cannot exceed 92 days. Invalid queries return `422` and unauthenticated requests return `401`.

The legacy `total`, `trips_count`, `receipts_count` and `trips_without_total` fields summarize completed trips by completion timestamp and unattached receipts by purchase date or upload timestamp. The dashboard uses `receipt_total` and `receipt_count`. These count each eligible receipt once: attached receipts, receipts pending review from an owned active or completed trip, and standalone receipts with `include_in_spending = true`. A receipt needs a known nonnegative total. A confirmed attachment amount takes precedence over the printed total. The response also includes `average_receipt`, `receipt_stores`, `receipt_unknown_store_total`, `categories`, `previous_receipt_total` and `change_percent`. Category totals use extracted prices and quantities. The oldest and newest upload timestamps (`first_receipt_at` and `last_receipt_at`) are independent of the range.
For a bounded range, `daily_totals` lists the same eligible receipts per calendar day (`{ date: "YYYY-MM-DD", total }`,
oldest first, days without receipts left out; empty for `scope=all`), and `previous_daily_totals` does the same for the
comparison range or is null without one. The dashboard's Month Pace card reads them. See the [spending service](../../src/lib/server/services/spending.service.ts).

### Price insights

`GET /api/v1/price-insights` returns `{ "data": { "price_changes", "list_comparison" } }` for the signed-in user, from the
lines of their receipts with a confirmed store in the last 365 days (`ticket_items.price` is a unit price).

- `price_changes`: up to 5 items whose unit price moved between the last two receipts from the same store, same item and
  unit: `{ name, store: { id, name }, price, previous_price, change_percent, seen_on, times_seen }`. Items on the default
  list come first, then the largest moves. Unchanged prices are left out.
- `list_comparison`: what the default list costs at up to 3 stores, counting only the items priced at every compared store
  (latest unit price × list quantity, prices in a different unit left out): `{ list, items_count, compared_items_count,
  stores: [{ id, name, total }] (cheapest first), savings, missing_at_cheapest }`. Null without a default list or when fewer
  than 3 items are priced at two or more stores.

Unauthenticated requests return `401`. See the [price insights service](../../src/lib/server/services/price-insights.service.ts).

### Store visits

Each store from `GET /api/v1/stores` adds `last_visit: { kind: "trip" | "receipt", id, at, total_amount } | null`. Attached receipts are represented by their trip. A trip visit links to the trips screen (`/trips`); a receipt visit links to its receipt. The value is null when the caller has no visits to that store.

Receipt reads expose `created_at` (upload timestamp), `purchase_date` (calendar day as `YYYY-MM-DD`, or null) and `purchase_date_by_user` (whether the owner set the date).
Spending uses the stored purchase day when available and the upload timestamp otherwise. The optional IANA `time_zone`
parameter defaults to UTC. It places purchase calendar days within the requested range and determines the calendar day
of fallback upload dates in `first_purchase_date` and `last_purchase_date`. These two fields describe all of the caller's
receipts and are null when no date is available. `compare_from` and `compare_to` use the same date rules.
`scope=all` includes eligible receipts across all purchase dates and accepts `time_zone` without a date range.

### Edit the receipt purchase date

Send `{ "purchase_date": "2026-11-24" }` by itself to `PATCH /api/v1/tickets/{ticketId}`. The owner receives
`{ "data": { "purchase_date": "2026-11-24", "purchase_date_by_user": true } }`. Invalid or mixed payloads return
`422`. The date must be a real calendar day from `1900-01-01`. The server allows one day of UTC tolerance for local time zones.
Absent or foreign receipts return `404`. OCR runs started after the edit preserve the manual date. See the
[request schema](../../src/lib/validations/ticket.ts) and [ticket service](../../src/lib/server/services/tickets.service.ts).

## Request boundaries

| Operation | Shape and constraints | Runtime schema |
| --- | --- | --- |
| Group create/update | `name` 1–100 characters, `description` up to 500; fields optional on PATCH. | [`group.ts`](../../src/lib/validations/group.ts) |
| List create/update | Create requires `name` 1–100; `group_id` is an optional UUID (null is accepted): omitted, the list goes to the user's default group, created on first use; supplied, it must be a group of the caller (`404` otherwise, with no difference between a missing and a foreign group). `notes` nullable/optional up to 500. Names are unique per user, ignoring case, across all groups (`409` otherwise); saving a list under its own name, or changing only its case, is accepted. PATCH accepts name/notes. | [`base-list.ts`](../../src/lib/validations/base-list.ts) |
| Item create/update | Name up to 200, quantity 0.1–99 in 0.1 steps, optional unit/notes/category. Path determines parent on nested POST. | [`base-list.ts`](../../src/lib/validations/base-list.ts), [`shopping-session.ts`](../../src/lib/validations/shopping-session.ts) |
| Session create | UUID `base_list_id`, `name` 1–100, optional `store_id` (UUID or null) and boolean `only_needed`. With `only_needed: true` the trip takes only checked items, limited to those of the store when `store_id` is set; if none match, it returns `409 CONFLICT` and creates nothing. Without it the trip takes the whole list, and a supplied store marks as `is_other_store` the items that are neither usual at nor previously purchased there. A requested list with an active session returns `409 CONFLICT` and `details.activeSessionId`; an empty list returns `409 CONFLICT`; a missing list or store outside the caller's scope returns `404`. | [`shopping-session.ts`](../../src/lib/validations/shopping-session.ts), [`shopping-sessions.service.ts`](../../src/lib/server/services/shopping-sessions.service.ts) |
| Session reads | `GET /shopping-sessions/{sessionId}` adds `store: { id, name } \| null` and `is_other_store` on each session item; completed-session history adds `store: { id, name } \| null`. Whole-list sessions have `store: null` and `is_other_store: false`. | [`shopping-sessions.service.ts`](../../src/lib/server/services/shopping-sessions.service.ts) |
| Base-list item usual store | `PATCH /base-list-items/{itemId}` accepts `usual_store_id` (UUID or null). This field must be the only field in the PATCH (`422` if combined); a store or item outside the caller's scope returns `404`. The response adds `usual_store: { id, name, source } \| null` and `other_stores: [{ id, name, purchase_count }]`, with the usual store omitted from `other_stores`. | [`base-list.ts`](../../src/lib/validations/base-list.ts), [`base-lists.service.ts`](../../src/lib/server/services/base-lists.service.ts) |
| Base-list item store summary | `GET /base-lists/{baseListId}` adds `usual_store` and `other_stores` to each item. `other_stores` is ordered by purchase count descending, then most recent purchase; raw statistics rows are not returned. Collaborators may see `usual_store: null` and `other_stores: []` when RLS hides the store data. | [`base-lists.service.ts`](../../src/lib/server/services/base-lists.service.ts) |
| Session update (PATCH) | Optional `name` 1–100, `status` (only `active`; `completed` returns `422` and points to the complete operation), positive `total_amount`, `general_notes` up to 1000. `sync_to_base` is stripped. | [`shopping-session.ts`](../../src/lib/validations/shopping-session.ts) |
| Session complete | Optional positive `total_amount`, `general_notes` up to 1000. `sync_to_base` is deprecated: accepted with any boolean, ignored, completion always syncs. | [`shopping-session.ts`](../../src/lib/validations/shopping-session.ts) |
| Ticket upload | Multipart repeated `files`: 1–3 images, each at most 10 MiB. Optional `store_name` (raw text, whitespace collapsed, at most 100 characters, blank treated as absent) is validated with Zod before any photo is stored (`422` otherwise); when it is absent, OCR fills it from the receipt header. The service also reads an optional `group_id`; file checks are manual. The web form no longer uses this path: it resizes each photo to JPEG (2000 px, 0.8, no EXIF/GPS) in a Web Worker, declares the checksums with a JSON `POST /api/v1/tickets`, uploads each photo straight to S3 and calls `uploads:complete`, renewing links with `POST /tickets/{id}/uploads` when one expires. | [`uploadTicket`](../../src/lib/server/services/tickets.service.ts), [`uploadTicketFieldsSchema`](../../src/lib/validations/ticket.ts) |
| Ticket upload to S3 | `POST /tickets` with `Content-Type: application/json` and a body of `page_count` (1–3), `sha256` (one lowercase hex SHA-256 per photo, all different, as many as `page_count`) and the optional `store_name`, `group_id` and `shopping_session_id` of the multipart upload. Returns `201` with `{ "data": { "ticket_id", "uploads": [{ "page_index", "role", "url", "fields", "expires_at" }] } }`. Send each photo to its `url` as `multipart/form-data` with every entry of `fields` first and the file last (JPEG, 1 byte to 10 MiB, matching its checksum); S3 refuses anything else, and the link expires after 5 minutes. A person who already has 3 receipts waiting for photos gets `409 LIMIT_EXCEEDED`; a trip or group that is not the caller's gets `404`; invalid bodies get `422`. | [`createReceiptUpload`](../../src/lib/server/services/receipt-upload.service.ts), [`createReceiptUploadSchema`](../../src/lib/validations/receipt-upload.ts) |
| Upload retry | `POST /tickets/{ticketId}/uploads` with no body. Returns `{ "data": { "ticket_id", "uploads": [{ "page_index", "role", "url", "fields", "expires_at" }] } }` with a link only for each photo that is missing in S3 or does not match its declared size or checksum; `uploads` is empty when every photo is stored, and `uploads:complete` is the next call. A receipt that is not waiting for photos returns `409`, one that is not the caller's `404`. | [`refreshReceiptUpload`](../../src/lib/server/services/receipt-upload.service.ts), [`uploads handler`](../../src/app/api/v1/tickets/[ticketId]/uploads/route.ts) |
| Upload complete | `POST /tickets/{ticketId}/uploads:complete` with no body. Checks in S3 that every declared photo exists with its declared checksum and size, moves the receipt to `queued` and sends one message to the reader. Returns `202` with `{ "data": { "ticket_id", "status": "queued" } }`; when the receipt is already past `pending_upload` it returns its current `status` without sending anything. A photo that is absent or does not match returns `409 CONFLICT` with `details: { "missing_pages": [page_index], "invalid_pages": [page_index] }`; nothing is queued. A receipt that is not the caller's returns `404`. The route folder is `uploads-complete` because Windows cannot name a folder with a colon; `next.config.ts` rewrites the documented URL to it. | [`completeReceiptUpload`](../../src/lib/server/services/receipt-upload.service.ts), [`uploads-complete handler`](../../src/app/api/v1/tickets/[ticketId]/uploads-complete/route.ts) |
| Ticket PATCH | At least one of `store_id` (UUID or null) and `group_id` (UUID or null). `store_id` assigns one of the caller's stores and remembers the receipt's raw store name as an alias of it, or clears it with null (the store is kept); a store or receipt that is missing or someone else's returns `404`. | [`updateTicketSchema`](../../src/lib/validations/ticket.ts), [`ticket handler`](../../src/app/api/v1/tickets/[ticketId]/route.ts) |
| Receipt matches | Optional query `base_list_id` (UUID; invalid values return `422`). When supplied, it must be the caller's list (`404` otherwise). When omitted, the target is chosen in order: the receipt's own list if still owned by the caller; the most recently used list on one of the caller's receipts; then the caller's oldest list. If the caller has no list, returns empty `data` and `meta.base_list: null`. Returns `{ "data": [{ "ticket_item_id", "match": "name" \| "alias" \| "none", "base_list_item": { "id", "name" } \| null, "suggestion": { "id", "name" } \| null }], "meta": { "base_list": { "id", "name" } \| null } }`. `suggestion` is an optional likely match for review; it does not change `match` or link the item. | [`matches handler`](../../src/app/api/v1/tickets/[ticketId]/matches/route.ts) |
| Session candidates | No query parameters. Returns `{ "data": [{ "id", "name", "status", "started_at", "completed_at", "store", "base_list", "checked_count", "item_count" }] }` with at most the trip the receipt was uploaded from, whether it is active or completed (there is no time window). Receipts without an origin trip, unread receipts, receipts already added to a list, and trips that already have a receipt from the same confirmed store return an empty list. Other stores remain eligible. | [`session-candidates handler`](../../src/app/api/v1/tickets/[ticketId]/session-candidates/route.ts) |
| Session matches | Query `shopping_session_id` (UUID, required, `422` otherwise). Returns `{ "data": [{ "ticket_item_id", "match": "name" \| "alias" \| "none", "shopping_session_item": { "id", "name", "checked" } \| null }] }` for every receipt line. | [`session-matches handler`](../../src/app/api/v1/tickets/[ticketId]/session-matches/route.ts) |
| Available receipts | Path `sessionId` (UUID; the caller's trip, `404` otherwise). Returns `{ "data": [{ "id", "created_at", "store", "total_amount", "item_count", "selectable", "reason" }] }`, newest first and at most 50: read receipts with no attached trip, not added to a list, uploaded outside any trip or from this one. Different stores are allowed (`selectable: true`, `reason: null`); attach enforces the per-store conflict atomically. This endpoint is retained for compatibility; the trip UI starts a new upload directly. | [`available-receipts handler`](../../src/app/api/v1/shopping-sessions/[sessionId]/available-receipts/route.ts) |
| Attach receipt to session | Strict JSON body: required `shopping_session_id`; optional `links` (`ticket_item_id`, `shopping_session_item_id` UUID or null), `added_item_ids` (UUIDs), and `total_amount` (number ≥ 0 or null). A line cannot be both linked and added. Returns `{ "data": { "completed_now", "matched_count", "checked_now_count", "added_count", "priced_count", "over_limit_count", "replayed" } }`; retrying the same attachment is idempotent and reports `replayed: true`. A receipt uploaded from a trip can only be attached to that trip; a receipt uploaded outside any trip can be attached to any of the caller's trips, however long ago it was completed. Each matched trip item (and its list item) takes the quantity bought, the sum of its receipt lines, instead of adding to the usual one; lines in different units leave quantity and unit alone. Known conflicts return `409 CONFLICT` with `details.reason` and, when available, `details.shopping_session_id`: `RECEIPT_NOT_READ`, `RECEIPT_ATTACHED`, `RECEIPT_ADDED_TO_LIST`, `RECEIPT_NOT_FROM_TRIP`, `SESSION_HAS_STORE_RECEIPT` (one receipt per confirmed store). Foreign or collaborator-only resources return `404`; invalid or unknown body fields return `422`. | [`attach-to-session schema`](../../src/lib/validations/ticket.ts), [`attach handler`](../../src/app/api/v1/tickets/[ticketId]/attach-to-session/route.ts) |
| Merge items | UUID `base_list_id`, 1–200 `items` entries containing UUID `id` and boolean `merge`; path ticket ID takes precedence. Optional `links` (at most 200): `{ "ticket_item_id": "UUID", "base_list_item_id": "UUID" \| null }`, each for a different selected line. An item id makes the line update that item of the list and remembers the line's name as an alias of it in this list; null adds a line that matched a remembered alias as a new item and forgets that alias. A line with the same name as an item cannot be linked. Lines without a link update the item of the same name, else the item of a remembered alias, else create an item; only created items count toward the list limit. Invalid links return `422`, a missing list or receipt `404`, a full list `409 LIMIT_EXCEEDED`, and a receipt already attached to a session `409 CONFLICT` with `details.reason = RECEIPT_ATTACHED`; nothing is written on any error. | [`ticket schemas`](../../src/lib/validations/ticket.ts), [`merge handler`](../../src/app/api/v1/tickets/[ticketId]/merge-to-base-list/route.ts) |
| List from receipt | `name` 1–100 and 1–200 UUID `item_ids`; optional `group_id` UUID with the same rules as list create (default group when omitted, `404` for a group that is not the caller's, `409` when the name is taken); the receipt is linked to the list and its group; path ticket ID takes precedence. An already attached receipt returns `409 CONFLICT` with `details.reason = RECEIPT_ATTACHED`. | [`ticket schemas`](../../src/lib/validations/ticket.ts), [`create-base-list handler`](../../src/app/api/v1/tickets/[ticketId]/create-base-list/route.ts) |
| Receipt/session read fields | `GET /tickets/{ticketId}` adds `total_amount` and `shopping_session: { id, name, status } \| null`; `GET /shopping-sessions/{sessionId}` adds `receipts: [{ id, store, items_count, total_amount, covered_item_ids, lines: [{ shopping_session_item_id, quantity, unit }] }]`; `total_amount` is the confirmed contribution of that receipt and `covered_item_ids` contains only persisted line destinations (historical destinations remain unknown). The deprecated `receipt` field remains the first receipt or null and the linked receipt line price on each session item; completed-session history adds `receipts: [{ id, store, items_count, total_amount }]` and keeps deprecated `receipt` as the first or null. These are additive v1 response fields and clients must ignore unknown fields. | [`tickets.service.ts`](../../src/lib/server/services/tickets.service.ts), [`shopping-sessions.service.ts`](../../src/lib/server/services/shopping-sessions.service.ts) |
| Store create/rename | `name` 1–100 characters after collapsing whitespace; it must contain at least one letter or digit once a branch number such as `#123` is ignored (`422` otherwise). Names are compared ignoring case, accents, spaces, punctuation and branch numbers, so "No Frills", "NOFRILLS" and "No Frills #3127" are the same store: a name that already belongs to another of the caller's stores returns `409 CONFLICT` with `details.store_id`. At `MAX_STORES_PER_USER` stores, create returns `409 LIMIT_EXCEEDED`. A store that is missing or someone else's returns `404`. | [`store.ts`](../../src/lib/validations/store.ts), [`stores.service.ts`](../../src/lib/server/services/stores.service.ts) |
| Store merge | `{ "source_store_id": "UUID" }`; the path store is the one that remains. The same id on both sides returns `422`; either store missing or someone else's returns `404`. Responds with the remaining store and its new `receipt_count`. | [`store.ts`](../../src/lib/validations/store.ts) |
| Experimental invite | Optional `expires_in_days` integer 1–30 and `max_uses` integer 1–100. Empty JSON object is accepted. | [`sharing.ts`](../../src/lib/validations/sharing.ts) |

Example creation request: `POST /api/v1/groups` with `Content-Type: application/json` and
`{ "name": "Weekly Shopping", "description": "Reusable household lists" }`.
Example upload response: `202` with `{ "data": { "ticketId": "opaque-ticket-id" } }`.
Examples contain no real identifiers or credentials. See [limits](limits.md) for centralized values.

## Compatibility and migration

| Existing route | Successor | Current behavior |
| --- | --- | --- |
| `POST /api/upload-ticket` | `POST /api/v1/tickets` | Legacy `202` returns bare `{ "ticketId": "..." }`; v1 wraps `data`. Legacy errors are `{ "error": "message" }`. |
| `GET /api/tickets/{ticketId}/status` | `GET /api/v1/tickets/{ticketId}/status` | Legacy returns bare status; v1 wraps `data`. |
| `GET /api/v1/shopping-sessions/active` | `GET /api/v1/shopping-sessions?status=active` | Deprecated headers are emitted. |
| `POST /api/v1/shopping-sessions/{sessionId}/cancel` | `DELETE /api/v1/shopping-sessions/{sessionId}` | Deprecated POST returns `{ "data": { "success": true } }`; DELETE returns `204`. |
| `POST /api/v1/tickets/{ticketId}/assign-group` | `PATCH /api/v1/tickets/{ticketId}` | Deprecated body uses `groupId`; successor uses `group_id` and accepts null. |
| `sync_to_base` field of `POST /api/v1/shopping-sessions/{sessionId}/complete` | None: completion always syncs | Deprecated since PRD v3 Phase 1 (2026-10-23). The field is still accepted but ignored, so a client sending `false` now gets the sync as well. No `Deprecation`/`Sunset` headers are emitted for a field. Clients should stop sending it. Introduce a new major version before reinstating an opt-out. |

Lists without groups (PRD v3 Phase 2, 2026-10-24). Compatible changes inside v1, no new major version and no deprecation headers:

- `group_id` is optional on `POST /api/v1/base-lists` and `POST /api/v1/tickets/{ticketId}/create-base-list`. Without it the
  list is stored in the caller's implicit default group (`ensure_default_group`, created on first use, also for accounts
  that already had lists). Clients that still send it keep working.
- `GET /api/v1/base-lists` adds `notes` and `created_at`; the order is name, then creation date. Clients must ignore unknown fields.
- A supplied `group_id` must belong to the caller: `404 NOT_FOUND` ("Group not found") for a group that is missing or someone
  else's. Before this change the database did not check it, so a list could be inserted into another user's group.
- The `409 CONFLICT` for a duplicate list name now applies across all of the caller's lists, not only within one group, and
  `create-base-list` now checks the name too. Existing lists that share a name keep working and are never renamed.
- `/groups*`, `PATCH /tickets/{ticketId}` with `group_id` and `GET /tickets` (still returning `group`) are unchanged.

Source: [`default-group.service.ts`](../../src/lib/server/services/default-group.service.ts),
[`find-list-by-name.ts`](../../src/lib/server/services/find-list-by-name.ts),
[`base-lists.service.ts`](../../src/lib/server/services/base-lists.service.ts) and the
[migration](../../supabase/migrations/20261024000000_ensure_default_group.sql).

Default Pantry on demand (2026-11-18). Compatible addition inside v1, no new major version and no deprecation headers:

- `POST /api/v1/base-lists/default-pantry` takes no body and needs a session (`401` otherwise). `outcome` is `created` (`201`:
  a new empty "Pantry" in the implicit default group, marked as the default), `adopted` (`200`: the account already had a list
  named "Pantry", compared ignoring case, and only its default marker was set; with several, the oldest) or `existing`
  (`200`: a default list already existed, nothing changed). It is safe to repeat and to send twice at once. A database
  failure is a generic `500` ("We couldn’t set up your Pantry. Try again.").
- Accounts created before the first-visit Pantry use it to get one; the automatic first-visit provisioning is unchanged.

Source: [`default-pantry.service.ts`](../../src/lib/server/services/default-pantry.service.ts),
[`route.ts`](../../src/app/api/v1/base-lists/default-pantry/route.ts) and the
[migration](../../supabase/migrations/20261118160000_create_default_pantry.sql).

Stores (PRD v3 Phase 3, 2026-10-25). Compatible changes inside v1, no new major version and no deprecation headers:

- New resources `/stores`, `/stores/{storeId}`, `/stores/{storeId}/merge` and the read `/tickets/{ticketId}/matches` (above).
- `PATCH /tickets/{ticketId}` accepts `store_id`. For Spending, send only `{ "include_in_spending": true }` or `false` in the same field. The response returns the saved boolean in `data.include_in_spending`. The preference defaults to false and applies to the caller's standalone receipts. Enabling requires a recorded total.
- `merge-to-base-list` accepts optional `links`. Without `links` a merge only
  differs from before when the list has remembered aliases, and those exist only after the caller linked lines with the new
  field, so existing clients see no change.
- Receipt reads add `store_id`, `store` and (single receipt) `store_suggestion`; clients must ignore unknown fields.
- `store_name` on upload stays optional but is now validated (`422` over 100 characters instead of being stored as sent). It
  keeps its meaning (raw store text) and is filled by OCR when absent.
- `merge-to-base-list` errors are now mapped: a full list returns `409 LIMIT_EXCEEDED` and a missing list or receipt `404`
  (both were `500` with the database message), and other database errors return a generic `500` message. Store responses never include the owner id or the internal normalized key. Example:
`POST /api/v1/stores` with `{ "name": "No Frills" }` returns `201`, `Location: /api/v1/stores/opaque-store-id` and
`{ "data": { "id": "opaque-store-id", "name": "No Frills", "receipt_count": 0, "created_at": "…", "updated_at": "…" } }`.
Source: [`stores.service.ts`](../../src/lib/server/services/stores.service.ts), [`rpc-errors.ts`](../../src/lib/server/services/rpc-errors.ts)
and the [migration](../../supabase/migrations/20261025000000_stores_foundation.sql).

Store tags and scoped sessions (PRD v3 Phase 3, 2026-10-27). Compatible additions inside v1, no new major version and
no deprecation headers:

- `POST /shopping-sessions` accepts optional `store_id`; omitting it or sending `null` preserves whole-list shopping.
  A second active session for the same account returns `409 CONFLICT` with `details.activeSessionId` and the message
  "Finish your current trip before starting another." Clients should use the detail field to resume and ignore
  unknown response fields.
- Session reads and history add `store` and item `is_other_store`; list reads add each item's `usual_store` and
  `other_stores`. Clients must ignore these new fields. Store statistics are not exposed as raw rows.
- `PATCH /base-list-items/{itemId}` accepts `usual_store_id` alone to set a manual tag or `null` to return the item to
  automatic selection. Existing item fields and their meanings are unchanged.
- The limit also applies per list for collaboration. Existing active sessions
  and history are not backfilled or rewritten by the additive migration.
- Apply the account guard migration before releasing the UI and API changes. Once all existing duplicate active
  trips have been completed manually, promote `supabase/finalize-one-active-trip-per-account.sql` to a versioned migration.
  The final migration aborts if any account still has duplicate active trips.

Source: the [store-tags-and-scoped-sessions change](../../openspec/changes/archive/2026-10-27-store-tags-and-scoped-sessions/design.md),
[`shopping-sessions.service.ts`](../../src/lib/server/services/shopping-sessions.service.ts),
[`base-lists.service.ts`](../../src/lib/server/services/base-lists.service.ts) and the
[migration](../../supabase/migrations/20261027000000_store_tags_and_scoped_sessions.sql). The migration has not been
applied to a database as part of this implementation.

Session completion contract: `POST /api/v1/shopping-sessions/{sessionId}/complete` returns `200` with
`{ "data": { "success": true, "sync": { "new_count": 0, "updated_count": 0, "skipped_count": 0, "over_limit_count": 0 } } }`.
`over_limit_count` is the part of `skipped_count` that did not fit in the list (a full list never blocks completion);
clients must ignore unknown fields. A session that is not active returns `409 CONFLICT` without effects, which makes a
repeated request safe; a session of another user returns `404 NOT_FOUND`; any other failure returns `500 INTERNAL_ERROR`
with a generic message and leaves the session active. Source:
[`complete-session-rpc.ts`](../../src/lib/server/services/complete-session-rpc.ts) and the
[migration](../../supabase/migrations/20261023000000_pantry_defaults_and_session_completion.sql).

All five aliases emit `Deprecation: true`, a successor `Link`, and `Sunset: Sat, 05 Dec 2026 05:59:59 GMT` by default (Fri, 04 Dec 2026 at 23:59:59 UTC−6). `API_LEGACY_SUNSET` can override the announcement. Each alias stays available until its announced date has passed and production telemetry shows 30 consecutive days without real calls to that alias. The `api.legacy_request` event records the route template and HTTP status. See the [verification record](../../openspec/changes/canonicalize-versioned-api/verification.md).

`GET /api/health` is an operational endpoint outside the product versioned envelope. It returns status, timestamp,
API/database checks, and `200` or `503`. See the [deployment checks](../runbooks/deploy.md#publish-and-check).

Store-price memory: base-list item responses retain numeric `store_prices` and add optional `purchase_count` to each row. Additive `store_history` includes each visible store with nullable `last_price`, purchase count, last-purchase and last-price dates, quantity and unit. Stores without a receipt price remain visible; a manually chosen usual store can have zero purchases. These reads do not update learning or the usual store.

### Empty receipt attachment (v4 corrective audit)

POST /api/v1/tickets/{ticketId}/attach-to-session rejects a historical completed receipt with total_items = 0 using 422 VALIDATION_ERROR before calling the attachment RPC. The existing error envelope is unchanged. The 409 SESSION_HAS_STORE_RECEIPT reason remains a permanent conflict: the UI explains it and offers View Trip Receipts / Close Review rather than a transient Retry.
