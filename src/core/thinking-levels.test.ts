import { describe, expect, it } from "vitest";
import { readPreferredThinking, writePreferredThinking, restoreThinkingPreference } from "./thinking-levels";

function memoryStorage() {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
}

describe("preferred thinking level", () => {
  it("persists explicit choices, including off, across reloads", () => {
    const storage = memoryStorage();
    expect(readPreferredThinking(storage)).toBeNull();
    writePreferredThinking(storage, "high");
    expect(readPreferredThinking(storage)).toBe("high");
    writePreferredThinking(storage, "off");
    expect(readPreferredThinking(storage)).toBe("off");
  });

  it("restores only supported choices without losing them on unsupported models", async () => {
    const storage = memoryStorage();
    writePreferredThinking(storage, "high");
    const calls: Record<string, unknown>[] = [];
    let levels = ["off"];
    const request = async (record: Record<string, unknown>) => {
      calls.push(record);
      return { success: true, data: { levels } };
    };
    expect(await restoreThinkingPreference(readPreferredThinking(storage), request, "off")).toBe(false);
    expect(calls.map(c => c.type)).toEqual(["get_available_thinking_levels"]);
    expect(readPreferredThinking(storage)).toBe("high");
    levels = ["off", "low", "high"];
    calls.length = 0;
    expect(await restoreThinkingPreference(readPreferredThinking(storage), request, "low")).toBe(true);
    expect(calls).toEqual([{ type: "get_available_thinking_levels" }, { type: "set_thinking_level", level: "high" }]);
  });

  it("does not send RPCs without a preference or when it is already effective", async () => {
    const request = async () => { throw new Error("unexpected RPC"); };
    expect(await restoreThinkingPreference(null, request)).toBe(false);
    expect(await restoreThinkingPreference("high", request, "high")).toBe(false);
  });

  it("reports failed Pi requests without trying to guess a level", async () => {
    const request = async () => ({ success: false, error: "rejected" });
    await expect(restoreThinkingPreference("high", request)).rejects.toThrow("rejected");
  });
});
