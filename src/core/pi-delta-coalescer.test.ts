import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPiDeltaCoalescer } from "./pi-delta-coalescer";

const delta = (kind: "text_delta" | "thinking_delta", value: string, contentIndex = 0) => ({
  type: "message_update",
  assistantMessageEvent: { type: kind, contentIndex, delta: value },
});

const boundary = (kind: string) => ({ type: "message_update", assistantMessageEvent: { type: kind, contentIndex: 0 } });

describe("Pi streaming delta coalescer", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("delivers consecutive text deltas as one update within 50ms without losing bytes", () => {
    const emitted: unknown[] = [];
    const queue = createPiDeltaCoalescer((record) => emitted.push(record));
    for (let i = 0; i < 100; i++) queue.push(delta("text_delta", String(i) + " "));
    vi.advanceTimersByTime(49);
    expect(emitted).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(emitted).toEqual([delta("text_delta", Array.from({ length: 100 }, (_, i) => `${i} `).join(""))]);
    queue.dispose();
  });

  it("flushes pending delta before any non-delta RPC event, preserving temporal order", () => {
    const emitted: unknown[] = [];
    const queue = createPiDeltaCoalescer((record) => emitted.push(record));
    const ended = boundary("text_end");
    const settled = { type: "agent_settled" };
    queue.push(delta("text_delta", "hello"));
    queue.push(delta("text_delta", " world"));
    queue.push(ended);
    queue.push(settled);
    expect(emitted).toEqual([delta("text_delta", "hello world"), ended, settled]);
    vi.runAllTimers();
    expect(emitted).toHaveLength(3);
    queue.dispose();
  });

  it("does not combine thinking with text, different content indexes, or turns", () => {
    const emitted: unknown[] = [];
    const queue = createPiDeltaCoalescer((record) => emitted.push(record));
    queue.push(delta("thinking_delta", "think"));
    queue.push(delta("thinking_delta", " more"));
    queue.push(delta("text_delta", "answer"));
    queue.push(delta("text_delta", "other index", 1));
    queue.push({ type: "message_end", message: { role: "assistant" } });
    expect(emitted).toEqual([
      delta("thinking_delta", "think more"),
      delta("text_delta", "answer"),
      delta("text_delta", "other index", 1),
      { type: "message_end", message: { role: "assistant" } },
    ]);
    queue.dispose();
  });

  it("does not merge deltas that belong to different messages or carry different metadata", () => {
    const emitted: unknown[] = [];
    const queue = createPiDeltaCoalescer((record) => emitted.push(record));
    queue.push({ ...delta("text_delta", "old"), message: { id: "one" } });
    queue.push({ ...delta("text_delta", "new"), message: { id: "two" } });
    queue.flush();
    expect(emitted).toHaveLength(2);
    queue.dispose();
  });

  it("coalesces streamed Edit/Write/Bash tool arguments without delaying lifecycle boundaries", () => {
    const emitted: unknown[] = [];
    const queue = createPiDeltaCoalescer((record) => emitted.push(record));
    const start = { type: "message_update", assistantMessageEvent: { type: "toolcall_start", contentIndex: 3, toolName: "write" } };
    const chunk = (value: string) => ({ type: "message_update", message: { id: "msg-1" }, assistantMessageEvent: { type: "toolcall_delta", contentIndex: 3, delta: value } });
    const end = { type: "message_update", assistantMessageEvent: { type: "toolcall_end", contentIndex: 3, toolCall: { id: "call-1" } } };
    const executing = { type: "tool_execution_start", toolCallId: "call-1", toolName: "write", args: { path: "test" } };

    queue.push(start);
    queue.push(chunk('{"path":'));
    queue.push(chunk('"test",'));
    queue.push(chunk('"content":"hello"}'));
    vi.advanceTimersByTime(49);
    expect(emitted).toEqual([start]);
    queue.push(end);
    queue.push(executing);
    expect(emitted).toEqual([start, chunk('{"path":"test","content":"hello"}'), end, executing]);
    vi.runAllTimers();
    expect(emitted).toHaveLength(4);
    queue.dispose();
  });

  it("keeps the latest partial tool snapshot when combining deltas", () => {
    const emitted: any[] = [];
    const queue = createPiDeltaCoalescer((record) => emitted.push(record));
    const chunk = (delta: string, name: string) => ({ type: "message_update", assistantMessageEvent: { type: "toolcall_delta", contentIndex: 0, delta, partial: { content: [{ type: "toolCall", name }] } } });
    queue.push(chunk("a", ""));
    queue.push(chunk("b", "write"));
    queue.flush();
    expect(emitted[0].assistantMessageEvent.delta).toBe("ab");
    expect(emitted[0].assistantMessageEvent.partial.content[0].name).toBe("write");
    queue.dispose();
  });

  it("keeps parallel tool-call argument streams independent", () => {
    const emitted: unknown[] = [];
    const queue = createPiDeltaCoalescer((record) => emitted.push(record));
    const chunk = (index: number, value: string) => ({ type: "message_update", message: { id: "msg-1" }, assistantMessageEvent: { type: "toolcall_delta", contentIndex: index, delta: value } });
    queue.push(chunk(0, "a"));
    queue.push(chunk(1, "b"));
    queue.push(chunk(0, "c"));
    queue.flush();
    expect(emitted).toEqual([chunk(0, "a"), chunk(1, "b"), chunk(0, "c")]);
    queue.dispose();
  });

  it("streams long Write arguments before toolcall_end instead of waiting for execution", () => {
    const emitted: any[] = [];
    const queue = createPiDeltaCoalescer((record) => emitted.push(record));
    queue.push({ type: "message_update", assistantMessageEvent: { type: "toolcall_start", contentIndex: 1, id: "write-1", toolName: "write" } });
    const delta = (value: string) => ({ type: "message_update", assistantMessageEvent: { type: "toolcall_delta", contentIndex: 1, delta: value } });
    for (let n = 0; n < 300; n += 1) queue.push(delta(`line ${n}\n`));
    expect(emitted).toHaveLength(1); // start is immediate
    vi.advanceTimersByTime(50);
    expect(emitted).toHaveLength(2); // partial args visible while still generating
    expect(emitted[1].assistantMessageEvent.delta).toContain("line 299");
    queue.push({ type: "message_update", assistantMessageEvent: { type: "toolcall_end", contentIndex: 1, toolCall: { id: "write-1" } } });
    expect(emitted).toHaveLength(3);
    queue.dispose();
  });

  it("samples high-frequency cumulative tool output without waiting for execution to end", () => {
    const emitted: unknown[] = [];
    const queue = createPiDeltaCoalescer((record) => emitted.push(record));
    const start = { type: "tool_execution_start", toolCallId: "a", toolName: "bash" };
    const update = (text: string) => ({ type: "tool_execution_update", toolCallId: "a", toolName: "bash", partialResult: { content: [{ type: "text", text }] } });
    queue.push(start);
    for (let i = 0; i < 1000; i++) queue.push(update(`output ${i}`));
    expect(emitted).toEqual([start]);
    vi.advanceTimersByTime(50);
    expect(emitted).toEqual([start, update("output 999")]);
    queue.push(update("rotated tail"));
    const end = { type: "tool_execution_end", toolCallId: "a" };
    queue.push(end);
    expect(emitted).toEqual([start, update("output 999"), update("rotated tail"), end]);
    vi.runAllTimers();
    expect(emitted).toHaveLength(4);
    queue.dispose();
  });

  it("samples interleaved tool snapshots separately and keeps their last update order", () => {
    const emitted: unknown[] = [];
    const queue = createPiDeltaCoalescer((record) => emitted.push(record));
    const update = (toolCallId: string, text: string) => ({ type: "tool_execution_update", toolCallId, partialResult: { content: [{ type: "text", text }] } });
    for (let i = 0; i < 500; i++) {
      queue.push(update("a", `a${i}`));
      queue.push(update("b", `b${i}`));
    }
    expect(emitted).toEqual([]);
    queue.push(update("a", "latest A"));
    queue.flush();
    expect(emitted).toEqual([update("b", "b499"), update("a", "latest A")]);
    queue.dispose();
  });

  it("retains the last non-empty output and details if a later partial snapshot omits them", () => {
    const emitted: unknown[] = [];
    const queue = createPiDeltaCoalescer((record) => emitted.push(record));
    const details = { type: "tool_execution_update", toolCallId: "a", partialResult: { content: [{ type: "text", text: "first" }], details: { progress: 2 } } };
    const output = { type: "tool_execution_update", toolCallId: "a", partialResult: { content: [{ type: "text", text: "new tail" }] } };
    const empty = { type: "tool_execution_update", toolCallId: "a", partialResult: { content: [] } };
    queue.push(details);
    queue.push(output);
    queue.push(empty);
    queue.flush();
    expect(emitted).toEqual([details, output, empty]);
    queue.dispose();
  });

  it("concatenates direct Bash deltas rather than replacing them like tool snapshots", () => {
    const emitted: unknown[] = [];
    const queue = createPiDeltaCoalescer((record) => emitted.push(record));
    const update = (id: string, delta: string) => ({ type: "bash_execution_update", id, delta });
    queue.push(update("a", "first\n"));
    queue.push(update("a", "second\n"));
    expect(emitted).toEqual([]);
    queue.push(update("b", "separate"));
    const response = { type: "response", command: "bash", id: "b" };
    queue.push(response);
    expect(emitted).toEqual([update("a", "first\nsecond\n"), update("b", "separate"), response]);
    queue.dispose();
  });

  it("flushes execution output before assistant deltas and settlement and clears pending execution on dispose", () => {
    const emitted: unknown[] = [];
    const queue = createPiDeltaCoalescer((record) => emitted.push(record));
    const update = { type: "tool_execution_update", toolCallId: "a", partialResult: "output" };
    queue.push(update);
    queue.push(delta("text_delta", "answer"));
    const settled = { type: "agent_settled" };
    queue.push(settled);
    expect(emitted).toEqual([update, delta("text_delta", "answer"), settled]);
    queue.push(update);
    queue.push(update);
    queue.dispose();
    vi.runAllTimers();
    expect(emitted).toHaveLength(3);
  });

  it("drops buffered updates and timer on teardown", () => {
    const emitted: unknown[] = [];
    const queue = createPiDeltaCoalescer((record) => emitted.push(record));
    queue.push(delta("thinking_delta", "partial"));
    queue.dispose();
    vi.runAllTimers();
    expect(emitted).toEqual([]);
  });

  it("dispatches other events immediately when no delta is pending", () => {
    const emitted: unknown[] = [];
    const queue = createPiDeltaCoalescer((record) => emitted.push(record));
    const status = { type: "queue_update", steering: ["x"], followUp: [] };
    queue.push(status);
    expect(emitted).toEqual([status]);
    queue.dispose();
  });
});
