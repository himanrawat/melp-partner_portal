import { LedgerJournalRequested, type OutboxRegistry } from "@melp/contracts";
import { sql } from "drizzle-orm";
import type pg from "pg";
import type { z } from "zod";
import { inspectLogin, UnsafeDatabaseLoginError } from "../../platform/database/login-inspection.js";
import { PermanentConsumerError } from "../../platform/outbox/consumer-host.js";
import { ReceiptConsumer, type ConsumedEvent, type ConsumerTx } from "../../platform/outbox/receipt-consumer.js";

type Payload = z.infer<typeof LedgerJournalRequested.payload>;

/** Only the separate ledger login may create a balanced, append-only journal. */
export class LedgerPostingConsumer extends ReceiptConsumer<Payload> {
  readonly name = "ledger.post_journal";

  constructor(pool: pg.Pool, registry: OutboxRegistry) {
    super(pool, registry);
  }

  protected async apply(tx: ConsumerTx, event: ConsumedEvent<Payload>): Promise<void> {
    const orgId = event.organizationId;
    if (!orgId) throw new PermanentConsumerError("MissingOrganization");
    const { debitAccountId, creditAccountId, currency, amountMinor } = event.payload;
    const accounts = await tx.execute<{ id: string; organization_id: string | null; currency: string }>(sql`
      SELECT id, organization_id, currency FROM ledger_account
      WHERE id IN (${debitAccountId}, ${creditAccountId})`);
    if (accounts.rows.length !== 2) throw new PermanentConsumerError("UnknownLedgerAccount");
    if (accounts.rows.some((a) => a.currency !== currency)) throw new PermanentConsumerError("CurrencyMismatch");
    if (
      accounts.rows.some((a) => a.organization_id !== null && a.organization_id !== orgId) ||
      !accounts.rows.some((a) => a.organization_id === orgId)
    ) {
      throw new PermanentConsumerError("LedgerScopeMismatch");
    }

    const source = `outbox:${event.id}`;
    const inserted = await tx.execute<{ id: string }>(sql`
      INSERT INTO journal_entry (source_event) VALUES (${source})
      ON CONFLICT (source_event) DO NOTHING RETURNING id`);
    if (inserted.rows[0]) {
      const journalId = inserted.rows[0].id;
      await tx.execute(sql`
        INSERT INTO posting (journal_entry_id, account_id, currency, amount_minor)
        VALUES (${journalId}, ${debitAccountId}, ${currency}, ${amountMinor}),
               (${journalId}, ${creditAccountId}, ${currency}, ${(-BigInt(amountMinor)).toString()})`);
      return;
    }

    // A restored or repaired receipt may be missing while its journal survives.
    // Verify the existing effect before committing a replacement receipt.
    const existing = await tx.execute<{ account_id: string; amount_minor: string; currency: string }>(sql`
      SELECT p.account_id, p.amount_minor::text AS amount_minor, p.currency
      FROM posting p JOIN journal_entry j ON j.id = p.journal_entry_id
      WHERE j.source_event = ${source}`);
    const matching =
      existing.rows.length === 2 &&
      existing.rows.every((p) => p.currency === currency) &&
      existing.rows.some((p) => p.account_id === debitAccountId && p.amount_minor === amountMinor) &&
      existing.rows.some(
        (p) => p.account_id === creditAccountId && p.amount_minor === (-BigInt(amountMinor)).toString(),
      );
    if (!matching) throw new PermanentConsumerError("ExistingJournalMismatch");
  }
}

/** Fail closed if a ledger consumer is accidentally given an owner or API login. */
export async function assertLedgerLogin(pool: pg.Pool): Promise<void> {
  const requirement =
    "The ledger worker needs a non-owner, non-bypass login with append-only journal INSERT and no journal UPDATE or DELETE.";
  const facts = await inspectLogin(pool);
  if (
    facts.login !== facts.sessionLogin ||
    facts.superuser ||
    facts.bypassrls ||
    facts.ownedTables > 0 ||
    facts.unsafeMembership
  ) {
    throw new UnsafeDatabaseLoginError(facts.login, "has owner, bypass or inherited elevated rights", requirement);
  }
  const rights = await pool.query<{ can_post: boolean; can_change: boolean }>(`
    SELECT has_table_privilege(current_user, 'public.journal_entry', 'INSERT')
       AND has_table_privilege(current_user, 'public.posting', 'INSERT') AS can_post,
      has_table_privilege(current_user, 'public.journal_entry', 'UPDATE, DELETE')
       OR has_table_privilege(current_user, 'public.posting', 'UPDATE, DELETE') AS can_change`);
  if (!rights.rows[0]?.can_post || rights.rows[0].can_change) {
    throw new UnsafeDatabaseLoginError(facts.login, "ledger write capabilities are incorrect", requirement);
  }
}
