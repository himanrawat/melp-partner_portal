/**
 * Spike criterion 3: one filtered vector query. Runs only when
 * VECTOR_DATABASE_URL points at PostgreSQL with pgvector 0.8+ (the compose
 * image has none; AI is Phase 3). The table comes from vector/contract.prisma
 * via `prisma db update`. The HNSW index is hand-written: in rc.28 the
 * contract refuses it ("uses unregistered index type \"hnsw\"").
 */
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import pgvector from "@prisma/orm-extension-pgvector/runtime";
import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Contract } from "../vector/contract.d.js";
import contractJson from "../vector/contract.json" with { type: "json" };

const url = process.env.VECTOR_DATABASE_URL;
const orgA = "aaaaaaaa-0000-4000-8000-000000000001";
const orgB = "bbbbbbbb-0000-4000-8000-000000000002";
const dbName = `vec_prisma_${randomUUID().replaceAll("-", "").slice(0, 10)}`;
const VECTOR_DIR = fileURLToPath(new URL("../vector", import.meta.url));
const PRISMA = fileURLToPath(new URL("../node_modules/.bin/prisma", import.meta.url));
let pool: pg.Pool;

/** Records the statements the ORM sends, so the test can EXPLAIN exactly those. */
const sent: Array<{ text: string; values: unknown[] }> = [];
const originalQuery = pg.Client.prototype.query;

const withDb = (database: string) => {
  const u = new URL(url!);
  u.pathname = `/${database}`;
  return u.toString();
};

describe.skipIf(!url)("Prisma 8: filtered vector search", () => {
  beforeAll(async () => {
    const admin = new pg.Client({ connectionString: url });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${dbName}`);
    await admin.end();
    await promisify(execFile)(PRISMA, ["db", "update", "--no-advance-ref"], {
      cwd: VECTOR_DIR,
      env: {
        ...process.env,
        DATABASE_URL: withDb(dbName),
        PRISMA_DISABLE_TELEMETRY: "1",
        DO_NOT_TRACK: "1",
        CI: "true",
      },
    });
    pool = new pg.Pool({ connectionString: withDb(dbName), max: 1 });
    // Seeding is not under test: 3,000 of partner B's chunks lie nearest the query,
    // partner A's two lie further away.
    await pool.query(`
      CREATE INDEX document_chunk_embedding_idx ON document_chunk USING hnsw (embedding vector_cosine_ops);
      INSERT INTO document_chunk (organization_id, embedding)
        SELECT '${orgB}', ('[1,' || (random() * 0.01)::text || ',0.001]')::vector FROM generate_series(1, 3000);
      INSERT INTO document_chunk (organization_id, embedding) VALUES ('${orgA}', '[0.6,0.8,0]'), ('${orgA}', '[0,1,0]');
      ANALYZE document_chunk;`);
    pg.Client.prototype.query = function (this: pg.Client, ...args: unknown[]) {
      const [first, second] = args as [string | { text: string; values?: unknown[] }, unknown[] | undefined];
      const text = typeof first === "string" ? first : first?.text;
      if (text && /document_chunk/i.test(text) && /order by/i.test(text)) {
        sent.push({ text, values: (typeof first === "string" ? second : (first.values ?? second)) ?? [] });
      }
      return (originalQuery as (...a: unknown[]) => unknown).apply(this, args);
    } as typeof pg.Client.prototype.query;
  });

  afterAll(async () => {
    pg.Client.prototype.query = originalQuery;
    await pool?.end();
    const admin = new pg.Client({ connectionString: url });
    await admin.connect();
    await admin.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
    await admin.end();
  });

  const search = (iterative: "off" | "relaxed_order") => {
    const db = postgres<Contract>({
      contract: contractFromJson<Contract>(contractJson),
      pg: pool,
      extensions: [pgvector],
    });
    return db.transaction(async (tx) => {
      await tx.execute(tx.raw.sql`SET LOCAL enable_seqscan = off`.affectedCount().build());
      await tx.execute(
        iterative === "off"
          ? tx.raw.sql`SET LOCAL hnsw.iterative_scan = off`.affectedCount().build()
          : tx.raw.sql`SET LOCAL hnsw.iterative_scan = relaxed_order`.affectedCount().build(),
      );
      const rows = await tx.orm.public.DocumentChunk.where({ organizationId: orgA })
        .using.embedding_nearest([1, 0, 0])
        .limit(2)
        .all();
      const statement = sent.at(-1)!;
      const literal = (v: unknown) => `'${Array.isArray(v) ? `[${v.join(",")}]` : String(v)}'`;
      const explain = statement.text.replace(/\$(\d+)/g, (_, i) => literal(statement.values[Number(i) - 1]));
      return { rows, explain };
    });
  };

  it("uses the HNSW index for the ORM's own statement", async () => {
    const { explain } = await search("relaxed_order");
    // EXPLAIN runs on a separate session with the same settings: the ORM's raw
    // lane is for typed result rows, not EXPLAIN text.
    const session = new pg.Client({ connectionString: withDb(dbName) });
    await session.connect();
    try {
      await session.query("BEGIN; SET LOCAL enable_seqscan = off; SET LOCAL hnsw.iterative_scan = relaxed_order");
      const plan = await session.query(`EXPLAIN (ANALYZE, BUFFERS) ${explain}`);
      await session.query("ROLLBACK");
      expect(plan.rows.map((r) => r["QUERY PLAN"]).join("\n")).toContain("document_chunk_embedding_idx");
    } finally {
      await session.end();
    }
  });

  it("misses the partner's rows without iterative scan, finds them with it", async () => {
    const without = await search("off");
    expect(without.rows.length).toBeLessThan(2);
    const withIterative = await search("relaxed_order");
    expect(withIterative.rows.map((r) => r.organizationId)).toEqual([orgA, orgA]);
  });
});
