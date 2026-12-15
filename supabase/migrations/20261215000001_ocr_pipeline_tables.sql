-- Async receipt reading pipeline, step 2 of 3: columns and tables.
--
-- Additive only, and nothing here can remove or rewrite a record:
--   * ADD COLUMN with a constant default or NULL: existing rows keep every value they have.
--   * CREATE TABLE for four new tables; their foreign keys point at tickets/auth.users with
--     ON DELETE CASCADE, so they disappear with their owner, never the other way around.
--   * possible_duplicate_of uses ON DELETE SET NULL: deleting a receipt clears the mark on another one.
--   * No UPDATE, DELETE, DROP or TRUNCATE touches existing data.

-- =============================================
-- tickets: new columns
-- =============================================
ALTER TABLE public.tickets
  ADD COLUMN IF NOT EXISTS image_storage TEXT NOT NULL DEFAULT 'supabase'
    CHECK (image_storage IN ('supabase', 's3')),
  ADD COLUMN IF NOT EXISTS page_count SMALLINT NULL
    CHECK (page_count IS NULL OR page_count BETWEEN 1 AND 3),
  ADD COLUMN IF NOT EXISTS review_reason TEXT NULL,
  ADD COLUMN IF NOT EXISTS purchase_date_needs_confirmation BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS possible_duplicate_of UUID NULL
    REFERENCES public.tickets(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS currency TEXT NULL
    CHECK (currency IS NULL OR currency ~ '^[A-Z]{3}$'),
  ADD COLUMN IF NOT EXISTS extractor_version TEXT NULL,
  ADD COLUMN IF NOT EXISTS claimed_until TIMESTAMPTZ NULL;

COMMENT ON COLUMN public.tickets.image_storage IS 'Where the photos live: supabase (legacy bucket) or s3 (async pipeline).';
COMMENT ON COLUMN public.tickets.claimed_until IS 'Lease of the worker reading this receipt; an expired lease lets another worker claim it.';
COMMENT ON COLUMN public.tickets.review_reason IS 'Why a receipt is needs_review (for example a doubtful page order).';

-- The reconciler looks for receipts stuck in queue or reading; keep that scan cheap.
CREATE INDEX IF NOT EXISTS idx_tickets_pipeline_pending
  ON public.tickets (ocr_status, claimed_until)
  WHERE ocr_status IN ('queued', 'processing', 'paused_budget');

CREATE INDEX IF NOT EXISTS idx_tickets_possible_duplicate_of
  ON public.tickets (possible_duplicate_of)
  WHERE possible_duplicate_of IS NOT NULL;

-- =============================================
-- ticket_pages: one row per uploaded photo
-- =============================================
CREATE TABLE IF NOT EXISTS public.ticket_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  page_index SMALLINT NOT NULL CHECK (page_index BETWEEN 0 AND 2),
  storage_key TEXT NOT NULL,
  sha256 TEXT NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  role TEXT NULL CHECK (role IS NULL OR role IN ('full', 'start', 'middle', 'end')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (ticket_id, page_index)
);

-- Used to find a photo identical to one in another receipt of the same person.
CREATE INDEX IF NOT EXISTS idx_ticket_pages_sha256 ON public.ticket_pages (sha256);

ALTER TABLE public.ticket_pages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view pages of their tickets"
  ON public.ticket_pages FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.tickets
    WHERE tickets.id = ticket_pages.ticket_id AND tickets.user_id = auth.uid()
  ));

CREATE POLICY "Users can create pages in their tickets"
  ON public.ticket_pages FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.tickets
    WHERE tickets.id = ticket_pages.ticket_id AND tickets.user_id = auth.uid()
  ));

-- =============================================
-- extraction_attempts: one row per reading run (also the idempotency and budget ledger)
-- =============================================
-- attempt_key = sha256(pages hashes + extractor_version + manual retry count). A redelivered message
-- or a re-claim after an expired lease reuses the same row, so quota and budget are charged once.
-- Never stores photos, signed links or receipt text.
CREATE TABLE IF NOT EXISTS public.extraction_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  attempt_key TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'live' CHECK (mode IN ('live', 'shadow')),
  status TEXT NOT NULL DEFAULT 'claimed' CHECK (status IN ('claimed', 'completed', 'failed')),
  quota_counted BOOLEAN NOT NULL DEFAULT false,
  budget_period DATE NULL,
  reserved_usd NUMERIC(10, 6) NOT NULL DEFAULT 0 CHECK (reserved_usd >= 0),
  actual_usd NUMERIC(10, 6) NULL CHECK (actual_usd IS NULL OR actual_usd >= 0),
  input_tokens INTEGER NULL CHECK (input_tokens IS NULL OR input_tokens >= 0),
  output_tokens INTEGER NULL CHECK (output_tokens IS NULL OR output_tokens >= 0),
  providers JSONB NULL,
  error_code TEXT NULL,
  settled_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (ticket_id, attempt_key)
);

ALTER TABLE public.extraction_attempts ENABLE ROW LEVEL SECURITY;
-- No policies on purpose: only the worker (service role, which bypasses RLS) reads or writes it.

-- =============================================
-- ocr_user_usage: receipts read per person per day
-- =============================================
CREATE TABLE IF NOT EXISTS public.ocr_user_usage (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  usage_date DATE NOT NULL,
  tickets_read INTEGER NOT NULL DEFAULT 0 CHECK (tickets_read >= 0),
  PRIMARY KEY (user_id, usage_date)
);

ALTER TABLE public.ocr_user_usage ENABLE ROW LEVEL SECURITY;
-- No policies: service role only.

-- =============================================
-- ocr_budget_periods: global AI spend per month
-- =============================================
CREATE TABLE IF NOT EXISTS public.ocr_budget_periods (
  period_start DATE PRIMARY KEY,
  limit_usd NUMERIC(10, 4) NOT NULL CHECK (limit_usd >= 0),
  actual_usd NUMERIC(12, 6) NOT NULL DEFAULT 0 CHECK (actual_usd >= 0),
  reserved_usd NUMERIC(12, 6) NOT NULL DEFAULT 0 CHECK (reserved_usd >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.ocr_budget_periods ENABLE ROW LEVEL SECURITY;
-- No policies: service role only.
