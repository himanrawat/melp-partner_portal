import { z } from "zod";
import { CountryRegionSchema } from "../onboarding.js";

/*
 * DRAFT — Customers, pilot read-only (docs/PHASES.md, Module map row 5;
 * built in B-5 with `customer_visibility` scoped to the pilot reseller
 * grant). The UI track (UI-5) builds against these shapes with fixtures.
 * Not part of the published OpenAPI document.
 *
 * Endpoints the portal expects (scoped to the active organization):
 *   GET /customers?status=&q=   → CustomerListResponse
 *   GET /customers/:id          → CustomerDetail
 *
 * Read-only: there are no write endpoints. Whether the account may see
 * customers at all is the API's decision (`access`); without the pilot grant
 * the list is always empty, and a denied read (403) carries no customer data.
 * Affiliates never receive customer data.
 */

const Timestamp = z.iso.datetime({ offset: true });
const Day = z.iso.date();
const HttpsUrl = z.url({ protocol: /^https$/ });

export const CustomerStatusSchema = z.enum(["active", "trial", "paused", "ended"]);
export type CustomerStatus = z.infer<typeof CustomerStatusSchema>;

/** Whether this account sees customers, and if not, why. */
export const CustomerAccessSchema = z.discriminatedUnion("granted", [
  z.strictObject({ granted: z.literal(true) }),
  z.strictObject({ granted: z.literal(false), reason: z.enum(["not_pilot", "track", "role", "onboarding"]) }),
]);
export type CustomerAccess = z.infer<typeof CustomerAccessSchema>;

export const CustomerSummarySchema = z.strictObject({
  id: z.uuid(),
  name: z.string().min(1),
  country: CountryRegionSchema,
  status: CustomerStatusSchema,
  /** Licensed users across the customer's subscriptions, when known. */
  users: z.int().min(0).nullable(),
  customerSince: Day,
  renewsOn: Day.nullable(),
});
export type CustomerSummary = z.infer<typeof CustomerSummarySchema>;

/** Each record once: ids are React keys and links in the portal. */
const uniqueIds = (items: readonly Readonly<{ id: string }>[]) => new Set(items.map((i) => i.id)).size === items.length;

/** GET /customers — the list, its total and its refresh time arrive together. */
export const CustomerListResponseSchema = z
  .strictObject({
    access: CustomerAccessSchema,
    items: z.array(CustomerSummarySchema).refine(uniqueIds, { message: "each customer once" }),
    /** Customers matching the current status filter and search. */
    total: z.int().min(0),
    /** Customers assigned to this account before filtering. */
    assigned: z.int().min(0),
    refreshedAt: Timestamp,
  })
  .refine((list) => list.access.granted || (list.items.length === 0 && list.total === 0 && list.assigned === 0), {
    message: "an account without the pilot grant receives no customers",
  })
  .refine((list) => list.items.length === list.total && list.total <= list.assigned, {
    // the list is not paged: every match is returned, and the matches are a subset of the assigned customers
    message: "items, total and assigned must agree: items = total ≤ assigned",
  });
export type CustomerListResponse = z.infer<typeof CustomerListResponseSchema>;

export const SubscriptionSchema = z.strictObject({
  id: z.uuid(),
  /** Melp's product or plan name, as the API names it. */
  product: z.string().min(1),
  users: z.int().min(0),
  status: CustomerStatusSchema,
  startedOn: Day,
  renewsOn: Day.nullable(),
});
export type Subscription = z.infer<typeof SubscriptionSchema>;

/** GET /customers/:id */
export const CustomerDetailSchema = z.strictObject({
  ...CustomerSummarySchema.shape,
  website: HttpsUrl.nullable(),
  contact: z.strictObject({ name: z.string().min(1), email: z.email() }).nullable(),
  /** The partner rep responsible for this customer. */
  owner: z.string().min(1).nullable(),
  /** The registered deal this customer came from, when there is one. */
  dealId: z.uuid().nullable(),
  subscriptions: z.array(SubscriptionSchema).refine(uniqueIds, { message: "each subscription once" }),
  refreshedAt: Timestamp,
});
export type CustomerDetail = z.infer<typeof CustomerDetailSchema>;
