import { describe, expect, it } from "vitest";
import { teamPreviewEnabled } from "./feature-flags";

describe("teamPreviewEnabled", () => {
  it("defaults on and accepts explicit on and off values", () => {
    expect(teamPreviewEnabled(undefined)).toBe(true);
    expect(teamPreviewEnabled("true")).toBe(true);
    expect(teamPreviewEnabled("false")).toBe(false);
  });

  it("rejects ambiguous values", () => {
    expect(() => teamPreviewEnabled("0")).toThrow(/TEAM_PREVIEW_ENABLED/);
  });
});
