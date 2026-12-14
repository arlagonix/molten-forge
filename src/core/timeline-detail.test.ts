import { describe, expect, it } from "vitest";
import type { TranscriptItem } from "./chat-logic";
import { buildTranscriptTurns, finalRequestMetadata, groupTranscriptItems } from "./chat-logic";
import { activeSemiCompactActivity, groupCompactActivityGroups, readTimelineMode, summarizeCompactActivity, splitCompletedWork, completedWorkDisclosure, completedWorkFooter, firstUnsettledTurnIndex, isUnsettledWorkTurn, shouldAnimateCompletedWork, keepInterruptedWorkOpen } from "./timeline-detail";

const tool = (id: string, title: string, state: TranscriptItem["state"] = "done", toolBatchId?: string): TranscriptItem =>
  ({ id, kind: "tool", title, state, text: "", toolBatchId });
const thought = (id: string, state: TranscriptItem["state"] = "done"): TranscriptItem =>
  ({ id, kind: "thinking", state, text: `Thinking ${id}` });
const prose = (id: string, kind: TranscriptItem["kind"] = "assistant"): TranscriptItem =>
  ({ id, kind, text: id });

it("defaults to Compact, respects Full and survives unavailable storage", () => {
  expect(readTimelineMode({ getItem: () => null }, "pref")).toBe("compact");
  expect(readTimelineMode({ getItem: () => "full" }, "pref")).toBe("full");
  expect(readTimelineMode({ getItem: () => "semi-compact" }, "pref")).toBe("semi-compact");
  expect(readTimelineMode({ getItem: () => "unexpected" }, "pref")).toBe("compact");
  expect(readTimelineMode({ getItem: () => { throw Error("denied"); } }, "pref")).toBe("compact");
});

describe("Compact summary", () => {
  it("counts each tool explicitly in first-use order, not a confusing total", () => {
    expect(summarizeCompactActivity([thought("t"), tool("a", "read"), tool("b", "write"), tool("c", "read"), tool("d", "write"), tool("e", "read")]))
      .toEqual({ label: "Used 3 Read, 2 Write, 1 Thinking", running: false, errors: 0, interrupted: 0 });
  });
  it("counts Thinking in both thinking-only and mixed-tool summaries", () => {
    expect(summarizeCompactActivity([thought("a")]).label).toBe("Used 1 Thinking");
    expect(summarizeCompactActivity([thought("a"), thought("b")]).label).toBe("Used 2 Thinking");
    expect(summarizeCompactActivity([thought("a", "running")]).label).toBe("Using 1 Thinking");
    expect(summarizeCompactActivity([thought("a"), tool("b", "Read"), thought("c"), thought("d"), tool("e", "Bash")]).label)
      .toBe("Used 1 Read, 1 Bash, 3 Thinking");
    expect(summarizeCompactActivity([tool("a", "Bash")]).label).toBe("Used 1 Bash");
  });
  it("keeps running, error, and interrupted states from every activity", () => {
    expect(summarizeCompactActivity([thought("a"), tool("b", "Shell", "running"), tool("c", "Edit", "error"), tool("d", "Read", "interrupted")]))
      .toEqual({ label: "Using 1 Shell, 1 Edit, 1 Read, 1 Thinking", running: true, errors: 1, interrupted: 1 });
  });
  it("ignores maintenance, never infers parallelism from adjacency", () => {
    expect(summarizeCompactActivity([
      thought("a"), { ...tool("comp", "Compact"), runtimeRole: "session-maintenance" },
      tool("b", "Read", "done", "batch1"), tool("c", "Read", "done", "batch2"),
    ]).label).toBe("Used 2 Read, 1 Thinking");
  });
});

describe("Compact presentation grouping", () => {
  const shape = (items: TranscriptItem[]) => groupCompactActivityGroups(groupTranscriptItems(items)).map((entry) =>
    entry.kind === "single" ? entry.item.id : entry.blocks.map((block) => block.map((item) => item.id)),
  );

  it("keeps one disclosure across canonical thinking phases but separate bordered blocks inside", () => {
    expect(shape([thought("a"), tool("b", "Read"), thought("c"), tool("d", "Write"), tool("e", "Write"), thought("f")]))
      .toEqual([[ ["a", "b"], ["c", "d", "e"], ["f"] ]]);
  });
  it("retains thinking with the first parallel batch and separates the second inside the same disclosure", () => {
    expect(shape([thought("t"), tool("a", "Read", "done", "p1"), tool("b", "Write", "done", "p1"),
      tool("c", "Read", "done", "p2"), tool("d", "Read", "done", "p2")]))
      .toEqual([[ ["t", "a", "b"], ["c", "d"] ]]);
  });
  it("makes three internal blocks when a sequential call separates explicit parallel batches", () => {
    expect(shape([thought("t"), tool("a", "Read", "done", "p1"), tool("b", "Read", "done", "p1"),
      tool("single", "Bash"), tool("c", "Edit", "done", "p2"), tool("d", "Edit", "done", "p2")]))
      .toEqual([[ ["t", "a", "b"], ["single"], ["c", "d"] ]]);
  });
  it("groups consecutive ordinary sequential tools in one internal block", () => {
    expect(shape([thought("t"), tool("a", "Bash"), tool("b", "Read"), tool("c", "Write")]))
      .toEqual([[ ["t", "a", "b", "c"] ]]);
  });
  it("keeps maintenance, prose, retry, user and system as boundaries", () => {
    const maintenance = { ...tool("comp", "Compact"), runtimeRole: "session-maintenance" as const };
    expect(shape([thought("a"), tool("b", "Read"), prose("reply"), thought("c"), maintenance,
      thought("d"), prose("retry", "retry"), tool("e", "Bash"), prose("user", "user"), thought("f")]))
      .toEqual([[["a", "b"]], "reply", [["c"]], "comp", [["d"]], "retry", [["e"]], "user", [["f"]]]);
  });
  it("includes failures in the aggregated top-level summary across multiple phases", () => {
    const activity = groupCompactActivityGroups(groupTranscriptItems([
      tool("a", "Bash", "error"), thought("b"), tool("c", "Read"), tool("d", "Bash", "error"),
    ]));
    expect(activity).toHaveLength(1);
    if (activity[0].kind !== "activity") throw Error("expected disclosure");
    expect(activity[0].blocks.map((block) => block.map((item) => item.id))).toEqual([["a"], ["b", "c", "d"]]);
    expect(summarizeCompactActivity(activity[0].items)).toEqual({
      label: "Used 2 Bash, 1 Read, 1 Thinking", running: false, errors: 2, interrupted: 0,
    });
  });
  it("preserves tool batch IDs and item identity through the display projection", () => {
    const items = [thought("a"), tool("b", "Bash", "done", "batch-1"), tool("c", "Bash", "done", "batch-1"), thought("d")];
    const compact = groupCompactActivityGroups(groupTranscriptItems(items));
    expect(compact).toHaveLength(1);
    if (compact[0].kind !== "activity") throw Error("expected disclosure");
    expect(compact[0].blocks[0][1]).toBe(items[1]);
    expect(compact[0].blocks[0][1].toolBatchId).toBe("batch-1");
    expect(compact[0].blocks[1][0]).toBe(items[3]);
  });
  it("keeps single thinking-only activity and a one-tool batch as distinct runtime blocks", () => {
    expect(shape([thought("a"), thought("b"), tool("c", "Read", "done", "p1"), thought("d"), tool("e", "Read")]))
      .toEqual([[["a", "b", "c"], ["d", "e"]]]);
  });
});


describe("Semi Compact live activity frontier", () => {
  const activity = (items: TranscriptItem[], streaming = true) =>
    activeSemiCompactActivity(buildTranscriptTurns(items), streaming);

  it("reveals the current running thinking/tool episode", () => {
    const items = [prose("user", "user"), thought("reason", "running"), tool("bash", "Bash", "running")];
    expect(activity(items)).toEqual({ turnKey: buildTranscriptTurns(items)[0].key, groupKey: "compact-reason" });
  });

  it("keeps completed tool calls expanded between calls while Pi is still streaming", () => {
    const items = [prose("user", "user"), thought("reason"), tool("bash", "Bash", "done")];
    expect(activity(items)?.groupKey).toBe("compact-reason");
    expect(activity([...items, tool("read", "Read", "running")])?.groupKey).toBe("compact-reason");
  });

  it("collapses immediately when the assistant starts its answer or Pi settles", () => {
    const items = [prose("user", "user"), thought("reason"), tool("bash", "Bash", "done")];
    expect(activity(items, false)).toBeNull();
    expect(activity([...items, prose("answer")])).toBeNull();
  });

  it("reactivates only a new trailing episode after assistant prose", () => {
    const items = [prose("user", "user"), thought("first"), tool("one", "Bash"), prose("interim"),
      thought("second", "running"), tool("two", "Read", "running")];
    expect(activity(items)?.groupKey).toBe("compact-second");
    expect(activity([...items, prose("answer")])).toBeNull();
  });

  it("never reopens old turns when the next prompt is submitted", () => {
    const items = [prose("user1", "user"), tool("old", "Bash"), prose("answer"), prose("user2", "user")];
    expect(activity(items)).toBeNull();
    expect(activity([...items, thought("new", "running")])?.groupKey).toBe("compact-new");
  });

  it("keeps the live episode open across retry but not maintenance or system boundaries", () => {
    const prefix = [prose("user", "user"), thought("reason"), tool("tool", "Bash")];
    const retry = { ...prose("retry", "retry"), state: "running" as const };
    expect(activity([...prefix, retry])?.groupKey).toBe("compact-reason");
    expect(activity([...prefix, { ...retry, state: "error" }])?.groupKey).toBe("compact-reason");
    expect(activity([...prefix, retry], false)).toBeNull();
    expect(activity([...prefix, retry, thought("next", "running")])?.groupKey).toBe("compact-next");
    expect(activity([...prefix, { ...tool("compact", "Compact"), runtimeRole: "session-maintenance" }])).toBeNull();
    expect(activity([...prefix, prose("notice", "system")])).toBeNull();
  });

  it("handles empty and prose-only histories", () => {
    expect(activeSemiCompactActivity([], true)).toBeNull();
    expect(activity([prose("user", "user"), prose("hello")])).toBeNull();
  });
});

describe("completed work disclosure", () => {
  it("hides only earlier agent activity and preserves the final answer", () => {
    const items = [thought("t"), tool("bash", "Bash"), prose("update"), tool("read", "Read"), prose("final")];
    expect(splitCompletedWork(items)).toEqual({ earlier: items.slice(0, -1), visible: [items[4]] });
  });

  it("folds completed thinking-only and tool-only turns with no final prose", () => {
    expect(splitCompletedWork([prose("hello")])).toBeNull();
    expect(splitCompletedWork([thought("t")])).toEqual({ earlier: [thought("t")], visible: [] });
    const tools = [thought("t"), tool("bash", "Bash")];
    expect(splitCompletedWork(tools)).toEqual({ earlier: tools, visible: [] });
    const interim = [thought("t"), prose("answer"), tool("bash", "Bash")];
    expect(splitCompletedWork(interim)).toEqual({ earlier: interim, visible: [] });
  });

  it("keeps terminal failure details and the final answer outside the disclosure", () => {
    const failed = [thought("t"), tool("bash", "Bash", "error"), prose("error", "error")];
    expect(splitCompletedWork(failed)).toEqual({ earlier: failed.slice(0, -1), visible: failed.slice(-1) });
    const interrupted = [thought("t"), prose("answer"), tool("bash", "Bash", "interrupted"), prose("aborted", "error")];
    expect(splitCompletedWork(interrupted)).toEqual({ earlier: interrupted.slice(0, -1), visible: interrupted.slice(-1) });
    const afterAnswer = [thought("t"), tool("bash", "Bash", "error"), prose("answer"), prose("error", "error")];
    expect(splitCompletedWork(afterAnswer)).toEqual({ earlier: afterAnswer.slice(0, 2), visible: afterAnswer.slice(2) });
    expect(splitCompletedWork([thought("t"), prose("answer"), prose("error", "error")]))
      .toEqual({ earlier: [thought("t")], visible: [prose("answer"), prose("error", "error")] });
  });

  it("keeps interrupted work containing earlier assistant prose open by default", () => {
    const earlier = [thought("t"), prose("update"), tool("bash", "Bash")];
    const abort = { ...prose(""), state: "interrupted" as const, modelStopReason: "aborted" };
    expect(keepInterruptedWorkOpen(earlier, [...earlier, abort])).toBe(true);
    expect(keepInterruptedWorkOpen(earlier, [...earlier, { ...tool("read", "Read", "interrupted") }])).toBe(true);
    expect(keepInterruptedWorkOpen(earlier, [...earlier, prose("final")])).toBe(false);
    expect(keepInterruptedWorkOpen([thought("t")], [thought("t"), abort])).toBe(false);
    expect(keepInterruptedWorkOpen([prose("  ")], [prose("  "), abort])).toBe(false);
  });

  it("folds in-run extension events like tools without hiding the final answer", () => {
    const event = { ...prose("terminal finished", "system"), extensionMessage: true as const };
    const items = [thought("first"), tool("start", "Bash"), prose("launched"), event, thought("second"), prose("done")];
    expect(splitCompletedWork(items)).toEqual({ earlier: items.slice(0, -1), visible: items.slice(-1) });
    const triggered = [event, thought("second"), prose("done")];
    expect(splitCompletedWork(triggered)).toEqual({ earlier: triggered.slice(0, -1), visible: triggered.slice(-1) });
    expect(splitCompletedWork([event])).toBeNull();
    const trailing = [tool("start", "Bash"), prose("final"), event];
    expect(splitCompletedWork(trailing)).toEqual({ earlier: trailing.slice(0, 1), visible: trailing.slice(1) });
  });

  it("never folds maintenance-only, retries-only or plain assistant text", () => {
    expect(splitCompletedWork([{ ...tool("compact", "Compact"), runtimeRole: "session-maintenance" }])).toBeNull();
    expect(splitCompletedWork([prose("retry", "retry")])).toBeNull();
    expect(splitCompletedWork([prose("answer")])).toBeNull();
  });

  it("shows Worked for only after Pi settlement, in Compact and Semi Compact", () => {
    const items = [thought("thinking"), tool("read", "Read"), prose("last")];
    expect(completedWorkDisclosure(items, "compact", true)).toBeNull();
    expect(completedWorkDisclosure(items, "semi-compact", true)).toBeNull();
    expect(completedWorkDisclosure(items, "full", false)).toBeNull();
    expect(completedWorkDisclosure(items, "full", true)).toBeNull();
    expect(completedWorkDisclosure(items, "compact", false)?.visible[0].id).toBe("last");
    expect(completedWorkDisclosure(items, "semi-compact", false)?.earlier).toEqual(items.slice(0, -1));
  });

  it("holds every Steer-generated turn unfolded until the entire run settles", () => {
    const turns = buildTranscriptTurns([
      prose("historical", "user"), thought("old"), prose("old-final"),
      prose("new-prompt", "user"), thought("new"), prose("interim"),
      prose("steer", "user"), tool("bash", "Bash"), prose("current-final"),
    ]);
    const first = firstUnsettledTurnIndex(turns, "new-prompt");
    expect(first).toBe(1);
    expect(isUnsettledWorkTurn(0, first, turns.length - 1, true)).toBe(false);
    expect(isUnsettledWorkTurn(1, first, turns.length - 1, true)).toBe(true);
    expect(isUnsettledWorkTurn(2, first, turns.length - 1, true)).toBe(true);
    expect(isUnsettledWorkTurn(2, first, turns.length - 1, false)).toBe(false);
    // If agent_start was not observed, keep the current newest turn unfolded.
    expect(isUnsettledWorkTurn(2, -1, turns.length - 1, true)).toBe(true);
    expect(isUnsettledWorkTurn(0, -1, turns.length - 1, true)).toBe(false);
  });

  it("never folds session maintenance into a fake assistant work disclosure", () => {
    expect(splitCompletedWork([{ ...tool("compact", "Compact"), runtimeRole: "session-maintenance" }, prose("answer")])).toBeNull();
  });

  it("animates only the automatic transition of a mounted live run to completed work", () => {
    expect(shouldAnimateCompletedWork(true, false, true)).toBe(true);
    // Running runs, historical hydration, re-renders and non-activity turns
    // never receive the automatic animation.
    expect(shouldAnimateCompletedWork(true, true, true)).toBe(false);
    expect(shouldAnimateCompletedWork(false, false, true)).toBe(false);
    expect(shouldAnimateCompletedWork(true, false, false)).toBe(false);
    expect(shouldAnimateCompletedWork(false, true, true)).toBe(false);
  });
});


describe("completed work metadata at extension boundaries", () => {
  const notice = { ...prose("extension", "system"), extensionMessage: true as const };
  const request = { ...prose("intermediate"), model: "test-model", timestamp: 1000, modelDurationMs: 1000, modelOutputTokens: 20, modelStopReason: "toolUse" };
  const lastTool = { ...tool("wait", "terminal_wait"), timestamp: 3000, modelDurationMs: 1000, completedAt: 6000 };
  const final = { ...prose("final"), timestamp: 7000, model: "test-model", modelDurationMs: 2000, durationMs: 8000, modelStopReason: "stop" };
  const turn = (agentItems: TranscriptItem[]) => ({ key: "turn", userItems: [], agentItems });
  const footer = (items: TranscriptItem[], mode: "compact" | "semi-compact" | "full" = "compact", unsettled = false) => {
    const t = turn(items);
    return completedWorkFooter(t, completedWorkDisclosure(items, mode, unsettled), unsettled ? undefined : finalRequestMetadata(t));
  };
  it("restores hidden assistant metadata before an extension when a run ends with tools", () => {
    const settledTool = { ...lastTool, durationMs: 5000 };
    expect(footer([request, settledTool, notice])).toEqual({ item: request, durationMs: 5000 });
    expect(footer([request, settledTool, notice], "semi-compact")?.item).toBe(request);
  });
  it("does not create a second footer for an in-run extension event", () => {
    expect(footer([request, lastTool, notice, thought("next"), final])).toBeUndefined();
  });
  it("uses the final tool's native metadata for a folded tool-only run", () => {
    const nativeTool = { ...lastTool, model: "test-model", modelOutputTokens: 42, modelStopReason: "toolUse", durationMs: 3000 };
    expect(footer([nativeTool])).toEqual({ item: nativeTool, durationMs: 3000 });
  });
  it("does not duplicate a normal final assistant footer or invent extension metadata", () => {
    expect(footer([request, lastTool, final])).toBeUndefined();
    expect(footer([notice])).toBeUndefined();
    expect(footer([tool("unknown", "Bash"), notice, final])).toBeUndefined();
    expect(footer([request, lastTool, notice, final], "full")).toBeUndefined();
    expect(footer([request, lastTool, notice, final], "compact", true)).toBeUndefined();
  });
});


it("groups extension events with tool activity without inventing tool state or parallel batches", () => {
  const event: TranscriptItem = { id: "extension", kind: "system", title: "background-terminal-result", text: "Finished", extensionMessage: true };
  const items = [thought("t"), tool("a", "Bash"), event, tool("b", "Read")];
  const groups = groupCompactActivityGroups(groupTranscriptItems(items));
  expect(groups).toEqual([{ kind: "activity", key: "compact-t", items, blocks: [items] }]);
  expect(summarizeCompactActivity(items)).toEqual({ label: "Used 1 Bash, 1 Extension, 1 Read, 1 Thinking", running: false, errors: 0, interrupted: 0 });
  expect(event.kind).toBe("system");
  expect(event.toolBatchId).toBeUndefined();
  expect(event.state).toBeUndefined();
});

it("renders extension-only activity directly, even when a triggered run ends in an empty interruption", () => {
  const event: TranscriptItem = { id: "notice", kind: "system", extensionMessage: true, text: "Terminal finished", runId: "r2" };
  const aborted: TranscriptItem = { id: "abort", kind: "assistant", text: "", state: "interrupted", modelStopReason: "aborted", model: "test-model", runId: "r2" };
  const turn = buildTranscriptTurns([event, aborted])[0];
  expect(completedWorkDisclosure(turn.agentItems, "compact", false)).toBeNull();
  expect(groupCompactActivityGroups(groupTranscriptItems(turn.agentItems))).toEqual([
    { kind: "single", item: event },
  ]);
  // Actual interrupted model request metadata still belongs to its own run.
  expect(finalRequestMetadata(turn)).toBe(aborted);
  const event2 = { ...event, id: "notice2" };
  expect(groupCompactActivityGroups(groupTranscriptItems([event, event2]))).toEqual([
    { kind: "single", item: event }, { kind: "single", item: event2 },
  ]);
});


it("never summarizes a direct Shell command as agent work", () => {
  const command = { ...tool("cmd", "Shell", "running"), runtimeRole: "user-shell" as const, runId: null };
  const groups = groupCompactActivityGroups(groupTranscriptItems([command]));
  expect(groups).toEqual([{kind:"single",item:command}]);
  expect(splitCompletedWork([command])).toBeNull();
  expect(activeSemiCompactActivity(buildTranscriptTurns([command]), true)).toBeNull();
  expect(completedWorkDisclosure([command], "compact", false)).toBeNull();
});
