import { describe, expect, it } from "vitest";
import {
  AssetDownloadLinkSchema,
  BrandAssetSchema,
  BrandAssetsResponseSchema,
  BrandRequestCreateSchema,
  BrandRequestListResponseSchema,
  BrandRequestSchema,
  BrandRevocationSchema,
} from "./brand.js";

const AT = "2026-12-12T09:00:00Z";
const ID = (n: number) => `3c2b1a0f-4d5e-4f60-8a1b-${String(n).padStart(12, "0")}`;
/** History events, all at AT, in the given order. */
const events = (...kinds: readonly string[]) => kinds.map((kind, n) => ({ id: `e${n}`, kind, at: AT }));
const asset = {
  id: ID(1),
  name: "Sample logo",
  summary: "What it is for.",
  kind: "logo",
  formats: ["SVG", "PNG"],
  updatedAt: AT,
  download: { state: "ready" },
  canRequest: true,
};
const request = {
  id: ID(10),
  reference: "BR-1",
  assetId: ID(1),
  assetName: "Sample logo",
  channel: "website",
  description: "On our partner page.",
  publishOn: null,
  revises: null,
  status: "submitted",
  decision: { state: "waiting" },
  revocation: null,
  history: events("submitted"),
  canRevise: false,
  submittedAt: AT,
  updatedAt: AT,
};
const approved = {
  ...request,
  status: "approved",
  decision: { state: "approved", decidedAt: AT, decidedBy: "Sample approver", note: null, approvalRef: "WA-1" },
  history: events("submitted", "approved"),
};
const revoked = {
  ...approved,
  status: "revoked",
  revocation: { revokedAt: AT, revokedBy: "Sample approver", reason: "Logo replaced.", stopUseBy: "2026-12-19" },
  history: events("submitted", "approved", "revoked"),
};

describe("BrandAssetSchema", () => {
  it("accepts a ready, a failed and a partnership-only asset", () => {
    expect(BrandAssetSchema.safeParse(asset).success).toBe(true);
    expect(BrandAssetSchema.safeParse({ ...asset, download: { state: "failed" } }).success).toBe(true);
    expect(
      BrandAssetSchema.safeParse({
        ...asset,
        kind: "partnership_lockup",
        download: { state: "partnership_only" },
        canRequest: false,
      }).success,
    ).toBe(true);
  });

  it("limits only the partnership lockup, and does not let it be requested before approval", () => {
    expect(
      BrandAssetSchema.safeParse({ ...asset, download: { state: "partnership_only" }, canRequest: false }).success,
    ).toBe(false);
    expect(
      BrandAssetSchema.safeParse({ ...asset, kind: "partnership_lockup", download: { state: "partnership_only" } })
        .success,
    ).toBe(false);
  });

  it("lists each format once", () => {
    expect(BrandAssetSchema.safeParse({ ...asset, formats: ["SVG", "SVG"] }).success).toBe(false);
  });

  it("refuses download links that are not HTTPS", () => {
    // the list never carries a link: it is made when the member downloads, so it can't have expired
    expect(
      BrandAssetSchema.safeParse({ ...asset, download: { state: "ready", url: "https://files.example/a" } }).success,
    ).toBe(false);
    expect(AssetDownloadLinkSchema.safeParse({ url: "https://files.example/a", expiresAt: AT }).success).toBe(true);
    expect(AssetDownloadLinkSchema.safeParse({ url: "javascript:alert(1)", expiresAt: AT }).success).toBe(false);
    expect(AssetDownloadLinkSchema.safeParse({ url: "http://files.example/a", expiresAt: AT }).success).toBe(false);
  });
});

describe("BrandAssetsResponseSchema", () => {
  it("gives the next step exactly when no asset is listed", () => {
    expect(
      BrandAssetsResponseSchema.safeParse({ items: [], noAssets: "await_approval", refreshedAt: AT }).success,
    ).toBe(true);
    expect(BrandAssetsResponseSchema.safeParse({ items: [], noAssets: null, refreshedAt: AT }).success).toBe(false);
    expect(
      BrandAssetsResponseSchema.safeParse({ items: [asset], noAssets: "none_published", refreshedAt: AT }).success,
    ).toBe(false);
    expect(
      BrandAssetsResponseSchema.safeParse({ items: [asset, asset], noAssets: null, refreshedAt: AT }).success,
    ).toBe(false);
  });
});

describe("BrandRequestSchema", () => {
  it("accepts each status with the decision that gives it", () => {
    expect(BrandRequestSchema.safeParse(request).success).toBe(true);
    expect(BrandRequestSchema.safeParse(approved).success).toBe(true);
    expect(
      BrandRequestSchema.safeParse({
        ...request,
        status: "changes_requested",
        decision: {
          state: "changes_requested",
          decidedAt: AT,
          decidedBy: "Sample approver",
          note: "Use the light logo.",
        },
        history: events("submitted", "changes_requested"),
        canRevise: true,
      }).success,
    ).toBe(true);
    expect(
      BrandRequestSchema.safeParse({
        ...request,
        status: "declined",
        decision: { state: "declined", decidedAt: AT, decidedBy: "Sample approver", note: "Not for this use." },
        history: events("submitted", "declined"),
      }).success,
    ).toBe(true);
    expect(BrandRequestSchema.safeParse(revoked).success).toBe(true);
  });

  it("requires the history to record the decision and the revocation", () => {
    expect(BrandRequestSchema.safeParse({ ...approved, history: events("submitted") }).success).toBe(false);
    expect(
      BrandRequestSchema.safeParse({
        ...approved,
        history: [...events("submitted"), { id: "late", kind: "approved", at: "2026-12-13T09:00:00Z" }],
      }).success,
    ).toBe(false);
    expect(BrandRequestSchema.safeParse({ ...revoked, history: events("submitted", "approved") }).success).toBe(false);
    expect(BrandRequestSchema.safeParse({ ...approved, history: events("approved") }).success).toBe(false);
    expect(
      BrandRequestSchema.safeParse({ ...approved, history: events("revoked", "submitted", "approved") }).success,
    ).toBe(false);
    expect(
      BrandRequestSchema.safeParse({ ...approved, history: events("submitted", "approved", "approved") }).success,
    ).toBe(false);
  });

  it("keeps the history in time order: submitted, then decided, then revoked", () => {
    const EARLIER = "2026-12-11T09:00:00Z";
    expect(
      BrandRequestSchema.safeParse({
        ...approved,
        history: [
          { id: "e1", kind: "approved", at: AT },
          { id: "e0", kind: "submitted", at: EARLIER },
        ],
        submittedAt: EARLIER,
      }).success,
    ).toBe(false);
    expect(
      BrandRequestSchema.safeParse({
        ...approved,
        decision: { ...approved.decision, decidedAt: EARLIER },
        history: [
          { id: "e0", kind: "approved", at: EARLIER },
          { id: "e1", kind: "submitted", at: AT },
        ],
      }).success,
    ).toBe(false);
    const revokedEarly = {
      ...revoked,
      revocation: { ...revoked.revocation, revokedAt: EARLIER, stopUseBy: "2026-12-18" },
      history: [{ id: "e0", kind: "revoked", at: EARLIER }, ...events("submitted", "approved")],
    };
    expect(BrandRequestSchema.safeParse(revokedEarly).success).toBe(false);
  });

  it("refuses a status the decision does not give", () => {
    expect(BrandRequestSchema.safeParse({ ...request, status: "approved" }).success).toBe(false);
    expect(
      BrandRequestSchema.safeParse({
        ...approved,
        revocation: { revokedAt: AT, revokedBy: "Sample approver", reason: "Replaced.", stopUseBy: "2026-12-19" },
      }).success,
    ).toBe(false);
    expect(
      BrandRequestSchema.safeParse({
        ...request,
        status: "revoked",
        revocation: { revokedAt: AT, revokedBy: "Sample approver", reason: "Replaced.", stopUseBy: "2026-12-19" },
      }).success,
    ).toBe(false);
  });

  it("allows a revision only after changes were requested", () => {
    expect(BrandRequestSchema.safeParse({ ...request, canRevise: true }).success).toBe(false);
  });

  it("requires a written approval reference on every approval", () => {
    expect(
      BrandRequestSchema.safeParse({
        ...approved,
        decision: { state: "approved", decidedAt: AT, decidedBy: "Sample approver", note: null },
      }).success,
    ).toBe(false);
  });
});

describe("BrandRequestListResponseSchema", () => {
  it("lists requests newest first", () => {
    const older = {
      ...request,
      id: ID(11),
      submittedAt: "2026-12-01T09:00:00Z",
      history: [{ id: "e0", kind: "submitted", at: "2026-12-01T09:00:00Z" }],
    };
    expect(BrandRequestListResponseSchema.safeParse({ items: [request, older], refreshedAt: AT }).success).toBe(true);
    expect(BrandRequestListResponseSchema.safeParse({ items: [older, request], refreshedAt: AT }).success).toBe(false);
  });
});

describe("BrandRevocationSchema", () => {
  it("refuses a reason with no visible text", () => {
    expect(
      BrandRevocationSchema.safeParse({
        revokedAt: AT,
        revokedBy: "Sample approver",
        reason: "   ",
        stopUseBy: "2026-12-19",
      }).success,
    ).toBe(false);
  });

  it("keeps the stop-use day on or after the revocation", () => {
    expect(
      BrandRevocationSchema.safeParse({
        revokedAt: AT,
        revokedBy: "Sample approver",
        reason: "Replaced.",
        stopUseBy: "2026-12-11",
      }).success,
    ).toBe(false);
  });
});

describe("BrandRequestCreateSchema", () => {
  it("trims the intended use and refuses an empty one", () => {
    const body = {
      assetId: ID(1),
      channel: "paid_ads",
      description: "  Search ads  ",
      publishOn: "2027-01-05",
      revises: null,
    };
    expect(BrandRequestCreateSchema.parse(body).description).toBe("Search ads");
    expect(BrandRequestCreateSchema.safeParse({ ...body, description: "   " }).success).toBe(false);
  });
});

describe("decision approver", () => {
  it("names who decided and who revoked", () => {
    expect(
      BrandRequestSchema.safeParse({
        ...approved,
        decision: { state: "approved", decidedAt: AT, note: null, approvalRef: "WA-1" },
      }).success,
    ).toBe(false);
    expect(
      BrandRevocationSchema.safeParse({ revokedAt: AT, reason: "Replaced.", stopUseBy: "2026-12-19" }).success,
    ).toBe(false);
  });
});

describe("stop-use deadline", () => {
  it("falls within seven days of the stop request", () => {
    expect(
      BrandRevocationSchema.safeParse({
        revokedAt: AT,
        revokedBy: "Sample approver",
        reason: "Replaced.",
        stopUseBy: "2026-12-19",
      }).success,
    ).toBe(true);
    expect(
      BrandRevocationSchema.safeParse({
        revokedAt: AT,
        revokedBy: "Sample approver",
        reason: "Replaced.",
        stopUseBy: "2026-12-20",
      }).success,
    ).toBe(false);
  });
});
