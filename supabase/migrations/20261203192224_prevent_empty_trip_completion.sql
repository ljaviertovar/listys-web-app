-- Empty trips may be cancelled, but cannot be recorded as completed purchases.
-- The trigger checks after receipt reconciliation has marked linked or added lines as purchased.
-- Non-destructive: creates a function and trigger only; it does not change existing rows.
BEGIN;

CREATE OR REPLACE FUNCTION private.reject_empty_trip_completion()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM NEW.status
    AND NOT EXISTS (
      SELECT 1
      FROM public.shopping_session_items ssi
      WHERE ssi.shopping_session_id = NEW.id
        AND ssi.checked IS TRUE
    )
  THEN
    RAISE EXCEPTION 'NO_PURCHASED_ITEMS' USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.reject_empty_trip_completion() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER reject_empty_trip_completion
BEFORE UPDATE OF status ON public.shopping_sessions
FOR EACH ROW
EXECUTE FUNCTION private.reject_empty_trip_completion();

NOTIFY pgrst, 'reload schema';

COMMIT;
