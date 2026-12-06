-- Hand-written (ADR 0008): the signed-in user for the current transaction.
-- Policies created by the next migration call it, so it must exist first.
CREATE FUNCTION app_current_user() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;
