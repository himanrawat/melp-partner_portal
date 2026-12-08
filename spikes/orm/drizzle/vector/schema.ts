/** Spike criterion 3 only: the main schema has no vectors until the AI phase (Phase 3). */
import { index, pgTable, uuid, vector } from "drizzle-orm/pg-core";

export const documentChunk = pgTable(
  "document_chunk",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull(),
    embedding: vector("embedding", { dimensions: 3 }).notNull(),
  },
  (t) => [index("document_chunk_embedding_idx").using("hnsw", t.embedding.op("vector_cosine_ops"))],
);
