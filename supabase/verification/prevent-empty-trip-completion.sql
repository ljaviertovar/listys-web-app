-- Protects: an empty trip cannot be recorded as a purchase, while valid completion and cancellation still work.
-- Run only against an explicitly approved non-production database after the migration is applied.
BEGIN;
CREATE TEMP TABLE verification_results (check_name TEXT, ok BOOLEAN, detail TEXT) ON COMMIT DROP;
GRANT ALL ON verification_results TO PUBLIC;

DO $$
DECLARE
  owner_id UUID := gen_random_uuid();
  group_id UUID;
  list_id UUID;
  empty_trip_id UUID;
  purchased_trip_id UUID;
  code TEXT;
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  VALUES (owner_id, 'authenticated', 'authenticated', owner_id || '@verify.invalid');
  INSERT INTO public.groups (user_id, name) VALUES (owner_id, 'Empty trip verification') RETURNING id INTO group_id;
  INSERT INTO public.base_lists (group_id, user_id, name)
  VALUES (group_id, owner_id, 'Empty trip verification') RETURNING id INTO list_id;
  INSERT INTO public.shopping_sessions (user_id, base_list_id, name, status)
  VALUES (owner_id, list_id, 'Empty trip', 'active') RETURNING id INTO empty_trip_id;
  INSERT INTO public.shopping_session_items (shopping_session_id, name, checked)
  VALUES (empty_trip_id, 'Unchecked item', FALSE);
  INSERT INTO public.shopping_sessions (user_id, base_list_id, name, status)
  VALUES (owner_id, list_id, 'Purchased trip', 'active') RETURNING id INTO purchased_trip_id;
  INSERT INTO public.shopping_session_items (shopping_session_id, name, normalized_name, checked)
  VALUES (purchased_trip_id, 'Purchased item', 'purchased item', TRUE);

  PERFORM set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::TEXT, TRUE);
  SET LOCAL ROLE authenticated;

  BEGIN
    UPDATE public.shopping_sessions SET status = 'completed' WHERE id = empty_trip_id;
    INSERT INTO verification_results VALUES ('empty trip completion is rejected', FALSE, 'no exception');
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS code = RETURNED_SQLSTATE;
    INSERT INTO verification_results VALUES ('empty trip completion is rejected', code = 'P0001', code);
  END;

  INSERT INTO verification_results
  SELECT 'empty trip remains active after rejection', status = 'active', status::TEXT
  FROM public.shopping_sessions WHERE id = empty_trip_id;

  PERFORM * FROM public.complete_shopping_session(purchased_trip_id, NULL, NULL, 250);
  INSERT INTO verification_results
  SELECT 'trip with a purchased item completes', status = 'completed', status::TEXT
  FROM public.shopping_sessions WHERE id = purchased_trip_id;

  DELETE FROM public.shopping_sessions WHERE id = empty_trip_id AND user_id = owner_id;
  INSERT INTO verification_results VALUES ('empty trip can be cancelled', NOT EXISTS (
    SELECT 1 FROM public.shopping_sessions WHERE id = empty_trip_id
  ), 'empty trip deleted');
END;
$$;

TABLE verification_results;
ROLLBACK;
