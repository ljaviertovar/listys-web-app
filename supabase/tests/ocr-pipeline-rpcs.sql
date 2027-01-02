-- Protects: state/concurrency guarantee and wrong money — a redelivered message leaving one set of lines and one budget charge,
-- a failure midway keeping the previous lines, and parallel reservations never passing the limit (see the .sh runner).
-- Run only through supabase/tests/ocr-pipeline-rpcs.sh, against its throwaway database. Fixtures are rolled back.
BEGIN;
CREATE FUNCTION pg_temp.assert_true(ok boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Assertion failed: %', label; END IF; END $$;

SELECT gen_random_uuid() AS owner_id, gen_random_uuid() AS ticket_id \gset
INSERT INTO auth.users(id) VALUES (:'owner_id');
INSERT INTO public.tickets(id, user_id, image_path, image_storage, page_count, ocr_status)
VALUES (:'ticket_id', :'owner_id', 'tickets/fixture', 's3', 1, 'queued');
INSERT INTO public.ticket_pages(ticket_id, page_index, storage_key, sha256)
VALUES (:'ticket_id', 0, 'tickets/fixture/0', repeat('a', 64));

-- First delivery: claim, quota, reservation, completion, settlement.
SELECT public.claim_ticket_extraction(:'ticket_id', 150000)->>'attempt_key' AS k \gset
SELECT pg_temp.assert_true(public.consume_ocr_user_quota(:'ticket_id', :'k', 5), 'quota granted');
SELECT pg_temp.assert_true(public.reserve_ocr_budget(:'ticket_id', :'k', 1, 10), 'budget reserved');
SELECT pg_temp.assert_true((public.complete_ticket_extraction(:'ticket_id', :'k',
  '{"status":"completed","total_amount":"3","items":[{"name":"Milk","price":1},{"name":"Bread","price":2}]}')->>'applied')::boolean, 'first completion applies');
SELECT public.settle_ocr_budget(:'ticket_id', :'k', 0.25);

-- Second delivery of the same message: nothing is claimed, and repeating the steps changes nothing.
SELECT pg_temp.assert_true(NOT (public.claim_ticket_extraction(:'ticket_id', 150000)->>'claimed')::boolean, 'a completed receipt is not claimed again');
SELECT pg_temp.assert_true(public.consume_ocr_user_quota(:'ticket_id', :'k', 5), 'repeated quota is free');
SELECT pg_temp.assert_true(public.reserve_ocr_budget(:'ticket_id', :'k', 1, 10), 'repeated reservation keeps the first');
SELECT pg_temp.assert_true(NOT (public.complete_ticket_extraction(:'ticket_id', :'k',
  '{"status":"completed","items":[{"name":"Other"}]}')->>'applied')::boolean, 'second completion is ignored');
SELECT public.settle_ocr_budget(:'ticket_id', :'k', 0.25);

SELECT pg_temp.assert_true((SELECT count(*) = 2 AND count(*) FILTER (WHERE name = 'Other') = 0 FROM public.ticket_items WHERE ticket_id = :'ticket_id'), 'one set of lines');
SELECT pg_temp.assert_true((SELECT actual_usd = 0.25 AND reserved_usd = 0 FROM public.ocr_budget_periods), 'one budget charge');
SELECT pg_temp.assert_true((SELECT tickets_read = 1 FROM public.ocr_user_usage WHERE user_id = :'owner_id'), 'one quota use');

-- A new reading that fails midway keeps the previous lines.
UPDATE public.tickets SET ocr_status = 'queued', ocr_attempts = 1 WHERE id = :'ticket_id';
SELECT public.claim_ticket_extraction(:'ticket_id', 150000)->>'attempt_key' AS k2 \gset
SELECT set_config('test.ticket_id', :'ticket_id', true), set_config('test.key', :'k2', true);
DO $$ BEGIN
  BEGIN
    -- The second line has no name, so the insert fails after the old lines were deleted.
    PERFORM public.complete_ticket_extraction(current_setting('test.ticket_id')::uuid, current_setting('test.key'),
      '{"status":"completed","items":[{"name":"New"},{"price":1}]}');
    RAISE EXCEPTION 'Assertion failed: a line without a name was accepted';
  EXCEPTION WHEN not_null_violation THEN NULL; END;
END $$;
SELECT pg_temp.assert_true((SELECT count(*) = 2 AND bool_and(name IN ('Milk', 'Bread')) FROM public.ticket_items WHERE ticket_id = :'ticket_id'), 'previous lines survive');
ROLLBACK;
