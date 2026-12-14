import { describe, expect, it } from "vitest";
import { assistantTokensPerSecond, averageConversationTps, formatAssistantTps } from "./message-throughput";

describe("per-assistant message throughput from Pi metadata", () => {
  it("calculates average request throughput from persisted Pi usage and duration", () => {
    expect(assistantTokensPerSecond(150, 3000)).toBe(50);
    expect(assistantTokensPerSecond(4096, 71859)).toBe(57);
    expect(formatAssistantTps(50)).toBe("50.0 tok/s");
  });

  it("omits missing, invalid and failed Pi metrics, but accepts valid interrupted metrics", () => {
    expect(assistantTokensPerSecond(undefined, 3000)).toBeUndefined();
    expect(assistantTokensPerSecond(150, undefined)).toBeUndefined();
    expect(assistantTokensPerSecond(150, 0)).toBeUndefined();
    expect(assistantTokensPerSecond(150, -1)).toBeUndefined();
    expect(assistantTokensPerSecond(0, 3000)).toBeUndefined();
    expect(assistantTokensPerSecond(NaN, 3000)).toBeUndefined();
    expect(assistantTokensPerSecond(150, Infinity)).toBeUndefined();
    expect(assistantTokensPerSecond(150, 3000, "error")).toBeUndefined();
    expect(assistantTokensPerSecond(150, 3000, "aborted")).toBe(50);
    expect(assistantTokensPerSecond(150, 3000, "error", true)).toBe(50);
    expect(assistantTokensPerSecond(undefined, 3000, "aborted")).toBeUndefined();
    expect(assistantTokensPerSecond(150, 3000, "stop")).toBe(50);
    expect(formatAssistantTps(undefined)).toBe("");
  });
});


describe("conversation throughput", () => {
  const request = (id: string, tokens: number, ms: number, extra = {}) => ({
    id, modelOutputTokens: tokens, modelDurationMs: ms, ...extra,
  });

  it("weights by inference duration, not the number of requests or tool execution time", () => {
    expect(averageConversationTps([
      request("a", 100, 1000, { durationMs: 61000 }),
      request("b", 100, 4000, { durationMs: 64000 }),
    ])).toBe(40);
  });

  it("counts shared thinking and parallel tool metadata once per model request", () => {
    expect(averageConversationTps([
      request("thinking", 100, 1000, { modelRequestId: "first" }),
      request("tool-a", 100, 1000, { modelRequestId: "first" }),
      request("tool-b", 100, 1000, { modelRequestId: "first" }),
      request("assistant", 100, 4000, { modelRequestId: "second" }),
    ])).toBe(40);
  });

  it("does not merge separate requests with identical usage and duration", () => {
    expect(averageConversationTps([
      request("a", 100, 1000, { modelRequestId: "one" }),
      request("b", 100, 1000, { modelRequestId: "two" }),
      request("c", 100, 4000, { modelRequestId: "three" }),
    ])).toBe(50);
  });

  it("ignores incomplete and failed metrics but includes valid interrupted requests", () => {
    expect(averageConversationTps([
      { id: "live" },
      { id: "legacy", modelOutputTokens: 999 },
      request("zero", 100, 0),
      request("invalid", 100, Infinity),
      request("error", 900, 1000, { modelStopReason: "error" }),
      request("aborted", 50, 1000, { modelStopReason: "aborted", state: "interrupted" }),
      request("ok", 150, 1000),
    ])).toBe(100);
    expect(averageConversationTps([])).toBeUndefined();
    expect(averageConversationTps([{ id: "old", modelOutputTokens: 999 }])).toBeUndefined();
  });

  it("rounds only the combined throughput", () => {
    expect(averageConversationTps([request("a", 1, 700), request("b", 1, 800)])).toBe(1.3);
  });
});
