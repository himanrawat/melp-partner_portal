-- Hand-written: what Drizzle cannot declare (FORCE RLS, exclusion constraint,
-- functions, triggers, grants). Bodies are copied from packages/db/reference.
--> statement-breakpoint
ALTER TABLE "organization" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "deal_registration" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ledger_account" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "journal_entry" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "posting" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "rule_version" ADD CONSTRAINT "no_overlapping_approved_versions"
  EXCLUDE USING gist (rule_set_id WITH =, effective WITH &&) WHERE (status = 'approved')
  DEFERRABLE INITIALLY DEFERRED;
--> statement-breakpoint
CREATE FUNCTION rule_version_guard() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' OR NEW.approved_by IS NOT NULL OR NEW.approved_at IS NOT NULL
       OR NEW.effective IS NOT NULL THEN
      RAISE EXCEPTION 'a rule version must be created as a draft with no approval or period'
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    RETURN NEW;
  END IF;

  -- Identity never changes.
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.rule_set_id IS DISTINCT FROM OLD.rule_set_id
     OR NEW.version IS DISTINCT FROM OLD.version
     OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'rule_version % identity is immutable', OLD.id
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  -- Allowed status transitions.
  IF NOT (
       (OLD.status = 'draft'     AND NEW.status IN ('draft', 'in_review'))
    OR (OLD.status = 'in_review' AND NEW.status IN ('in_review', 'approved', 'rejected'))
    OR (OLD.status = 'approved'  AND NEW.status IN ('approved', 'withdrawn'))
  ) THEN
    RAISE EXCEPTION 'rule_version % cannot move from % to %', OLD.id, OLD.status, NEW.status
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  -- Content can change only while it is a draft.
  IF OLD.status <> 'draft'
     AND (NEW.payload IS DISTINCT FROM OLD.payload
          OR NEW.schema_version IS DISTINCT FROM OLD.schema_version) THEN
    RAISE EXCEPTION 'rule_version % was submitted; its content is immutable', OLD.id
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  -- Before approval there is no approval and no period.
  IF NEW.status IN ('draft', 'in_review', 'rejected')
     AND (NEW.approved_by IS NOT NULL OR NEW.approved_at IS NOT NULL OR NEW.effective IS NOT NULL) THEN
    RAISE EXCEPTION 'rule_version % has no approval or period until it is approved', OLD.id
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  -- Approval: the database records the approval time. A NULL effective
  -- period means "effective immediately", starting at that same instant.
  IF OLD.status = 'in_review' AND NEW.status = 'approved' THEN
    NEW.approved_at := clock_timestamp();
    IF NEW.effective IS NULL THEN
      NEW.effective := tstzrange(NEW.approved_at, NULL, '[)');
    END IF;
    RETURN NEW;
  END IF;

  -- After approval: approver, approval time and start are frozen; only the
  -- end of the period may change (supersession and withdrawal of a successor).
  IF OLD.status = 'approved'
     AND (NEW.approved_by IS DISTINCT FROM OLD.approved_by
          OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
          OR lower(NEW.effective) IS DISTINCT FROM lower(OLD.effective)) THEN
    RAISE EXCEPTION 'rule_version % approval and start are immutable', OLD.id
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  -- Only a version that has not started can be withdrawn.
  IF OLD.status = 'approved' AND NEW.status = 'withdrawn' AND lower(OLD.effective) <= clock_timestamp() THEN
    RAISE EXCEPTION 'rule_version % has already started and cannot be withdrawn', OLD.id
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER rule_version_guard
  BEFORE INSERT OR UPDATE ON rule_version
  FOR EACH ROW EXECUTE FUNCTION rule_version_guard();
--> statement-breakpoint
CREATE FUNCTION forbid_delete() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% rows are never deleted', TG_TABLE_NAME
    USING ERRCODE = 'integrity_constraint_violation';
END $$;
--> statement-breakpoint
CREATE TRIGGER rule_version_no_delete
  BEFORE DELETE ON rule_version
  FOR EACH ROW EXECUTE FUNCTION forbid_delete();
--> statement-breakpoint
CREATE FUNCTION journal_must_balance() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  checked_journal_id uuid;
  posting_count      integer;
  unbalanced         text;
BEGIN
  -- IF, not CASE: PL/pgSQL resolves every field a CASE names, and a
  -- journal_entry row has no journal_entry_id.
  IF TG_TABLE_NAME = 'journal_entry' THEN
    checked_journal_id := NEW.id;
  ELSE
    checked_journal_id := NEW.journal_entry_id;
  END IF;
  SELECT count(*) INTO posting_count
    FROM public.posting WHERE journal_entry_id = checked_journal_id;
  IF posting_count < 2 THEN
    RAISE EXCEPTION 'journal % has % posting(s); at least 2 are required',
      checked_journal_id, posting_count USING ERRCODE = 'check_violation';
  END IF;
  SELECT string_agg(currency || ' ' || total, ', ') INTO unbalanced FROM (
    SELECT currency, sum(amount_minor) AS total
    FROM public.posting WHERE journal_entry_id = checked_journal_id
    GROUP BY currency HAVING sum(amount_minor) <> 0
  ) t;
  IF unbalanced IS NOT NULL THEN
    RAISE EXCEPTION 'journal % does not balance: %', checked_journal_id, unbalanced
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER journal_must_balance
  AFTER INSERT ON posting
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION journal_must_balance();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER journal_entry_must_balance
  AFTER INSERT ON journal_entry
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION journal_must_balance();
--> statement-breakpoint
CREATE FUNCTION forbid_change() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% rows are append-only; post a reversing journal instead', TG_TABLE_NAME
    USING ERRCODE = 'integrity_constraint_violation';
END $$;
--> statement-breakpoint
CREATE TRIGGER posting_append_only BEFORE UPDATE OR DELETE ON posting
  FOR EACH ROW EXECUTE FUNCTION forbid_change();
--> statement-breakpoint
CREATE TRIGGER journal_append_only BEFORE UPDATE OR DELETE ON journal_entry
  FOR EACH ROW EXECUTE FUNCTION forbid_change();
--> statement-breakpoint
GRANT SELECT ON organization TO melp_app, melp_ledger;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON deal_registration TO melp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON rule_set TO melp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON rule_version TO melp_app;
--> statement-breakpoint
GRANT SELECT ON ledger_account, journal_entry, posting TO melp_app;
--> statement-breakpoint
GRANT SELECT ON ledger_account TO melp_ledger;
--> statement-breakpoint
GRANT SELECT, INSERT ON journal_entry, posting TO melp_ledger;
