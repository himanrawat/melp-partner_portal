-- Append-only double-entry ledger (ARCHITECTURE.md §8).
--
-- Only melp_ledger (the worker's posting service, driven by outbox events)
-- can post. melp_app, the internet-facing API, can only read partner-scoped
-- rows through RLS; it has no INSERT, UPDATE or DELETE on ledger tables, so
-- no setting it can change grants it posting rights.

CREATE TABLE ledger_account (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- NULL for Melp's own accounts; a partner's id for partner accounts.
  organization_id uuid REFERENCES organization (id),
  currency        char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  code            text NOT NULL,
  UNIQUE (id, currency)
);

CREATE TABLE journal_entry (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- The business event that caused this journal. One journal per event,
  -- so a retried job cannot post twice.
  source_event text NOT NULL UNIQUE,
  posted_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE posting (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_entry_id uuid NOT NULL REFERENCES journal_entry (id),
  account_id       uuid NOT NULL,
  currency         char(3) NOT NULL,
  amount_minor     bigint NOT NULL CHECK (amount_minor <> 0),
  -- The posting's currency must be its account's currency.
  FOREIGN KEY (account_id, currency) REFERENCES ledger_account (id, currency)
);

CREATE INDEX posting_journal_idx ON posting (journal_entry_id);

-- At commit, every journal created or touched must have at least two
-- postings and sum to zero in each currency. A plain CHECK cannot see other
-- rows, so this is a deferred constraint trigger, fired both for new journals
-- (so an empty journal fails) and for new postings.
--
-- SECURITY DEFINER: the check must see every posting in the journal, not
-- only those row-level security shows the caller. The function runs as the
-- schema owner, so in production the migration/owner role needs BYPASSRLS
-- (FORCE ROW LEVEL SECURITY applies to table owners too). The app role never
-- has BYPASSRLS.
--
-- pg_temp is listed LAST and every table is schema-qualified: otherwise a
-- caller's temporary table named "posting" would be searched first and could
-- stand in for the real one (PostgreSQL docs, CREATE FUNCTION, "Writing
-- SECURITY DEFINER Functions Safely").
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

CREATE CONSTRAINT TRIGGER journal_must_balance
  AFTER INSERT ON posting
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION journal_must_balance();

CREATE CONSTRAINT TRIGGER journal_entry_must_balance
  AFTER INSERT ON journal_entry
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION journal_must_balance();

-- Posted money never changes: corrections are new, reversing journals.
CREATE FUNCTION forbid_change() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% rows are append-only; post a reversing journal instead', TG_TABLE_NAME
    USING ERRCODE = 'integrity_constraint_violation';
END $$;

CREATE TRIGGER posting_append_only BEFORE UPDATE OR DELETE ON posting
  FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER journal_append_only BEFORE UPDATE OR DELETE ON journal_entry
  FOR EACH ROW EXECUTE FUNCTION forbid_change();

-- Row-level security: partners (melp_app with app.org_id set) see only
-- their own accounts, postings and journals. melp_ledger sees and posts all.
ALTER TABLE ledger_account ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_account FORCE ROW LEVEL SECURITY;
ALTER TABLE journal_entry ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_entry FORCE ROW LEVEL SECURITY;
ALTER TABLE posting ENABLE ROW LEVEL SECURITY;
ALTER TABLE posting FORCE ROW LEVEL SECURITY;

CREATE POLICY partner_reads_own_accounts ON ledger_account FOR SELECT TO melp_app
  USING (organization_id = app_current_org());
CREATE POLICY partner_reads_own_postings ON posting FOR SELECT TO melp_app
  USING (EXISTS (
    SELECT 1 FROM public.ledger_account a
    WHERE a.id = posting.account_id AND a.organization_id = app_current_org()
  ));
CREATE POLICY partner_reads_own_journals ON journal_entry FOR SELECT TO melp_app
  USING (EXISTS (
    SELECT 1 FROM public.posting p JOIN public.ledger_account a ON a.id = p.account_id
    WHERE p.journal_entry_id = journal_entry.id AND a.organization_id = app_current_org()
  ));

CREATE POLICY ledger_service_all_accounts ON ledger_account FOR SELECT TO melp_ledger USING (true);
CREATE POLICY ledger_service_reads_journals ON journal_entry FOR SELECT TO melp_ledger USING (true);
CREATE POLICY ledger_service_posts_journals ON journal_entry FOR INSERT TO melp_ledger WITH CHECK (true);
CREATE POLICY ledger_service_reads_postings ON posting FOR SELECT TO melp_ledger USING (true);
CREATE POLICY ledger_service_posts ON posting FOR INSERT TO melp_ledger WITH CHECK (true);

-- No UPDATE or DELETE grant for anyone: posted money cannot change.
GRANT SELECT ON ledger_account, journal_entry, posting TO melp_app;
GRANT SELECT ON ledger_account TO melp_ledger;
GRANT SELECT, INSERT ON journal_entry, posting TO melp_ledger;
