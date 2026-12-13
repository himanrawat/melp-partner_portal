/**
 * Spike criterion 3: one filtered vector query. Runs only when
 * VECTOR_DATABASE_URL points at PostgreSQL with pgvector 0.8+ (the compose
 * image has none; AI is Phase 3). The table and its HNSW index come from
 * drizzle-kit generated migrations (vector/migrations).
 */
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { cosineDistance, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { documentChunk } from "../vector/schema.js";

const url = process.env.VECTOR_DATABASE_URL;
const orgA = "aaaaaaaa-0000-4000-8000-000000000001";
const orgB = "bbbbbbbb-0000-4000-8000-000000000002";
const dbName = `vec_drizzle_${randomUUID().replaceAll("-", "").slice(0, 10)}`;
let pool: pg.Pool;

/** Records the statements the ORM sends, so the test can EXPLAIN exactly those. */
const sent: Array<{ text: string; values: unknown[] }> = [];
const originalQuery = pg.Client.prototype.query;

const withDb = (database: string) => {
  const u = new URL(url!);
  u.pathname = `/${database}`;
  return u.toString();
};

describe.skipIf(!url)("Drizzle: filtered vector search", () => {
  beforeAll(async () => {
    const admin = new pg.Client({ connectionString: url });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${dbName}`);
    await admin.end();
    pool = new pg.Pool({ connectionString: withDb(dbName), max: 1 });
    await migrate(drizzle(pool), {
      migrationsFolder: fileURLToPath(new URL("../vector/migrations", import.meta.url)),
    });
    // Seeding is not under test: 3,000 of partner B's chunks lie nearest the query,
    // partner A's two lie further away.
    await pool.query(`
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

  const search = (iterative: "off" | "relaxed_order") =>
    drizzle(pool).transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL enable_seqscan = off`);
      await tx.execute(sql.raw(`SET LOCAL hnsw.iterative_scan = ${iterative}`));
      const query = [1, 0, 0];
      const rows = await tx
        .select({ org: documentChunk.organizationId })
        .from(documentChunk)
        .where(eq(documentChunk.organizationId, orgA))
        .orderBy(cosineDistance(documentChunk.embedding, query))
        .limit(2);
      const statement = sent.at(-1)!;
      const plan = await tx.execute(
        sql.raw(
          `EXPLAIN (ANALYZE, BUFFERS) ${statement.text.replace(/\$(\d+)/g, (_, i) => `'${String(statement.values[Number(i) - 1])}'`)}`,
        ),
      );
      return { rows, plan: plan.rows.map((r) => Object.values(r)[0]).join("\n") };
    });

  it("uses the HNSW index for the ORM's own statement", async () => {
    const { plan } = await search("relaxed_order");
    expect(plan).toContain("document_chunk_embedding_idx");
  });

  it("misses the partner's rows without iterative scan, finds them with it", async () => {
    const without = await search("off");
    expect(without.rows.length).toBeLessThan(2);
    const withIterative = await search("relaxed_order");
    expect(withIterative.rows.map((r) => r.org)).toEqual([orgA, orgA]);
  });
});
