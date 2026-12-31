-- Non-destructive migration: replaces a function only. No rows change during migration.
-- Starting a checked trip consumes its selected items within the same transaction.
BEGIN;

CREATE OR REPLACE FUNCTION public.start_shopping_session(
  p_base_list_id UUID,
  p_name TEXT,
  p_store_id UUID DEFAULT NULL,
  p_only_needed BOOLEAN DEFAULT FALSE
)
RETURNS public.shopping_sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_session public.shopping_sessions;
  v_needed_ids UUID[];
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  PERFORM 1 FROM public.base_lists bl WHERE bl.id = p_base_list_id AND bl.user_id = v_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Base list not found' USING ERRCODE = 'P0002'; END IF;

  IF p_store_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.stores s WHERE s.id = p_store_id AND s.user_id = v_user_id
  ) THEN RAISE EXCEPTION 'Store not found' USING ERRCODE = 'P0002'; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.base_list_items bli WHERE bli.base_list_id = p_base_list_id) THEN
    RAISE EXCEPTION 'LIST_EMPTY' USING ERRCODE = 'P0001';
  END IF;

  -- Lock the confirmed rows so the copied items and consumed checks agree.
  IF COALESCE(p_only_needed, FALSE) THEN
    SELECT array_agg(locked.id) INTO v_needed_ids
    FROM (
      SELECT bli.id FROM public.base_list_items bli
      WHERE bli.base_list_id = p_base_list_id AND bli.needed_at IS NOT NULL
        AND (p_store_id IS NULL OR bli.usual_store_id = p_store_id OR EXISTS (
          SELECT 1 FROM public.base_list_item_store_stats stats
          WHERE stats.base_list_item_id = bli.id AND stats.store_id = p_store_id
        ))
      FOR UPDATE
    ) locked;
    IF v_needed_ids IS NULL THEN
      RAISE EXCEPTION 'NO_NEEDED_ITEMS' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  BEGIN
    INSERT INTO public.shopping_sessions (base_list_id, user_id, name, status, store_id)
    VALUES (p_base_list_id, v_user_id, btrim(p_name), 'active', p_store_id)
    RETURNING * INTO v_session;
  EXCEPTION WHEN unique_violation THEN
    SELECT ss.id INTO v_session.id FROM public.shopping_sessions ss
    WHERE ss.base_list_id = p_base_list_id AND ss.status = 'active';
    RAISE EXCEPTION 'SESSION_ALREADY_ACTIVE' USING ERRCODE = '23505', DETAIL = v_session.id::TEXT;
  END;

  INSERT INTO public.shopping_session_items (
    shopping_session_id, name, quantity, unit, notes, category, sort_order, normalized_name,
    checked, price, is_other_store
  )
  SELECT v_session.id, ordered.name, ordered.quantity, ordered.unit, ordered.notes, ordered.category,
    ordered.session_sort_order, ordered.normalized_name, FALSE, NULL,
    CASE WHEN p_store_id IS NULL THEN FALSE ELSE NOT (
      COALESCE(ordered.usual_store_id = p_store_id, FALSE) OR EXISTS (
        SELECT 1 FROM public.base_list_item_store_stats stats
        WHERE stats.base_list_item_id = ordered.id AND stats.store_id = p_store_id
      )
    ) END
  FROM (
    SELECT bli.*,
      ROW_NUMBER() OVER (
        ORDER BY COALESCE(bli.purchase_count, 0) DESC,
          bli.last_purchased_at DESC NULLS LAST, COALESCE(bli.sort_order, 0), bli.id
      ) - 1 AS session_sort_order
    FROM public.base_list_items bli
    WHERE bli.base_list_id = p_base_list_id
      AND (NOT COALESCE(p_only_needed, FALSE) OR bli.id = ANY(v_needed_ids))
  ) ordered;

  -- Consume only the checks included in this trip, after copying its items.
  IF COALESCE(p_only_needed, FALSE) THEN
    UPDATE public.base_list_items bli
    SET needed_at = NULL
    WHERE bli.base_list_id = p_base_list_id AND bli.id = ANY(v_needed_ids);
  END IF;

  RETURN v_session;
END;
$$;

COMMIT;
