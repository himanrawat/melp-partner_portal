import { describe, expect, it } from "vitest";
import { BrandAssetSchema, BrandAssetsResponseSchema, BrandRequestCreateSchema, BrandRequestSchema, BrandRevocationSchema } from "./brand.js";

const AT = "2026-12-12T09:00:00Z";
const ID = (n: number) => `3c2b1a0f-4d5e-4f60-8a1b-${String(n).padStart(12, "0")}`;
const asset = { id: ID(1), name: "Sample logo", summary: "What it is for.", kind: "logo", formats: ["SVG", "PNG"], updatedAt: AT, download: { state: "ready", url: "https://files.example/logo.zip" }, canRequest: true };
const request = {
  id: ID(10), reference: "BR-1", assetId: ID(1), assetName: "Sample logo", channel: "website", description: "On our partner page.", publishOn: null, revises: null,
  status: "submitted", decision: { state: "waiting" }, revocation: null, history: [{ id: "e1", kind: "submitted", at: AT }], canRevise: false, submittedAt: AT, updatedAt: AT,
};
const approved = { ...request, status: "approved", decision: { state: "approved", decidedAt: AT, note: null, approvalRef: "WA-1" } };

describe("BrandAssetSchema", () => {
  it("accepts a ready, a failed and a partnership-only asset", () => {
    expect(BrandAssetSchema.safeParse(asset).success).toBe(true);
    expect(BrandAssetSchema.safeParse({ ...asset, download: { state: "failed" } }).success).toBe(true);
    expect(BrandAssetSchema.safeParse({ ...asset, kind: "partnership_lockup", download: { state: "partnership_only" }, canRequest: false }).success).toBe(true);
  });

  it("limits only the partnership lockup, and does not let it be requested before approval", () => {
    expect(BrandAssetSchema.safeParse({ ...asset, download: { state: "partnership_only" }, canRequest: false }).success).toBe(false);
    expect(BrandAssetSchema.safeParse({ ...asset, kind: "partnership_lockup", download: { state: "partnership_only" } }).success).toBe(false);
  });

  it("refuses download links that are not HTTPS", () => {
    expect(BrandAssetSchema.safeParse({ ...asset, download: { state: "ready", url: "javascript:alert(1)" } }).success).toBe(false);
    expect(BrandAssetSchema.safeParse({ ...asset, download: { state: "ready", url: "http://files.example/a" } }).success).toBe(false);
  });
});

describe("BrandAssetsResponseSchema", () => {
  it("gives the next step exactly when no asset is listed", () => {
    expect(BrandAssetsResponseSchema.safeParse({ items: [], noAssets: "await_approval", refreshedAt: AT }).success).toBe(true);
    expect(BrandAssetsResponseSchema.safeParse({ items: [], noAssets: null, refreshedAt: AT }).success).toBe(false);
    expect(BrandAssetsResponseSchema.safeParse({ items: [asset], noAssets: "none_published", refreshedAt: AT }).success).toBe(false);
    expect(BrandAssetsResponseSchema.safeParse({ items: [asset, asset], noAssets: null, refreshedAt: AT }).success).toBe(false);
  });
});

describe("BrandRequestSchema", () => {
  it("accepts each status with the decision that gives it", () => {
    expect(BrandRequestSchema.safeParse(request).success).toBe(true);
    expect(BrandRequestSchema.safeParse(approved).success).toBe(true);
    expect(BrandRequestSchema.safeParse({ ...request, status: "changes_requested", decision: { state: "changes_requested", decidedAt: AT, note: "Use the light logo." }, canRevise: true }).success).toBe(true);
    expect(BrandRequestSchema.safeParse({ ...request, status: "declined", decision: { state: "declined", decidedAt: AT, note: "Not for this use." } }).success).toBe(true);
    expect(BrandRequestSchema.safeParse({ ...approved, status: "revoked", revocation: { revokedAt: AT, reason: "Logo replaced.", stopUseBy: "2026-12-19" } }).success).toBe(true);
  });

  it("refuses a status the decision does not give", () => {
    expect(BrandRequestSchema.safeParse({ ...request, status: "approved" }).success).toBe(false);
    expect(BrandRequestSchema.safeParse({ ...approved, revocation: { revokedAt: AT, reason: "Replaced.", stopUseBy: "2026-12-19" } }).success).toBe(false);
    expect(BrandRequestSchema.safeParse({ ...request, status: "revoked", revocation: { revokedAt: AT, reason: "Replaced.", stopUseBy: "2026-12-19" } }).success).toBe(false);
  });

  it("allows a revision only after changes were requested", () => {
    expect(BrandRequestSchema.safeParse({ ...request, canRevise: true }).success).toBe(false);
  });

  it("requires a written approval reference on every approval", () => {
    expect(BrandRequestSchema.safeParse({ ...approved, decision: { state: "approved", decidedAt: AT, note: null } }).success).toBe(false);
  });
});

describe("BrandRevocationSchema", () => {
  it("keeps the stop-use day on or after the revocation", () => {
    expect(BrandRevocationSchema.safeParse({ revokedAt: AT, reason: "Replaced.", stopUseBy: "2026-12-11" }).success).toBe(false);
  });
});

describe("BrandRequestCreateSchema", () => {
  it("trims the intended use and refuses an empty one", () => {
    const body = { assetId: ID(1), channel: "paid_ads", description: "  Search ads  ", publishOn: "2027-01-05", revises: null };
    expect(BrandRequestCreateSchema.parse(body).description).toBe("Search ads");
    expect(BrandRequestCreateSchema.safeParse({ ...body, description: "   " }).success).toBe(false);
  });
});
