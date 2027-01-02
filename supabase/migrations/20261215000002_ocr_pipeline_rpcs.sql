-- Async receipt reading pipeline, step 3 of 3: worker RPCs.
--
-- Only creates functions and grants; it does not touch any existing row or object.
-- Every function runs in a single transaction and is idempotent per (ticket_id, attempt_key), so a
-- redelivered SQS message or a worker that crashes midway cannot charge twice or leave half a receipt.
--
-- Lock order is always: tickets row -> extraction_attempts row -> ocr_budget_periods row.
--
-- Execution is granted to service_role only (the worker). Supabase grants EXECUTE on new public
-- functions to anon and authenticated by default, so it is revoked explicitly.
--
-- complete_ticket_extraction deletes and re-inserts ticket_items of ONE receipt inside the same
-- transaction that inserts the new lines. If anything raises, the delete rolls back and the previous
-- lines survive. A 'failed' outcome never touches ticket_items.

-- ---------------------------------------------
-- Internal helper: park a receipt until there is quota or budget again
-- ---------------------------------------------
CREATE OR REPLACE FUNCTION public.pause_ticket_for_budget(p_ticket_id UUID)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.tickets
  SET ocr_status = 'paused_budget', claimed_until = NULL
  WHERE id = p_ticket_id AND ocr_status = 'processing';
$$;

-- ---------------------------------------------
-- claim_ticket_extraction: take a receipt if it is queued, or its lease expired
-- ---------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_ticket_extraction(p_ticket_id UUID, p_lease_ms INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ticket public.tickets%ROWTYPE;
  v_key TEXT;
  v_attempt_status TEXT;
BEGIN
  IF p_lease_ms IS NULL OR p_lease_ms <= 0 THEN
    RAISE EXCEPTION 'lease must be positive' USING ERRCODE = '22023';
  END IF;

  UPDATE public.tickets
  SET ocr_status = 'processing',
      claimed_until = NOW() + make_interval(secs => p_lease_ms / 1000.0)
  WHERE id = p_ticket_id
    AND (
      ocr_status = 'queued'
      OR (ocr_status = 'processing' AND claimed_until IS NOT NULL AND claimed_until < NOW())
    )
  RETURNING * INTO v_ticket;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('claimed', false);
  END IF;

  SELECT encode(sha256(convert_to(
    COALESCE(string_agg(tp.sha256, ',' ORDER BY tp.page_index), '')
      || '|' || COALESCE(v_ticket.extractor_version, '')
      || '|' || v_ticket.ocr_attempts::TEXT,
    'UTF8')), 'hex')
  INTO v_key
  FROM public.ticket_pages tp
  WHERE tp.ticket_id = p_ticket_id;

  INSERT INTO public.extraction_attempts (ticket_id, attempt_key)
  VALUES (p_ticket_id, v_key)
  ON CONFLICT (ticket_id, attempt_key) DO UPDATE
    SET status = 'claimed'
    WHERE public.extraction_attempts.status = 'failed';

  SELECT status INTO v_attempt_status
  FROM public.extraction_attempts
  WHERE ticket_id = p_ticket_id AND attempt_key = v_key;

  RETURN jsonb_build_object(
    'claimed', true,
    'attempt_key', v_key,
    'attempt_status', v_attempt_status,
    'user_id', v_ticket.user_id,
    'page_count', v_ticket.page_count,
    'claimed_until', v_ticket.claimed_until
  );
END;
$$;

-- ---------------------------------------------
-- consume_ocr_user_quota: one receipt per attempt counts once against the daily limit
-- ---------------------------------------------
CREATE OR REPLACE FUNCTION public.consume_ocr_user_quota(
  p_ticket_id UUID,
  p_attempt_key TEXT,
  p_daily_limit INTEGER
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_attempt public.extraction_attempts%ROWTYPE;
  v_user UUID;
  v_date DATE := (NOW() AT TIME ZONE 'UTC')::DATE;
BEGIN
  SELECT * INTO v_attempt FROM public.extraction_attempts
  WHERE ticket_id = p_ticket_id AND attempt_key = p_attempt_key
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'attempt not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_attempt.quota_counted THEN
    RETURN TRUE;
  END IF;

  SELECT user_id INTO v_user FROM public.tickets WHERE id = p_ticket_id;

  INSERT INTO public.ocr_user_usage (user_id, usage_date, tickets_read)
  VALUES (v_user, v_date, 0)
  ON CONFLICT (user_id, usage_date) DO NOTHING;

  -- The conditional UPDATE is atomic under the row lock: parallel callers can never pass the limit.
  UPDATE public.ocr_user_usage
  SET tickets_read = tickets_read + 1
  WHERE user_id = v_user AND usage_date = v_date AND tickets_read < p_daily_limit;

  IF NOT FOUND THEN
    PERFORM public.pause_ticket_for_budget(p_ticket_id);
    RETURN FALSE;
  END IF;

  UPDATE public.extraction_attempts SET quota_counted = TRUE WHERE id = v_attempt.id;
  RETURN TRUE;
END;
$$;

-- ---------------------------------------------
-- reserve_ocr_budget: hold the worst-case cost of this attempt against the monthly limit
-- ---------------------------------------------
CREATE OR REPLACE FUNCTION public.reserve_ocr_budget(
  p_ticket_id UUID,
  p_attempt_key TEXT,
  p_worst_case_usd NUMERIC,
  p_limit_usd NUMERIC
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_attempt public.extraction_attempts%ROWTYPE;
  v_period DATE := date_trunc('month', NOW() AT TIME ZONE 'UTC')::DATE;
  v_budget public.ocr_budget_periods%ROWTYPE;
BEGIN
  IF p_worst_case_usd IS NULL OR p_worst_case_usd < 0 OR p_limit_usd IS NULL OR p_limit_usd < 0 THEN
    RAISE EXCEPTION 'invalid budget amounts' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_attempt FROM public.extraction_attempts
  WHERE ticket_id = p_ticket_id AND attempt_key = p_attempt_key
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'attempt not found' USING ERRCODE = 'P0002';
  END IF;

  -- Already reserved by an earlier delivery of the same attempt: keep that single reservation.
  IF v_attempt.budget_period IS NOT NULL THEN
    RETURN TRUE;
  END IF;

  INSERT INTO public.ocr_budget_periods (period_start, limit_usd)
  VALUES (v_period, p_limit_usd)
  ON CONFLICT (period_start) DO NOTHING;

  SELECT * INTO v_budget FROM public.ocr_budget_periods
  WHERE period_start = v_period
  FOR UPDATE;

  IF v_budget.actual_usd + v_budget.reserved_usd + p_worst_case_usd > p_limit_usd THEN
    PERFORM public.pause_ticket_for_budget(p_ticket_id);
    RETURN FALSE;
  END IF;

  UPDATE public.ocr_budget_periods
  SET reserved_usd = reserved_usd + p_worst_case_usd, limit_usd = p_limit_usd, updated_at = NOW()
  WHERE period_start = v_period;

  UPDATE public.extraction_attempts
  SET budget_period = v_period, reserved_usd = p_worst_case_usd
  WHERE id = v_attempt.id;

  RETURN TRUE;
END;
$$;

-- ---------------------------------------------
-- settle_ocr_budget: replace the reservation with the real cost (once)
-- ---------------------------------------------
CREATE OR REPLACE FUNCTION public.settle_ocr_budget(
  p_ticket_id UUID,
  p_attempt_key TEXT,
  p_actual_usd NUMERIC,
  p_input_tokens INTEGER DEFAULT NULL,
  p_output_tokens INTEGER DEFAULT NULL,
  p_providers JSONB DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_attempt public.extraction_attempts%ROWTYPE;
BEGIN
  IF p_actual_usd IS NULL OR p_actual_usd < 0 THEN
    RAISE EXCEPTION 'invalid actual cost' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_attempt FROM public.extraction_attempts
  WHERE ticket_id = p_ticket_id AND attempt_key = p_attempt_key
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'attempt not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_attempt.settled_at IS NOT NULL THEN
    RETURN;
  END IF;

  IF v_attempt.budget_period IS NOT NULL THEN
    PERFORM 1 FROM public.ocr_budget_periods WHERE period_start = v_attempt.budget_period FOR UPDATE;
    UPDATE public.ocr_budget_periods
    SET reserved_usd = GREATEST(reserved_usd - v_attempt.reserved_usd, 0),
        actual_usd = actual_usd + p_actual_usd,
        updated_at = NOW()
    WHERE period_start = v_attempt.budget_period;
  END IF;

  UPDATE public.extraction_attempts
  SET actual_usd = p_actual_usd,
      input_tokens = p_input_tokens,
      output_tokens = p_output_tokens,
      providers = p_providers,
      settled_at = NOW()
  WHERE id = v_attempt.id;
END;
$$;

-- ---------------------------------------------
-- complete_ticket_extraction: write the result of a reading in one transaction
-- ---------------------------------------------
-- payload: { status: 'completed' | 'needs_review' | 'failed',
--            error?, review_reason?, store_name?, purchase_date?, purchase_date_needs_confirmation?,
--            total_amount?, currency?,
--            items?: [{ name, quantity?, price?, unit?, category? }] }
CREATE OR REPLACE FUNCTION public.complete_ticket_extraction(
  p_ticket_id UUID,
  p_attempt_key TEXT,
  p_payload JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ticket public.tickets%ROWTYPE;
  v_attempt public.extraction_attempts%ROWTYPE;
  v_status TEXT := p_payload->>'status';
  v_items INTEGER := 0;
  v_date DATE;
BEGIN
  IF v_status NOT IN ('completed', 'needs_review', 'failed') THEN
    RAISE EXCEPTION 'invalid status %', v_status USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_ticket FROM public.tickets WHERE id = p_ticket_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ticket not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_attempt FROM public.extraction_attempts
  WHERE ticket_id = p_ticket_id AND attempt_key = p_attempt_key
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'attempt not found' USING ERRCODE = 'P0002';
  END IF;

  -- Double delivery: the first completion wins, later ones change nothing.
  IF v_attempt.status = 'completed' THEN
    RETURN jsonb_build_object('applied', false, 'reason', 'already_completed');
  END IF;

  IF v_ticket.ocr_status <> 'processing' THEN
    RETURN jsonb_build_object('applied', false, 'reason', 'not_processing');
  END IF;

  IF v_status = 'failed' THEN
    UPDATE public.tickets
    SET ocr_status = 'failed',
        ocr_error = LEFT(COALESCE(p_payload->>'error', 'Reading failed'), 500),
        processed_at = NOW(),
        claimed_until = NULL
    WHERE id = p_ticket_id;

    UPDATE public.extraction_attempts
    SET status = 'failed', error_code = LEFT(p_payload->>'error_code', 100)
    WHERE id = v_attempt.id;

    RETURN jsonb_build_object('applied', true, 'status', 'failed');
  END IF;

  DELETE FROM public.ticket_items WHERE ticket_id = p_ticket_id;

  INSERT INTO public.ticket_items (ticket_id, name, quantity, price, unit, category)
  SELECT p_ticket_id, x.name, COALESCE(x.quantity, 1), x.price, x.unit, x.category
  FROM jsonb_to_recordset(COALESCE(p_payload->'items', '[]'::JSONB))
    AS x(name TEXT, quantity NUMERIC, price NUMERIC, unit TEXT, category TEXT);
  GET DIAGNOSTICS v_items = ROW_COUNT;

  v_date := NULLIF(p_payload->>'purchase_date', '')::DATE;

  UPDATE public.tickets
  SET ocr_status = v_status::public.ocr_status,
      review_reason = CASE WHEN v_status = 'needs_review' THEN p_payload->>'review_reason' ELSE NULL END,
      total_items = v_items,
      total_amount = NULLIF(p_payload->>'total_amount', '')::NUMERIC,
      currency = NULLIF(p_payload->>'currency', ''),
      -- A date the person set by hand is never replaced by a reading.
      purchase_date = CASE WHEN purchase_date_by_user THEN purchase_date ELSE COALESCE(v_date, purchase_date) END,
      purchase_date_needs_confirmation = CASE
        WHEN purchase_date_by_user THEN FALSE
        ELSE COALESCE((p_payload->>'purchase_date_needs_confirmation')::BOOLEAN, FALSE)
      END,
      -- An existing store name is kept.
      store_name = CASE
        WHEN NULLIF(BTRIM(store_name), '') IS NOT NULL THEN store_name
        ELSE NULLIF(BTRIM(p_payload->>'store_name'), '')
      END,
      ocr_error = NULL,
      processed_at = NOW(),
      claimed_until = NULL
  WHERE id = p_ticket_id;

  -- Flag (never block) a receipt that repeats a photo or the same store, date and total.
  UPDATE public.tickets t
  SET possible_duplicate_of = (
    SELECT o.id
    FROM public.tickets o
    WHERE o.user_id = t.user_id
      AND o.id <> t.id
      AND o.ocr_status IN ('completed', 'needs_review')
      AND (
        EXISTS (
          SELECT 1
          FROM public.ticket_pages a
          JOIN public.ticket_pages b ON b.sha256 = a.sha256
          WHERE a.ticket_id = t.id AND b.ticket_id = o.id
        )
        OR (
          t.store_name IS NOT NULL AND t.purchase_date IS NOT NULL AND t.total_amount IS NOT NULL
          AND o.store_name = t.store_name
          AND o.purchase_date = t.purchase_date
          AND o.total_amount = t.total_amount
        )
      )
    ORDER BY o.created_at
    LIMIT 1
  )
  WHERE t.id = p_ticket_id;

  UPDATE public.extraction_attempts
  SET status = 'completed', error_code = NULL
  WHERE id = v_attempt.id;

  RETURN jsonb_build_object('applied', true, 'status', v_status, 'items', v_items);
END;
$$;

-- ---------------------------------------------
-- Grants: the worker (service_role) only
-- ---------------------------------------------
REVOKE ALL ON FUNCTION public.pause_ticket_for_budget(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_ticket_extraction(UUID, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.consume_ocr_user_quota(UUID, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reserve_ocr_budget(UUID, TEXT, NUMERIC, NUMERIC) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.settle_ocr_budget(UUID, TEXT, NUMERIC, INTEGER, INTEGER, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_ticket_extraction(UUID, TEXT, JSONB) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.claim_ticket_extraction(UUID, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.consume_ocr_user_quota(UUID, TEXT, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.reserve_ocr_budget(UUID, TEXT, NUMERIC, NUMERIC) TO service_role;
GRANT EXECUTE ON FUNCTION public.settle_ocr_budget(UUID, TEXT, NUMERIC, INTEGER, INTEGER, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_ticket_extraction(UUID, TEXT, JSONB) TO service_role;
