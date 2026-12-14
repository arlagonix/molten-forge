import { describe, expect, it } from "vitest";
import { reconcileStreamingToolId, streamingToolIdentity, upsertStreamingToolInput, streamingToolInputText } from "./streaming-tool-identity";
import type { TranscriptItem } from "./chat-logic";
describe("streamed tool identities", () => {
  it("uses Pi's partial toolCall when the start event omits id and name", () => {
    expect(streamingToolIdentity({ assistantMessageEvent: { type: "toolcall_start", contentIndex: 1, partial: { content: [{ type: "thinking" }, { type: "toolCall", id: "call-1", name: "write" }] } } })).toEqual({ id: "call-1", name: "write", provisional: false });
  });
  it("reconciles a provisional row without duplicating or dropping partial content", () => {
    const item: TranscriptItem = { id: "tool-stream-1", kind: "tool", text: "", toolInput: "partial", state: "running", toolCallId: "stream-1" };
    expect(reconcileStreamingToolId([item], "stream-1", "real")).toEqual([{ ...item, id: "tool-real", toolCallId: "real" }]);
    const real = { ...item, id: "tool-real", toolCallId: "real" };
    expect(reconcileStreamingToolId([item, real], "stream-1", "real")).toEqual([real]);
  });
});


describe("streamed tool input", () => {
  const event = (type: string, fields: Record<string, unknown> = {}) => ({
    assistantMessageEvent: { type, contentIndex: 1, ...fields },
  });
  it("shows delta-only Edit input before execution and appends chunks exactly once", () => {
    let items = upsertStreamingToolInput([], event("toolcall_start", { id: "edit-1", toolName: "edit" }), undefined, "edit-1", "batch");
    items = upsertStreamingToolInput(items, event("toolcall_delta", { delta: '{"path":"a.ts",' }), "edit-1", "edit-1", "batch");
    expect(streamingToolInputText(items[0])).toBe('{"path":"a.ts",');
    items = upsertStreamingToolInput(items, event("toolcall_delta", { delta: '"edits":[]}' }), "edit-1", "edit-1", "batch");
    expect(streamingToolInputText(items[0])).toBe('{"path":"a.ts","edits":[]}');
    expect(items[0].toolExecutionStarted).toBe(false);
    expect(items[0].title).toBe("edit");
  });
  it("creates the tool row even when the first observed event is a delta", () => {
    const items = upsertStreamingToolInput([], event("toolcall_delta", { delta: '{"path":"a.ts"' }), undefined, "provisional", "batch");
    expect(items).toHaveLength(1);
    expect(items[0].toolInput).toBe('{"path":"a.ts"');
    expect(items[0].toolBatchId).toBe("batch");
  });
  it("uses older Pi snapshots as a display fallback without appending their serialized JSON to raw deltas", () => {
    const partial = { content: [{ type: "thinking" }, { type: "toolCall", id: "edit-1", name: "edit", arguments: { path: "a.ts", edits: [{ newText: "hello" }] } }] };
    let items = upsertStreamingToolInput([], event("toolcall_start", { partial }), undefined, "edit-1", "batch");
    expect(streamingToolInputText(items[0])).toContain('"path": "a.ts"');
    expect(items[0].toolInput).toBe("");
    items = upsertStreamingToolInput(items, event("toolcall_delta", { partial, delta: "{" }), "edit-1", "edit-1", "batch");
    expect(streamingToolInputText(items[0])).toContain('"newText": "hello"');
    items = upsertStreamingToolInput(items, event("toolcall_delta", { delta: '"path":"a.ts"' }), "edit-1", "edit-1", "batch");
    expect(items[0].toolInput).toBe('{"path":"a.ts"');
    expect(streamingToolInputText(items[0])).toBe(items[0].toolInput);
  });
  it("preserves earlier chunks when the real identity arrives late or a start is repeated", () => {
    const delta = event("toolcall_delta", { delta: '{"path":' });
    let items = upsertStreamingToolInput([], delta, undefined, "provisional", "batch");
    items = upsertStreamingToolInput(items, event("toolcall_start", { id: "real", toolName: "edit" }), "provisional", "real", "batch");
    items = upsertStreamingToolInput(items, event("toolcall_delta", { delta: '"a.ts"}' }), "real", "real", "batch");
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: "tool-real", title: "edit", toolInput: '{"path":"a.ts"}' });
  });
  it("does not invent an input when Pi has emitted only an empty start", () => {
    const items = upsertStreamingToolInput([], event("toolcall_start", { id: "a", toolName: "edit" }), undefined, "a", "batch");
    expect(streamingToolInputText(items[0])).toBe("");
  });
  it("keeps separate tool calls independent and leaves unrelated rows untouched", () => {
    const unrelated: TranscriptItem = { id: "thinking", kind: "thinking", text: "ready" };
    let items = upsertStreamingToolInput([unrelated], event("toolcall_start", { id: "a", toolName: "edit" }), undefined, "a", "batch");
    items = upsertStreamingToolInput(items, event("toolcall_start", { id: "b", toolName: "edit", contentIndex: 2 }), undefined, "b", "batch");
    items = upsertStreamingToolInput(items, event("toolcall_delta", { delta: "one" }), "a", "a", "batch");
    items = upsertStreamingToolInput(items, event("toolcall_delta", { delta: "two", contentIndex: 2 }), "b", "b", "batch");
    expect(items[0]).toBe(unrelated);
    expect(items.slice(1).map(item => item.toolInput)).toEqual(["one", "two"]);
  });
});
