-- Async receipt reading pipeline, step 1 of 3: new ocr_status values.
--
-- Additive only: it adds four enum values and touches no row, column or constraint.
-- It lives in its own migration because a value added with ALTER TYPE ... ADD VALUE cannot be used
-- in the same transaction that adds it; the next migrations reference these values.
--
-- 'pending' and 'processing' stay: the synchronous path keeps using them until it is retired.

ALTER TYPE public.ocr_status ADD VALUE IF NOT EXISTS 'pending_upload';
ALTER TYPE public.ocr_status ADD VALUE IF NOT EXISTS 'queued';
ALTER TYPE public.ocr_status ADD VALUE IF NOT EXISTS 'needs_review';
ALTER TYPE public.ocr_status ADD VALUE IF NOT EXISTS 'paused_budget';
