import { describe, expect, it } from "vitest";
import { formatCompactTokens } from "./token-format";

describe("compact token telemetry", () => {
  it("promotes rounded thousands instead of displaying 1000k", () => {
    expect(formatCompactTokens(999499)).toBe("999k");
    expect(formatCompactTokens(999500)).toBe("1.0M");
    expect(formatCompactTokens(999800)).toBe("1.0M");
    expect(formatCompactTokens(1000000)).toBe("1.0M");
  });
  it("keeps normal compact formatting", () => {
    expect(formatCompactTokens(57060)).toBe("57.1k");
    expect(formatCompactTokens(131000)).toBe("131k");
    expect(formatCompactTokens(9900000)).toBe("9.9M");
    expect(formatCompactTokens(999)).toBe("999");
  });
});
