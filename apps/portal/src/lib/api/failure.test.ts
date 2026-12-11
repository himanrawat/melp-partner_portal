import { describe, expect, it } from "vitest";
import { nextListFailure } from "./failure";

describe("nextListFailure", () => {
  it("keeps a lost session or access until a read succeeds", () => {
    expect(nextListFailure("failSession", "failUnavailable")).toBe("failSession");
    expect(nextListFailure("failDenied", "failUnavailable")).toBe("failDenied");
    expect(nextListFailure("failDenied", "failSession")).toBe("failSession");
  });
  it("otherwise shows the newest failure", () => {
    expect(nextListFailure(null, "failUnavailable")).toBe("failUnavailable");
    expect(nextListFailure("failUnavailable", "failDenied")).toBe("failDenied");
  });
});
