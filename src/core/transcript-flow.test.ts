import { describe, expect, it } from "vitest";
import { includeTranscriptTail, markdownFlowSpacing, shouldRenderAllTurns, stableTranscriptRowHeight, transcriptFlowSpacing, transcriptTurnGap, renderableTranscriptTurns } from "./transcript-flow";

describe("virtual transcript in document flow", () => {
  it("reserves only the space before, between and after mounted rows", () => {
    expect(transcriptFlowSpacing([{ start: 110, end: 190 }, { start: 222, end: 282 }], 10, 500))
      .toEqual({ before: [100, 32], after: 228 });
  });
  it("keeps the full estimated height until the viewport is mounted", () => {
    expect(transcriptFlowSpacing([], 10, 500)).toEqual({ before: [], after: 500 });
  });
  it("handles a noncontiguous range and excludes the external scroll margin", () => {
    expect(transcriptFlowSpacing([{ start: 50, end: 130 }, { start: 350, end: 450 }], 50, 400))
      .toEqual({ before: [0, 220], after: 0 });
  });
  it("handles short transcripts and fractional offsets without negative spacers", () => {
    expect(transcriptFlowSpacing([{ start: 5, end: 60.5 }], 5, 55.5)).toEqual({ before: [0], after: 0 });
    expect(transcriptFlowSpacing([{ start: 4.9, end: 60.6 }], 5, 55.5)).toEqual({ before: [0], after: 0 });
  });
});


describe("stable transcript layout", () => {
  it("mounts short histories directly, keeping virtualization for longer ones", () => {
    expect([0, 1, 24, 25, 100].map(shouldRenderAllTurns)).toEqual([true, true, true, false, false]);
  });
  it("mounts the live tail even when the virtual viewport has not caught up", () => {
    expect(includeTranscriptTail([2, 3, 4], 25, true)).toEqual([2, 3, 4, 24]);
    expect(includeTranscriptTail([], 25, true)).toEqual([24]);
    expect(includeTranscriptTail([23, 24], 25, true)).toEqual([23, 24]);
  });
  it("does not mount distant turns during manual reading or for empty history", () => {
    const range = [2, 3, 4];
    expect(includeTranscriptTail(range, 25, false)).toBe(range);
    expect(includeTranscriptTail([], 0, true)).toEqual([]);
  });
  it("uses estimates only for unmounted Markdown prefixes and suffixes", () => {
    expect(markdownFlowSpacing([0, 20, 80, 180, 300], 1, 2)).toEqual({ before: 20, after: 120 });
    expect(markdownFlowSpacing([0, 20, 80, 180, 300], 0, 4)).toEqual({ before: 0, after: 0 });
    expect(markdownFlowSpacing([0, 20, 80, 180, 300], 3, 1)).toEqual({ before: 180, after: 0 });
    expect(markdownFlowSpacing([0], 0, 0)).toEqual({ before: 0, after: 0 });
  });
});

it("does not turn hidden or invalid row measurements into zero-height turns", () => {
  expect([0, -1, NaN, Infinity].map(height => stableTranscriptRowHeight(height, 180))).toEqual([180, 180, 180, 180]);
  expect(stableTranscriptRowHeight(42, 180)).toBe(42);
  expect(stableTranscriptRowHeight(0, 0)).toBe(64);
});


it("uses compact spacing around idle extension events and normal spacing at user boundaries", () => {
  const turns = [
    { key: "run", userItems: [], agentItems: [] },
    { key: "event", userItems: [], agentItems: [], independentEvent: true },
    { key: "event2", userItems: [], agentItems: [], independentEvent: true },
    { key: "next", userItems: [], agentItems: [] },
    { key: "run2", userItems: [], agentItems: [] },
  ];
  expect(turns.map((_, index) => transcriptTurnGap(turns, index))).toEqual([0, 8, 8, 8, 8]);
  const nextUser = { key: "prompt", userItems: [{ id: "u", kind: "user" as const, text: "Next" }], agentItems: [] };
  expect(transcriptTurnGap([turns[1], nextUser], 1)).toBe(32);
});


it("does not create a user-turn gap for an extension-triggered run after an interrupted run", () => {
  const previous = { key: "previous", runId: "r1", userItems: [{ id: "u", kind: "user" as const, text: "Work" }], agentItems: [{ id: "a", kind: "assistant" as const, text: "", state: "interrupted" as const }] };
  const triggered = { key: "triggered", runId: "r2", userItems: [], agentItems: [{ id: "e", kind: "system" as const, extensionMessage: true as const, text: "Terminal finished", runId: "r2" }, { id: "b", kind: "assistant" as const, text: "", state: "interrupted" as const, runId: "r2" }] };
  expect(transcriptTurnGap([previous, triggered], 1)).toBe(8);
  expect(transcriptTurnGap([triggered, previous], 1)).toBe(32);
  const promptOnly = { ...previous, agentItems: [] };
  expect(transcriptTurnGap([promptOnly, triggered], 1)).toBe(32);
});


it("removes an empty assistant-only segment before allocating a virtual row", () => {
  const first = { key: "first", userItems: [], agentItems: [{ id: "t", kind: "tool" as const, text: "" }] };
  const empty = { key: "empty", userItems: [], agentItems: [{ id: "a", kind: "assistant" as const, text: "  ", state: "interrupted" as const }] };
  const event = { key: "event", userItems: [], agentItems: [{ id: "e", kind: "system" as const, text: "Finished", extensionMessage: true as const }] };
  const turns = renderableTranscriptTurns([first, empty, event]);
  expect(turns).toEqual([first, event]);
  expect(transcriptTurnGap(turns, 1)).toBe(8);
  expect(renderableTranscriptTurns([{ ...empty, userItems: [{ id: "u", kind: "user", text: "Prompt" }] }])).toHaveLength(1);
});


it("uses ordinary user-interaction spacing for standalone direct shell commands", () => {
  const run = { key: "run", userItems: [], agentItems: [{ id: "answer", kind: "assistant" as const, text: "Done" }] };
  const command = { key: "cmd", userItems: [], agentItems: [{ id: "cmd", kind: "tool" as const, runtimeRole: "user-shell" as const, text: "" }], independentEvent: true };
  expect(transcriptTurnGap([run, command], 1)).toBe(32);
  expect(transcriptTurnGap([command, run], 1)).toBe(32);
});
