-- Admin-configurable commercial rules (ARCHITECTURE.md §7).
--
-- Lifecycle (§7.3):  draft -> in_review -> approved -> withdrawn (only before it starts)
--                                       \-> rejected (terminal; the author copies it into a new draft)
-- Only a draft's content can change, so every payload that was ever reviewed
-- is preserved exactly as the approver saw it.
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE rule_set (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind        text NOT NULL,
  scope_level text NOT NULL CHECK (scope_level IN ('program', 'track', 'tier', 'partner', 'deal')),
  scope_key   text NOT NULL,
  UNIQUE (kind, scope_level, scope_key)
);

CREATE TABLE rule_version (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_set_id    uuid NOT NULL REFERENCES rule_set (id),
  version        integer NOT NULL,
  status         text NOT NULL
                 CHECK (status IN ('draft', 'in_review', 'approved', 'rejected', 'withdrawn')),
  -- Half-open [from, to). An open upper bound means "until superseded".
  effective      tstzrange,
  schema_version integer NOT NULL,
  payload        jsonb NOT NULL,
  created_by     uuid NOT NULL,
  approved_by    uuid,
  -- Set by the database at approval (clock_timestamp()), never by the caller.
  approved_at    timestamptz,
  UNIQUE (rule_set_id, version),

  -- Maker-checker: the author can never be the approver.
  CONSTRAINT approver_is_not_author CHECK (approved_by IS NULL OR approved_by <> created_by),

  -- An approved (or later withdrawn) version has an approver, an approval time and a period.
  CONSTRAINT approved_is_complete CHECK (
    status NOT IN ('approved', 'withdrawn')
    OR (approved_by IS NOT NULL AND approved_at IS NOT NULL AND effective IS NOT NULL)
  ),

  -- Periods are half-open with a fixed start.
  CONSTRAINT effective_is_half_open CHECK (
    effective IS NULL
    OR (lower_inc(effective) AND NOT upper_inc(effective) AND NOT lower_inf(effective))
  ),

  -- No backdating: an approved version cannot start before it was approved.
  CONSTRAINT no_backdating CHECK (
    status <> 'approved' OR lower(effective) >= approved_at
  ),

  -- No two approved versions of one rule set cover the same moment. Checked at
  -- commit, so supersession can approve the successor first (its start may be
  -- set by the trigger) and then close the predecessor, in one transaction.
  CONSTRAINT no_overlapping_approved_versions
    EXCLUDE USING gist (rule_set_id WITH =, effective WITH &&) WHERE (status = 'approved')
    DEFERRABLE INITIALLY DEFERRED
);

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

CREATE TRIGGER rule_version_guard
  BEFORE INSERT OR UPDATE ON rule_version
  FOR EACH ROW EXECUTE FUNCTION rule_version_guard();

CREATE FUNCTION forbid_delete() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% rows are never deleted', TG_TABLE_NAME
    USING ERRCODE = 'integrity_constraint_violation';
END $$;

CREATE TRIGGER rule_version_no_delete
  BEFORE DELETE ON rule_version
  FOR EACH ROW EXECUTE FUNCTION forbid_delete();

GRANT SELECT, INSERT ON rule_set TO melp_app;
GRANT SELECT, INSERT, UPDATE ON rule_version TO melp_app;
