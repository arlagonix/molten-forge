import { describe, expect, it } from "vitest";
import { retryCountdownLabel, retryDeadlineMs, retrySecondsRemaining } from "./retry-countdown";

describe("Pi retry countdown", () => {
  it("counts down on actual elapsed time and clamps at zero", () => {
    const deadline = retryDeadlineMs(5000, 10000)!;
    expect([0, 1000, 2000, 3000, 4000, 5000, 9000].map(elapsed => retrySecondsRemaining(deadline, 10000 + elapsed))).toEqual([5, 4, 3, 2, 1, 0, 0]);
  });
  it("uses the same deadline for both visible labels", () => {
    expect(retryCountdownLabel({ label: "Retry 3/100", deadlineMs: 15000, separator: " · " }, 12500)).toBe("Retry 3/100 · 3s");
    expect(retryCountdownLabel({ label: "Retrying 3/100", deadlineMs: 15000, separator: " in " }, 12500)).toBe("Retrying 3/100 in 3s");
  });
  it("handles missing and invalid delays without a countdown", () => {
    expect(retryDeadlineMs(0, 10000)).toBeUndefined();
    expect(retryDeadlineMs(NaN, 10000)).toBeUndefined();
    expect(retryCountdownLabel({ label: "Retrying", separator: " in " }, 10000)).toBe("Retrying");
  });
});
