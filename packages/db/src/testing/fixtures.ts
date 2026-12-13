import { randomUUID } from "node:crypto";
import type pg from "pg";

/**
 * A deal registration written as the schema owner, for tests that only need a
 * tenant-owned row to exist. Every value is a test fixture, not a real
 * customer or Melp term. Returns the new row's id.
 */
export async function insertTestDeal(owner: pg.Pool, organizationId: string, customerName: string): Promise<string> {
  const result = await owner.query<{ id: string }>(
    `INSERT INTO deal_registration
       (organization_id, customer_name, customer_country, contact_name, contact_email, title, description, created_by)
     VALUES ($1, $2, 'ZZ', 'Test Contact', 'contact@example.test', 'Test deal', 'Test fixture', $3)
     RETURNING id`,
    [organizationId, customerName, randomUUID()],
  );
  return result.rows[0]!.id;
}
