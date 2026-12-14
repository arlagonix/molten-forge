import { describe, expect, it } from "vitest";
import { activeSessionBranch, assistantForkEntryId, extensionForkEntryId, historyRecordsFromSessionEntries, historyTranscriptItemId, piUserForkIdentity, userForkEntryId } from "./session-history";

describe("activeSessionBranch", () => {
  it("returns only the current root-to-leaf path and excludes abandoned branches", () => {
    const entries = [
      { type: "message", id: "a", parentId: null, message: { role: "user", content: "root" } },
      { type: "message", id: "b", parentId: "a", message: { role: "assistant", content: [] } },
      { type: "message", id: "old", parentId: "b", message: { role: "user", content: "abandoned" } },
      { type: "branch_summary", id: "c", parentId: "b", fromId: "old", summary: "other branch" },
      { type: "message", id: "d", parentId: "c", message: { role: "user", content: "active" } },
    ];

    expect(activeSessionBranch(entries, "d").map((entry) => entry.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("returns an empty branch for an empty session", () => {
    expect(activeSessionBranch([], null)).toEqual([]);
  });

  it("fails closed when the leaf chain is missing or cyclic", () => {
    expect(activeSessionBranch([{ type: "message", id: "a", parentId: "missing" }], "a")).toEqual([]);
    expect(activeSessionBranch([
      { type: "message", id: "a", parentId: "b" },
      { type: "message", id: "b", parentId: "a" },
    ], "a")).toEqual([]);
  });
});

describe("historyRecordsFromSessionEntries", () => {
  it("restores pre-compaction messages and top-level compaction entries on the active branch", () => {
    const records = historyRecordsFromSessionEntries([
      { type: "message", id: "a", parentId: null, message: { role: "user", content: "before" } },
      { type: "message", id: "b", parentId: "a", message: { role: "assistant", content: [{ type: "text", text: "answer" }] } },
      { type: "compaction", id: "c", parentId: "b", summary: "summary", firstKeptEntryId: "b", tokensBefore: 120000, estimatedTokensAfter: 42000 },
      { type: "message", id: "d", parentId: "c", message: { role: "user", content: "after" } },
    ], "d") as Array<Record<string, unknown>>;

    expect(records).toHaveLength(4);
    expect(records[0]).toMatchObject({ role: "user", content: "before" });
    expect(records[2]).toMatchObject({ role: "__moltenForgeCompactionEntry", summary: "summary", tokensBefore: 120000, estimatedTokensAfter: 42000 });
    expect(records[3]).toMatchObject({ role: "user", content: "after", __mfEntryId: "d" });
  });

  it("keeps the Pi entry timestamp and stable ID for message actions without mutating Pi records", () => {
    const message = { role: "user", content: "inspect", timestamp: "2026-11-04T10:00:00Z" };
    const records = historyRecordsFromSessionEntries([
      { type: "message", id: "stable-message", parentId: null, timestamp: "2026-11-04T09:59:59Z", message },
    ], "stable-message") as Array<Record<string, unknown>>;
    expect(records[0]).toMatchObject({ __mfEntryId: "stable-message", __mfEntryTimestamp: "2026-11-04T09:59:59Z" });
    expect(message).not.toHaveProperty("__mfEntryId");
  });

  it("restores extracted labels only on the matching active-branch tool call without mutating the saved arguments", () => {
    const original = { role: "assistant", timestamp: 123, content: [{ type: "toolCall", id: "call", name: "bash", arguments: { command: "pwd", title: "Native title" } }] };
    const metadata = { type: "custom", id: "metadata", parentId: "root", customType: "molten-forge.tool-descriptions.v1", data: { timestamp: 123, calls: [{ id: "call", name: "bash", description: "Inspect directory" }] } };
    const entries = [{ type: "message", id: "root", parentId: null, message: { role: "user", content: "inspect" } }, metadata,
      { type: "message", id: "assistant", parentId: "metadata", message: original },
      { type: "message", id: "abandoned", parentId: "root", message: original }];
    const records = historyRecordsFromSessionEntries(entries, "assistant") as any[];
    expect(records).toHaveLength(2);
    expect(records[1].content[0].arguments).toEqual({ command: "pwd", title: "Native title", required_description: "Inspect directory" });
    expect(original.content[0].arguments).not.toHaveProperty("required_description");
    expect((historyRecordsFromSessionEntries(entries, "abandoned") as any[])[1].content[0].arguments).not.toHaveProperty("required_description");
  });

  it("does not leak entries from an abandoned branch", () => {
    const records = historyRecordsFromSessionEntries([
      { type: "message", id: "a", parentId: null, message: { role: "user", content: "root" } },
      { type: "message", id: "old", parentId: "a", message: { role: "user", content: "abandoned" } },
      { type: "message", id: "active", parentId: "a", message: { role: "user", content: "active" } },
    ], "active") as Array<Record<string, unknown>>;

    expect(records.map((record) => record.content)).toEqual(["root", "active"]);
  });
});


describe("assistantForkEntryId", () => {
  const records = [
    { role: "assistant", __mfEntryId: "a1", timestamp: "2026-11-22T09:00:00Z", model: "model-a", provider: "test", content: [{ type: "text", text: "First" }] },
    { role: "assistant", __mfEntryId: "a2", timestamp: "2026-11-22T09:01:00Z", model: "model-a", provider: "test", content: [{ type: "text", text: "Same" }] },
    { role: "assistant", __mfEntryId: "a3", timestamp: "2026-11-22T09:02:00Z", model: "model-a", provider: "test", content: [{ type: "thinking", thinking: "thought" }, { type: "text", text: "Part 1" }, { type: "text", text: "Part 2" }] },
  ];

  it("locates a streamed assistant reply in authoritative Pi history", () => {
    expect(assistantForkEntryId(records, { text: "Part 1Part 2", timestamp: "2026-11-22T09:02:00Z", model: "model-a", provider: "test" })).toBe("a3");
  });

  it("does not fork from a different message with similar content or the wrong timestamp", () => {
    expect(assistantForkEntryId(records, { text: "Missing", timestamp: "2026-11-22T09:03:00Z", model: "model-a" })).toBeNull();
    expect(assistantForkEntryId(records, { text: "Part 1Part 2", timestamp: "2026-11-22T09:02:00Z", model: "model-b" })).toBeNull();
    expect(assistantForkEntryId(records, { text: "Same", model: "model-a" })).toBe("a2");
  });

  it("uses Pi timestamps to distinguish repeated identical replies", () => {
    const repeated = [...records, {
      role: "assistant", __mfEntryId: "another", timestamp: "2026-11-22T09:03:00Z",
      model: "model-a", provider: "test", content: [{ type: "text", text: "Same" }],
    }];
    expect(assistantForkEntryId(repeated, { text: "Same", timestamp: "2026-11-22T09:01:00Z", model: "model-a" })).toBe("a2");
    expect(assistantForkEntryId(repeated, { text: "Same", model: "model-a" })).toBeNull();
  });

  it("fails closed when two entries would match", () => {
    expect(assistantForkEntryId([...records, { ...records[0], __mfEntryId: "duplicate" }], {
      text: "First", timestamp: "2026-11-22T09:00:00Z", model: "model-a",
    })).toBeNull();
    expect(assistantForkEntryId([{ role: "assistant", timestamp: "x", content: [{ type: "text", text: "hello" }] }], {
      text: "hello", timestamp: "x",
    })).toBeNull();
  });
});


describe("userForkEntryId", () => {
  const first = { role: "user", timestamp: 1000, content: "repeat", __mfEntryId: "first" };
  const second = { role: "user", timestamp: 2000, content: [{ type: "text", text: "repeat" }], __mfEntryId: "second" };
  const records = [first, second];
  it("resolves identical user prompts by the native event timestamp, not the local clock", () => {
    expect(userForkEntryId(records, piUserForkIdentity(first)!)).toBe("first");
    expect(userForkEntryId(records, piUserForkIdentity(second)!)).toBe("second");
    expect(userForkEntryId(records, { timestamp: 2001, text: "repeat" })).toBeNull();
  });
  it("uses the actual expanded prompt and preserves attachment text without copying image bytes", () => {
    const expanded = { role: "user", timestamp: 3000, content: [{ type: "text", text: "Expanded template" }, { type: "image", data: "YWJj" }, { type: "text", text: "Attachment metadata" }], __mfEntryId: "expanded" };
    const identity = piUserForkIdentity(expanded)!;
    expect(identity).toEqual({ timestamp: 3000, text: "Expanded template\nAttachment metadata" });
    expect(userForkEntryId([expanded], identity)).toBe("expanded");
    expect(userForkEntryId([expanded], { timestamp: 3000, text: "/template" })).toBeNull();
  });
  it("refuses ambiguous, missing-ID, unpersisted or non-user matches", () => {
    const identity = piUserForkIdentity(first)!;
    expect(userForkEntryId([first, { ...first, __mfEntryId: "duplicate" }], identity)).toBeNull();
    expect(userForkEntryId([{ ...first, __mfEntryId: undefined }], identity)).toBeNull();
    expect(userForkEntryId([{ ...first, role: "assistant" }], identity)).toBeNull();
    expect(userForkEntryId([], identity)).toBeNull();
    expect(piUserForkIdentity({ ...first, timestamp: undefined })).toBeUndefined();
    expect(piUserForkIdentity({ ...first, timestamp: NaN })).toBeUndefined();
  });
  it("does not resolve a message from an abandoned branch", () => {
    const branch = historyRecordsFromSessionEntries([
      { type: "message", id: "first", parentId: null, message: first },
      { type: "message", id: "second", parentId: "first", message: second },
      { type: "message", id: "active", parentId: "first", message: { role: "user", timestamp: 4000, content: "active" } },
    ], "active");
    expect(userForkEntryId(branch, piUserForkIdentity(second)!)).toBeNull();
    expect(userForkEntryId(branch, piUserForkIdentity(first)!)).toBe("first");
  });
});


describe("extension message Fork identity", () => {
  const time = Date.parse("2026-12-02T10:00:00Z");
  const target = { title: "terminal", text: "Done\nexit 0", timestamp: time };
  const record = { role: "custom", customType: "terminal", display: true, content: [{ type: "text", text: "Done" }, { type: "text", text: "exit 0" }], timestamp: new Date(time + 1).toISOString(), __mfEntryId: "custom1" };
  it("preserves a custom message's native entry ID and excludes abandoned branches", () => {
    const entries = [
      { type: "custom_message", id: "custom1", parentId: null, customType: "terminal", content: "Done", display: true, timestamp: record.timestamp },
      { type: "custom_message", id: "other", parentId: null, customType: "terminal", content: "Done", display: true },
    ];
    expect(historyRecordsFromSessionEntries(entries, "custom1")).toEqual([{ role: "custom", __mfEntryId: "custom1", customType: "terminal", content: "Done", display: true, details: undefined, timestamp: record.timestamp }]);
  });
  it("resolves a unique visible custom event even when its saved entry timestamp differs slightly", () => {
    expect(extensionForkEntryId([record], target)).toBe("custom1");
  });
  it("resolves repeated messages only by an unambiguous exact timestamp", () => {
    const other = { ...record, timestamp: new Date(time).toISOString(), __mfEntryId: "exact" };
    expect(extensionForkEntryId([record, other], target)).toBe("exact");
    expect(extensionForkEntryId([record, { ...record, __mfEntryId: "ambiguous" }], target)).toBeNull();
    expect(extensionForkEntryId([other, { ...other, __mfEntryId: "ambiguous" }], target)).toBeNull();
  });
  it("rejects hidden, missing, earlier, differently typed and unidentifiable entries", () => {
    for (const candidate of [
      { ...record, display: false }, { ...record, __mfEntryId: undefined },
      { ...record, timestamp: new Date(time - 1).toISOString() }, { ...record, customType: "other" },
      { ...record, content: "Different" }, { ...record, role: "assistant" }, { ...record, timestamp: "invalid" },
    ]) expect(extensionForkEntryId([candidate], target)).toBeNull();
    expect(extensionForkEntryId([record], { ...target, timestamp: undefined })).toBeNull();
    expect(extensionForkEntryId([record], { ...target, timestamp: "invalid" })).toBeNull();
  });
});

it("does not confuse image-only extension events with different images", () => {
  const timestamp = 1796210940000;
  const a = { type: "image" as const, mimeType: "image/png", data: "YWJj" };
  const b = { ...a, data: "ZGVm" };
  const msg = { role: "custom", customType: "test", display: true, timestamp };
  expect(extensionForkEntryId([{ ...msg, content: [a], __mfEntryId: "a" }, { ...msg, content: [b], __mfEntryId: "b" }], { title: "test", text: "", timestamp, extensionContent: [b] })).toBe("b");
});


describe("saved history viewport identities", () => {
  it("uses the same message ID across independent history projections", () => {
    const entries = [{ type: "message", id: "entry-a", parentId: null, message: { role: "assistant", content: [] } }];
    const project = () => historyRecordsFromSessionEntries(entries, "entry-a") as Record<string, unknown>[];
    expect(historyTranscriptItemId("history-assistant", project()[0].__mfEntryId)).toBe(historyTranscriptItemId("history-assistant", project()[0].__mfEntryId));
    expect(historyTranscriptItemId("history-assistant", "entry-a")).not.toBe(historyTranscriptItemId("history-thinking", "entry-a"));
    expect(historyTranscriptItemId("history-assistant", "entry-b")).not.toBe(historyTranscriptItemId("history-assistant", "entry-a"));
    expect(historyTranscriptItemId("history-assistant", undefined)).toBeNull();
    expect(historyTranscriptItemId("history-assistant", "")).toBeNull();
  });
});
