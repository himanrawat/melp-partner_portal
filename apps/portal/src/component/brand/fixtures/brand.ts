import type {
  BrandAsset,
  BrandAssetsResponse,
  BrandRequest,
  BrandRequestListResponse,
  NoAssetsReason,
} from "@melp/contracts/draft";

/*
 * Development preview only (brand-dev-preview.tsx); never imported by a
 * production page. Sample asset names on `.example` links and sample
 * requests; none is Melp's published brand kit or a real approval.
 */

export type SampleId = "sample" | "no_requests" | "lockup_limited" | NoAssetsReason;

export type BrandSample = Readonly<{ assets: BrandAssetsResponse; requests: BrandRequestListResponse }>;

const DAY = 86_400_000;
const at = (now: Date, days: number) => new Date(now.getTime() + days * DAY).toISOString();
const day = (now: Date, days: number) => at(now, days).slice(0, 10);
const uuid = (n: number) => `5b8e2f14-7a3c-4d1e-9b2a-${String(n).padStart(12, "0")}`;

function assets(now: Date, lockupLimited: boolean): BrandAsset[] {
  const updatedAt = at(now, -30);
  return [
    {
      id: uuid(1),
      name: "Sample logo pack",
      summary: "A sample set of logo files in light and dark versions.",
      kind: "logo",
      formats: ["SVG", "PNG"],
      updatedAt,
      download: { state: "ready" },
      canRequest: true,
    },
    lockupLimited
      ? {
          id: uuid(2),
          name: "Sample partnership lockup",
          summary: "A sample lockup that pairs the partner's logo with the Melp logo.",
          kind: "partnership_lockup",
          formats: ["SVG"],
          updatedAt,
          download: { state: "partnership_only" },
          canRequest: false,
        }
      : {
          id: uuid(2),
          name: "Sample partnership lockup",
          summary: "A sample lockup that pairs the partner's logo with the Melp logo.",
          kind: "partnership_lockup",
          formats: ["SVG"],
          updatedAt,
          download: { state: "ready" },
          canRequest: true,
        },
    {
      id: uuid(3),
      name: "Sample brand guidelines",
      summary: "A sample guide to spacing, colour and wording.",
      kind: "guidelines",
      formats: ["PDF"],
      updatedAt: at(now, -12),
      download: { state: "ready" },
      canRequest: false,
    },
    {
      id: uuid(4),
      name: "Sample event banner",
      summary: "A sample banner template for events and webinars.",
      kind: "template",
      formats: ["FIG", "PDF"],
      updatedAt,
      download: { state: "failed" },
      canRequest: true,
    },
    {
      id: uuid(5),
      name: "Sample product images",
      summary: "A sample set of product screenshots.",
      kind: "image",
      formats: ["PNG"],
      updatedAt: at(now, -3),
      download: { state: "ready" },
      canRequest: true,
    },
  ];
}

function requests(now: Date): BrandRequest[] {
  const base = { publishOn: null, revises: null, canRevise: false } as const;
  return [
    {
      ...base,
      id: uuid(101),
      reference: "BR-1042",
      assetId: uuid(1),
      assetName: "Sample logo pack",
      channel: "website",
      description: "A sample use: our partner page, next to the product description.",
      publishOn: day(now, 14),
      status: "submitted",
      decision: { state: "waiting" },
      revocation: null,
      history: [{ id: "h101-1", kind: "submitted", at: at(now, -1) }],
      submittedAt: at(now, -1),
      updatedAt: at(now, -1),
    },
    {
      ...base,
      id: uuid(102),
      reference: "BR-1038",
      assetId: uuid(4),
      assetName: "Sample event banner",
      channel: "event",
      description: "A sample use: a banner at a regional partner event.",
      canRevise: true,
      status: "changes_requested",
      decision: {
        state: "changes_requested",
        decidedAt: at(now, -2),
        decidedBy: "Sample brand approver",
        note: "A sample note: please use the current banner size and leave clear space around the logo.",
      },
      revocation: null,
      history: [
        { id: "h102-1", kind: "submitted", at: at(now, -5) },
        { id: "h102-2", kind: "changes_requested", at: at(now, -2) },
      ],
      submittedAt: at(now, -5),
      updatedAt: at(now, -2),
    },
    {
      ...base,
      id: uuid(103),
      reference: "BR-1031",
      assetId: uuid(5),
      assetName: "Sample product images",
      channel: "paid_ads",
      description: "A sample use: search ads that name the product.",
      status: "approved",
      decision: {
        state: "approved",
        decidedAt: at(now, -9),
        decidedBy: "Sample brand approver",
        note: "A sample note: approved for search ads only.",
        approvalRef: "WA-SAMPLE-0031",
      },
      revocation: null,
      history: [
        { id: "h103-1", kind: "submitted", at: at(now, -12) },
        { id: "h103-2", kind: "approved", at: at(now, -9) },
      ],
      submittedAt: at(now, -12),
      updatedAt: at(now, -9),
    },
    {
      ...base,
      id: uuid(104),
      reference: "BR-1019",
      assetId: uuid(1),
      assetName: "Sample logo pack",
      channel: "print",
      description: "A sample use: a printed brochure.",
      status: "revoked",
      decision: {
        state: "approved",
        decidedAt: at(now, -40),
        decidedBy: "Sample brand approver",
        note: null,
        approvalRef: "WA-SAMPLE-0019",
      },
      revocation: {
        revokedAt: at(now, -3),
        revokedBy: "Sample brand approver",
        reason: "A sample reason: this logo version has been replaced.",
        stopUseBy: day(now, 4),
      },
      history: [
        { id: "h104-1", kind: "submitted", at: at(now, -44) },
        { id: "h104-2", kind: "approved", at: at(now, -40) },
        { id: "h104-3", kind: "revoked", at: at(now, -3) },
      ],
      submittedAt: at(now, -44),
      updatedAt: at(now, -3),
    },
    {
      ...base,
      id: uuid(105),
      reference: "BR-1007",
      assetId: uuid(3),
      assetName: "Sample brand guidelines",
      channel: "social",
      description: "A sample use: a social post that quotes the guidelines.",
      status: "declined",
      decision: {
        state: "declined",
        decidedAt: at(now, -60),
        decidedBy: "Sample brand approver",
        note: "A sample note: the guidelines are for reference and are not published.",
      },
      revocation: null,
      history: [
        { id: "h105-1", kind: "submitted", at: at(now, -63) },
        { id: "h105-2", kind: "declined", at: at(now, -60) },
      ],
      submittedAt: at(now, -63),
      updatedAt: at(now, -60),
    },
  ];
}

export function sample(id: SampleId, now: Date): BrandSample {
  const refreshedAt = now.toISOString();
  if (id === "finish_onboarding" || id === "await_approval" || id === "none_published") {
    return { assets: { items: [], noAssets: id, refreshedAt }, requests: { items: [], refreshedAt } };
  }
  return {
    assets: { items: assets(now, id === "lockup_limited"), noAssets: null, refreshedAt },
    requests: { items: id === "no_requests" ? [] : requests(now), refreshedAt },
  };
}
