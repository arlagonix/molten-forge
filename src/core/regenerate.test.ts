import { describe, expect, it } from "vitest";
import { latestRegenerationPrompt, latestRegenerationTarget } from "./regenerate";
import { buildTranscriptTurns, type TranscriptItem } from "./chat-logic";
const assistant = { role: "assistant", content: "response" };
const user = { role: "user", __mfEntryId: "entry-2", content: [
  { type: "text", text: "Prompt\n" }, { type: "image", data: "YWJj", mimeType: "image/png" },
] };
describe("regenerate from persisted Pi messages", () => {
  it("selects the latest user entry and preserves Pi's exact text and images", () => {
    expect(latestRegenerationPrompt([{ ...user, __mfEntryId: "entry-1" }, assistant, user, assistant])).toEqual({
      entryId: "entry-2", message: "Prompt\n", images: [{ type: "image", data: "YWJj", mimeType: "image/png" }],
    });
  });
  it("rejects missing IDs, pending user messages and unsupported content", () => {
    expect(latestRegenerationPrompt([user])).toBeNull();
    expect(latestRegenerationPrompt([user, assistant, user])).toBeNull();
    expect(latestRegenerationPrompt([{ ...user, __mfEntryId: undefined }, assistant])).toBeNull();
    expect(latestRegenerationPrompt([{ ...user, content: [{ type: "unsupported" }] }, assistant])).toBeNull();
  });
});


describe("regenerate action placement", () => {
  const items: TranscriptItem[] = [
    { id: "u1", kind: "user", text: "first" },
    { id: "a1", kind: "assistant", text: "first answer" },
    { id: "u2", kind: "user", text: "second" },
    { id: "a2", kind: "assistant", text: "intermediate" },
    { id: "a3", kind: "assistant", text: "final answer" },
  ];
  it("targets only the latest settled answer, including an interrupted textless response", () => {
    expect(latestRegenerationTarget(buildTranscriptTurns(items), false)).toBe("a3");
    expect(latestRegenerationTarget(buildTranscriptTurns(items), true)).toBeNull();
    expect(latestRegenerationTarget(buildTranscriptTurns([...items, { id: "u3", kind: "user", text: "pending" }]), false)).toBeNull();
    const interrupted: TranscriptItem = { id: "a4", kind: "assistant", text: "", state: "interrupted" };
    expect(latestRegenerationTarget(buildTranscriptTurns([...items.slice(0, -1), interrupted]), false)).toBe("a4");
  });
  it("can target the final Pi runtime request without prose, but not unrelated maintenance", () => {
    const thinking: TranscriptItem = { id: "t", kind: "thinking", text: "reasoning", model: "model", state: "interrupted" };
    expect(latestRegenerationTarget(buildTranscriptTurns([...items.slice(0, 3), thinking]), false)).toBe("t");
    expect(latestRegenerationTarget(buildTranscriptTurns([{ id: "system", kind: "system", text: "notice" }]), false)).toBeNull();
  });
});
