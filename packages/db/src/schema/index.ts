/**
 * The database schema, one file per owning module (CODE_STRUCTURE.md §3).
 * A module reads another module's tables only through that module's service.
 */
export * from "./commercial-rules.js";
export * from "./audit.js";
export * from "./deals.js";
export * from "./documents.js";
export * from "./identity.js";
export * from "./ledger.js";
export * from "./membership.js";
export * from "./notifications.js";
export * from "./onboarding.js";
export * from "./outbox.js";
export * from "./permissions.js";
export * from "./roles.js";
export * from "./tenancy.js";
export { tstzrange } from "./types.js";
