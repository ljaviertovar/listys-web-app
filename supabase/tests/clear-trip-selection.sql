-- Protects: starting a trip consumes its selection without losing other list items.
-- Run against a provisioned local database with ON_ERROR_STOP=1.
BEGIN;
SELECT gen_random_uuid() AS owner_id, gen_random_uuid() AS group_id,
  gen_random_uuid() AS list_id \gset
INSERT INTO auth.users(id) VALUES (:'owner_id');
INSERT INTO public.groups(id, user_id, name) VALUES (:'group_id', :'owner_id', 'Selection fixture');
INSERT INTO public.base_lists(id, user_id, group_id, name)
VALUES (:'list_id', :'owner_id', :'group_id', 'Selection fixture');
INSERT INTO public.base_list_items(base_list_id, name, needed_at) VALUES
  (:'list_id', 'Eggs', now()), (:'list_id', 'Milk', now()), (:'list_id', 'Rice', NULL);
SELECT set_config('request.jwt.claim.sub', :'owner_id', true),
  set_config('test.list_id', :'list_id', true);

DO $$
DECLARE
  trip_id uuid;
  list_id uuid := current_setting('test.list_id')::uuid;
BEGIN
  SELECT (public.start_shopping_session(list_id, 'Selected trip', NULL, true)).id INTO trip_id;
  IF (SELECT count(*) FROM public.shopping_session_items WHERE shopping_session_id = trip_id) <> 2
    OR EXISTS (SELECT 1 FROM public.shopping_session_items WHERE shopping_session_id = trip_id AND name = 'Rice')
    OR EXISTS (SELECT 1 FROM public.base_list_items WHERE base_list_id = list_id AND needed_at IS NOT NULL)
    OR (SELECT count(*) FROM public.base_list_items WHERE base_list_id = list_id) <> 3 THEN
    RAISE EXCEPTION 'Trip selection was not consumed correctly';
  END IF;
END;
$$;
ROLLBACK;
