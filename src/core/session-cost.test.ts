import { describe, expect, it } from "vitest";
import { formatSessionCost, validSessionCost } from "./session-cost";

describe("Pi session cost", () => {
  it("accepts only a positive finite numeric USD total", () => {
    expect(validSessionCost(0.412)).toBe(0.412);
    for (const input of [undefined, null, 0, -1, Number.NaN, Number.POSITIVE_INFINITY, "0.412"]) {
      expect(validSessionCost(input)).toBeNull();
    }
  });

  it("formats paid usage without introducing misleading zero-dollar totals", () => {
    expect(formatSessionCost(0.412)).toBe("$0.412");
    expect(formatSessionCost(1.46)).toBe("$1.46");
    expect(formatSessionCost(0.0039)).toBe("$0.0039");
    expect(formatSessionCost(0.00001)).toBe("<$0.0001");
    expect(formatSessionCost(null)).toBeNull();
    expect(formatSessionCost(0)).toBeNull();
  });
});
