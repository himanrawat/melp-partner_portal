import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, inTransaction, type TestDatabase } from "../src/testing/index.js";

const AUTHOR = "00000000-0000-4000-8000-000000000001";
const APPROVER = "00000000-0000-4000-8000-000000000002";
const PAYLOAD = { type: "percentage", rateBps: 2000 }; // illustrative only, not a real term

/** Rule sets and versions are written only by Melp staff (RLS, migration 0026). */
const STAFF = { actorKind: "melp_staff" } as const;

let db: TestDatabase;
let ruleSetId: string;

/** One statement in its own staff transaction. */
const staff = {
  query: <R extends pg.QueryResultRow = pg.QueryResultRow>(text: string, values?: unknown[]) =>
    inTransaction(db.app, STAFF, (c) => c.query<R>(text, values)),
};

const insertDraft = (c: pg.PoolClient, version: number, payload: object = PAYLOAD) =>
  c
    .query<{ id: string }>(
      `INSERT INTO rule_version (rule_set_id, version, status, schema_version, payload, created_by)
       VALUES ($1, $2, 'draft', 1, $3, $4) RETURNING id`,
      [ruleSetId, version, payload, AUTHOR],
    )
    .then((r) => r.rows[0]!.id);

const submit = (c: pg.PoolClient, id: string) =>
  c.query("UPDATE rule_version SET status = 'in_review' WHERE id = $1", [id]);

/**
 * Approve an in-review version. `startsIn` (an interval from the database's
 * current time) sets a future start; null means "effective immediately",
 * and the database sets the start to the approval time.
 */
const approve = (c: pg.PoolClient, id: string, startsIn: string | null, approver = APPROVER) =>
  c.query(
    `UPDATE rule_version
        SET status = 'approved', approved_by = $2,
            effective = CASE WHEN $3::interval IS NULL THEN NULL
                             ELSE tstzrange(clock_timestamp() + $3::interval, NULL, '[)') END
      WHERE id = $1`,
    [id, approver, startsIn],
  );

/** Draft, submit and approve in one step. */
const approvedVersion = async (c: pg.PoolClient, version: number, startsIn: string | null) => {
  const id = await insertDraft(c, version);
  await submit(c, id);
  await approve(c, id, startsIn);
  return id;
};

/**
 * Supersession (ARCHITECTURE.md §7.2): approve the successor, then close the
 * predecessor at the successor's start, in one transaction. The overlap
 * constraint is checked at commit.
 */
const supersede = async (c: pg.PoolClient, predecessor: string, successor: string, startsIn: string | null) => {
  await approve(c, successor, startsIn);
  await c.query(
    `UPDATE rule_version p
        SET effective = tstzrange(lower(p.effective), lower(s.effective), '[)')
       FROM rule_version s
      WHERE p.id = $1 AND s.id = $2`,
    [predecessor, successor],
  );
};

/** Which version applies to an event at `at` (ARCHITECTURE.md §7.4, one scope). */
const resolveAt = (c: pg.PoolClient, at: string) =>
  c
    .query<{ version: number }>(
      `SELECT version FROM rule_version
        WHERE rule_set_id = $1 AND status = 'approved' AND effective @> $2::timestamptz`,
      [ruleSetId, at],
    )
    .then((r) => r.rows.map((row) => row.version));

/** Boundary of a version as text from Postgres: JS Dates drop microseconds. */
const startOf = (c: pg.PoolClient, version: number) =>
  c
    .query<{ at: string; before: string }>(
      `SELECT lower(effective)::text AS at, (lower(effective) - interval '1 microsecond')::text AS before
         FROM rule_version WHERE rule_set_id = $1 AND version = $2`,
      [ruleSetId, version],
    )
    .then((r) => r.rows[0]!);

beforeAll(async () => {
  db = await createTestDatabase();
});

afterAll(async () => {
  await db?.drop();
});

beforeEach(async () => {
  const set = await staff.query<{ id: string }>(
    `INSERT INTO rule_set (kind, scope_level, scope_key)
     VALUES ('commission', 'track', 'referral-' || gen_random_uuid()) RETURNING id`,
  );
  ruleSetId = set.rows[0]!.id;
});

describe("creation", () => {
  it("rejects a version inserted directly as approved and backdated", async () => {
    await expect(
      staff.query(
        `INSERT INTO rule_version (rule_set_id, version, status, effective, schema_version, payload,
                                   created_by, approved_by, approved_at)
         VALUES ($1, 1, 'approved', tstzrange('2000-01-01', NULL, '[)'), 1, '{}', $2, $3, '2000-01-01')`,
        [ruleSetId, AUTHOR, APPROVER],
      ),
    ).rejects.toThrow(/must be created as a draft/);
  });
});

describe("maker-checker", () => {
  it("rejects approval by the author", async () => {
    await expect(
      inTransaction(db.app, STAFF, async (c) => {
        const id = await insertDraft(c, 1);
        await submit(c, id);
        await approve(c, id, "1 minute", AUTHOR);
      }),
    ).rejects.toThrow(/approver_is_not_author/);
  });

  it("rejects approving a draft that was never submitted", async () => {
    await expect(
      inTransaction(db.app, STAFF, async (c) => approve(c, await insertDraft(c, 1), "1 minute")),
    ).rejects.toThrow(/cannot move from draft to approved/);
  });
});

describe("approval time", () => {
  it("is set by the database, ignoring a forged value", async () => {
    const row = await inTransaction(db.app, STAFF, async (c) => {
      const id = await insertDraft(c, 1);
      await submit(c, id);
      await c.query(
        `UPDATE rule_version SET status = 'approved', approved_by = $2, approved_at = '2000-01-01'
          WHERE id = $1`,
        [id, APPROVER],
      );
      return c.query<{ forged: boolean }>(
        "SELECT approved_at < now() - interval '1 day' AS forged FROM rule_version WHERE id = $1",
        [id],
      );
    });
    expect(row.rows[0]!.forged).toBe(false);
  });

  it("makes an approval with no start effective immediately, from the approval time", async () => {
    const row = await inTransaction(db.app, STAFF, async (c) => {
      const id = await approvedVersion(c, 1, null);
      return c.query<{ same: boolean }>(
        "SELECT lower(effective) = approved_at AS same FROM rule_version WHERE id = $1",
        [id],
      );
    });
    expect(row.rows[0]!.same).toBe(true);
  });
});

describe("no backdating", () => {
  it("rejects a start before the approval", async () => {
    await expect(inTransaction(db.app, STAFF, (c) => approvedVersion(c, 1, "-1 day"))).rejects.toThrow(/no_backdating/);
  });

  it("rejects a start at transaction time in a transaction opened before approval", async () => {
    await expect(
      inTransaction(db.app, STAFF, async (c) => {
        const id = await insertDraft(c, 1);
        await submit(c, id);
        await c.query("SELECT pg_sleep(0.2)");
        await c.query(
          `UPDATE rule_version SET status = 'approved', approved_by = $2,
                  effective = tstzrange(now(), NULL, '[)')
            WHERE id = $1`,
          [id, APPROVER],
        );
      }),
    ).rejects.toThrow(/no_backdating/);
  });
});

describe("no overlaps", () => {
  it("rejects a second approved version covering the same moment, at commit", async () => {
    await inTransaction(db.app, STAFF, (c) => approvedVersion(c, 1, "1 minute"));
    await expect(inTransaction(db.app, STAFF, (c) => approvedVersion(c, 2, "1 day"))).rejects.toThrow(
      /no_overlapping_approved_versions/,
    );
  });

  it("allows overlapping drafts", async () => {
    await expect(
      inTransaction(db.app, STAFF, async (c) => {
        await insertDraft(c, 1);
        await insertDraft(c, 2);
      }),
    ).resolves.toBeUndefined();
  });
});

describe("supersession and lookup", () => {
  it("closes the predecessor and resolves by event time on a half-open boundary", async () => {
    const v1 = await inTransaction(db.app, STAFF, (c) => approvedVersion(c, 1, "1 minute"));
    await inTransaction(db.app, STAFF, async (c) => {
      const v2 = await insertDraft(c, 2);
      await submit(c, v2);
      await supersede(c, v1, v2, "10 days");
    });

    await inTransaction(db.app, STAFF, async (c) => {
      const { at, before } = await startOf(c, 2);
      expect(await resolveAt(c, before)).toEqual([1]);
      expect(await resolveAt(c, at)).toEqual([2]); // start is inclusive, end exclusive
      expect(await resolveAt(c, "2000-01-01T00:00:00Z")).toEqual([]); // nothing applies: caller must fail loudly
    });
  });

  it("supersedes immediately in one transaction", async () => {
    const v1 = await inTransaction(db.app, STAFF, (c) => approvedVersion(c, 1, null));
    await inTransaction(db.app, STAFF, async (c) => {
      const v2 = await insertDraft(c, 2);
      await submit(c, v2);
      await supersede(c, v1, v2, null);
    });
    await inTransaction(db.app, STAFF, async (c) => {
      const { at, before } = await startOf(c, 2);
      expect(await resolveAt(c, before)).toEqual([1]);
      expect(await resolveAt(c, at)).toEqual([2]);
    });
  });

  it("restores the predecessor when an unstarted successor is withdrawn", async () => {
    const [v1, v2] = await inTransaction(db.app, STAFF, async (c) => {
      const a = await approvedVersion(c, 1, "1 minute");
      const b = await insertDraft(c, 2);
      await submit(c, b);
      await supersede(c, a, b, "10 days");
      return [a, b];
    });

    await inTransaction(db.app, STAFF, async (c) => {
      await c.query("UPDATE rule_version SET status = 'withdrawn' WHERE id = $1", [v2]);
      await c.query("UPDATE rule_version SET effective = tstzrange(lower(effective), NULL, '[)') WHERE id = $1", [v1]);
    });

    await inTransaction(db.app, STAFF, async (c) => {
      expect(await resolveAt(c, new Date(Date.now() + 30 * 86_400_000).toISOString())).toEqual([1]);
    });
  });

  it("refuses to withdraw a version that has started", async () => {
    await expect(
      inTransaction(db.app, STAFF, async (c) => {
        const id = await approvedVersion(c, 1, null);
        await c.query("UPDATE rule_version SET status = 'withdrawn' WHERE id = $1", [id]);
      }),
    ).rejects.toThrow(/already started/);
  });
});

describe("immutability", () => {
  it("rejects a payload change once submitted", async () => {
    const id = await inTransaction(db.app, STAFF, async (c) => {
      const v = await insertDraft(c, 1);
      await submit(c, v);
      return v;
    });
    await expect(
      staff.query(`UPDATE rule_version SET payload = '{"rateBps": 9999}' WHERE id = $1`, [id]),
    ).rejects.toThrow(/content is immutable/);
  });

  it("does not let a submitted version return to draft to be edited", async () => {
    const id = await inTransaction(db.app, STAFF, async (c) => {
      const v = await insertDraft(c, 1);
      await submit(c, v);
      return v;
    });
    await expect(staff.query("UPDATE rule_version SET status = 'draft' WHERE id = $1", [id])).rejects.toThrow(
      /cannot move from in_review to draft/,
    );
  });

  it("makes a rejected version final; changes go into a new draft", async () => {
    const id = await inTransaction(db.app, STAFF, async (c) => {
      const v = await insertDraft(c, 1);
      await submit(c, v);
      await c.query("UPDATE rule_version SET status = 'rejected' WHERE id = $1", [v]);
      return v;
    });
    await expect(staff.query("UPDATE rule_version SET status = 'in_review' WHERE id = $1", [id])).rejects.toThrow(
      /cannot move from rejected/,
    );
    await inTransaction(db.app, STAFF, (c) => insertDraft(c, 2, { ...PAYLOAD, rateBps: 1800 }));
  });

  it("freezes the start, approver and approval time after approval", async () => {
    const id = await inTransaction(db.app, STAFF, (c) => approvedVersion(c, 1, "1 day"));
    await expect(
      staff.query(
        "UPDATE rule_version SET effective = tstzrange(lower(effective) + interval '1 day', NULL, '[)') WHERE id = $1",
        [id],
      ),
    ).rejects.toThrow(/approval and start are immutable/);
    await expect(
      staff.query("UPDATE rule_version SET approved_at = approved_at - interval '1 day' WHERE id = $1", [id]),
    ).rejects.toThrow(/approval and start are immutable/);
  });

  it("freezes identity", async () => {
    const id = await inTransaction(db.app, STAFF, (c) => insertDraft(c, 1));
    await expect(staff.query("UPDATE rule_version SET id = gen_random_uuid() WHERE id = $1", [id])).rejects.toThrow(
      /identity is immutable/,
    );
  });

  it("allows editing a draft", async () => {
    const result = await inTransaction(db.app, STAFF, async (c) => {
      const v = await insertDraft(c, 1);
      return c.query(`UPDATE rule_version SET payload = '{"rateBps": 1500}' WHERE id = $1`, [v]);
    });
    expect(result.rowCount).toBe(1);
  });

  it("never deletes a version", async () => {
    await expect(
      inTransaction(db.app, STAFF, async (c) =>
        c.query("DELETE FROM rule_version WHERE id = $1", [await insertDraft(c, 1)]),
      ),
    ).rejects.toThrow(/permission denied|never deleted/);
  });
});

describe("who reaches rules (RLS under melp_app)", () => {
  const PARTNER = {
    orgId: "00000000-0000-4000-8000-0000000000a1",
    userId: "00000000-0000-4000-8000-0000000000b1",
    actorKind: "partner_member",
  } as const;

  it("shows a partner transaction approved versions only, never drafts or proposals", async () => {
    const [draft, review, approved] = await inTransaction(db.app, STAFF, async (c) => {
      const d = await insertDraft(c, 1);
      const r = await insertDraft(c, 2);
      await submit(c, r);
      return [d, r, await approvedVersion(c, 3, "1 day")];
    });
    const seen = await inTransaction(db.app, PARTNER, (c) =>
      c.query<{ id: string }>("SELECT id FROM rule_version WHERE rule_set_id = $1", [ruleSetId]),
    );
    expect(seen.rows.map((r) => r.id)).toEqual([approved]);
    expect([draft, review]).not.toContain(seen.rows[0]?.id);
  });

  it("lets only Melp staff write rule sets, versions and approvals", async () => {
    await expect(
      inTransaction(db.app, PARTNER, (c) =>
        c.query("INSERT INTO rule_set (kind, scope_level, scope_key) VALUES ('deal_policy', 'program', 'x')"),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(inTransaction(db.app, PARTNER, (c) => insertDraft(c, 1))).rejects.toThrow(/row-level security/);
    await expect(
      inTransaction(db.app, {}, (c) =>
        c.query(
          "INSERT INTO rule_approval (rule_version_id, approver_id, decision, reason_code) VALUES (gen_random_uuid(), $1, 'approved', 'ok')",
          [APPROVER],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("refuses a correction applied by the person who proposed it", async () => {
    const versionId = await inTransaction(db.app, STAFF, (c) => approvedVersion(c, 1, "1 day"));
    const org = await db.owner.query<{ id: string }>(
      "INSERT INTO organization (name) VALUES ('Correction test') RETURNING id",
    );
    await expect(
      staff.query(
        `INSERT INTO rule_correction (organization_id, target_type, target_id, rule_version_id, reason_code, status,
                                      proposed_by, decided_by, decided_at, before, after)
         VALUES ($1, 'deal_protection', gen_random_uuid(), $2, 'wrong_policy', 'applied', $3, $3, now(), '{}', '{}')`,
        [org.rows[0]!.id, versionId, AUTHOR],
      ),
    ).rejects.toThrow(/rule_correction_second_person/);
  });
});
