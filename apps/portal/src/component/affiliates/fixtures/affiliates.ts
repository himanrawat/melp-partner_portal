import type { AffiliateIneligibleReason, AffiliateLink, AffiliateLinksResponse } from "@melp/contracts/draft";

/*
 * Development preview only (affiliates-dev-preview.tsx); never imported by a
 * production page. Sample link names and destinations on `.example` links,
 * and sample counts; none is a real campaign, policy or result.
 */

export type SampleId = "sample" | "no_links" | "no_policy" | "cannot_create" | AffiliateIneligibleReason;

const DAY = 86_400_000;
const at = (now: Date, days: number) => new Date(now.getTime() + days * DAY).toISOString();
const uuid = (n: number) => `4e3d2c1b-0a9f-4e8d-8c7b-${String(n).padStart(12, "0")}`;
const DESTINATIONS = [
  { id: "home", label: "Sample home page" },
  { id: "pricing", label: "Sample pricing page" },
  { id: "trial", label: "Sample free trial" },
];

function links(now: Date): AffiliateLink[] {
  const [home, pricing, trial] = DESTINATIONS as [
    (typeof DESTINATIONS)[0],
    (typeof DESTINATIONS)[0],
    (typeof DESTINATIONS)[0],
  ];
  return [
    {
      id: uuid(1),
      name: "Sample newsletter",
      destination: pricing,
      url: "https://go.example/s-news",
      status: "active",
      performance: { state: "pending" },
      createdAt: at(now, -1),
    },
    {
      id: uuid(2),
      name: "Sample webinar",
      destination: trial,
      url: "https://go.example/s-webinar",
      status: "active",
      performance: { state: "ready", clicks: 412, signUps: 38, conversions: 9, refreshedAt: at(now, 0) },
      createdAt: at(now, -21),
    },
    {
      id: uuid(3),
      name: "Sample blog post",
      destination: home,
      url: "https://go.example/s-blog",
      status: "active",
      performance: { state: "failed" },
      createdAt: at(now, -35),
    },
    {
      id: uuid(4),
      name: "Sample spring campaign",
      destination: pricing,
      url: "https://go.example/s-spring",
      status: "paused",
      performance: { state: "ready", clicks: 1290, signUps: 71, conversions: 14, refreshedAt: at(now, 0) },
      createdAt: at(now, -90),
    },
  ];
}

export function sample(id: SampleId, now: Date): AffiliateLinksResponse {
  const refreshedAt = now.toISOString();
  if (id === "finish_onboarding" || id === "await_approval" || id === "track_not_eligible") {
    return {
      eligibility: { eligible: false, reason: id },
      canCreate: false,
      destinations: [],
      attribution: null,
      items: [],
      refreshedAt,
    };
  }
  return {
    eligibility: { eligible: true },
    canCreate: id !== "cannot_create",
    destinations: DESTINATIONS,
    attribution: id === "no_policy" ? null : { windowDays: 30 },
    items: id === "no_links" || id === "cannot_create" ? [] : links(now),
    refreshedAt,
  };
}
