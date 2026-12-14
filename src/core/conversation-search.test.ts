import { describe, expect, it } from "vitest";
import { searchConversation, nextConversationMatch } from "./conversation-search";
import type { TranscriptTurn } from "./chat-logic";

const turns: TranscriptTurn[] = [
  { key: "a", userItems: [{ id: "u", kind: "user", text: "Check Retry" }], agentItems: [
    { id: "think", kind: "thinking", text: "consider retry" },
    { id: "tool", kind: "tool", title: "Bash", text: "", toolOutput: "x".repeat(30000) + " RETRY test" },
    { id: "compact", kind: "tool", title: "compact", text: "", compactionSummary: "Retry was configured" },
  ] },
  { key: "b", userItems: [], agentItems: [{ id: "a", kind: "assistant", text: "retry retry" }] },
];
describe("conversation search", () => {
  it("finds raw content in all turns, including hidden reasoning, tools and compaction", () => {
    const results = searchConversation(turns, " ReTrY ");
    expect(results.map((match) => match.itemId)).toEqual(["u", "think", "tool", "compact", "a"]);
    expect(results[2].match).toBe("RETRY");
    expect(results[2].before.length).toBeLessThan(80);
    expect(results[4].turnKey).toBe("b");
  });
  it("returns no results for empty queries and wraps navigation", () => {
    expect(searchConversation(turns, " ")).toEqual([]);
    expect(nextConversationMatch(0, 5, -1)).toBe(4);
    expect(nextConversationMatch(4, 5, 1)).toBe(0);
    expect(nextConversationMatch(0, 0, 1)).toBe(0);
  });
});
