import { describe, expect, it } from "vitest";
import { STATE_KINDS, STATE_TONE, toneColors } from "./state-kind";

describe("state tones", () => {
  it("gives every state a tone drawn from palette tokens", () => {
    for (const kind of STATE_KINDS) {
      const { soft, strong } = toneColors(kind);
      expect(soft).toMatch(/^var\(--cb-/);
      expect(strong).toMatch(/^var\(--cb-/);
    }
  });

  it("never draws a failure or a gate in the neutral tone", () => {
    expect(STATE_TONE.loadFailed).toBe("danger");
    expect(STATE_TONE.noAccess).toBe("warning");
    expect(STATE_TONE.locked).toBe("warning");
    expect(STATE_TONE.success).toBe("success");
  });
});
