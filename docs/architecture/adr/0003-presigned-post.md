# ADR 0003: Upload photos with presigned POST

Status: accepted (2026-12).

## Context
Photos must not pass through Next.js, and the size and content of each upload must be limited by the storage itself.

## Decision
The API creates the receipt as `pending_upload` and returns one presigned POST per page: fixed key, size range, SHA-256 checksum, five-minute lifetime. `uploads:complete` checks each object and queues the receipt.

## Alternatives
- Presigned PUT: cannot impose a maximum size.
- Multipart through the API: limited body size on the host and twice the transfer.
- S3 event as the trigger: fires per object and cannot tell that a page is missing.

## Consequences
An upload can stay half done: the receipt screen and the trip card offer to resume it, a person can hold at most three, and the reconciler deletes it after seven days.
