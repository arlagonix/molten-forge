import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
describe("conversation actions", () => {
  it("regenerates through Pi's tree navigation, synchronization and prompt acceptance, not by rewriting history", () => {
    const body = app.slice(app.indexOf("async function regenerateLastResponse()"), app.indexOf("async function forkFromAssistant"));
    const steps = ["requestHistorySnapshotRaw()", "await navigatePiTree(prompt.entryId, entry.parentId ?? null, session)", "await resyncActiveSession(true)", "setStreamingState(true)", 'type: "prompt", message: prompt.message'];
    const indexes = steps.map((step) => body.indexOf(step));
    expect(indexes.every((index) => index >= 0)).toBe(true);
    expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
    expect(body).toContain("prompt.images");
    expect(body).not.toContain('type: "fork"');
    expect(app).toContain("Previous session branch");
    expect(body).toContain("endInputBlock()");
  });
  it("finds virtualized history, takes reader scroll ownership and temporarily opens the selected turn", () => {
    expect(app).toContain("searchConversation(turns, searchQuery)");
    expect(app).toContain("onSearchNavigate()");
    expect(app).toContain('virtualizer.scrollToIndex(turnIndex, { align: "start" })');
    expect(app).toContain("turn.key === searchTurnKey ? fullSearchSettings : displaySettings");
    expect(app).toContain("useContext(SearchTargetContext) === item.id");
  });
  it("avoids forced bottom writes from unchanged ResizeObserver geometry", () => {
    const start = app.indexOf("let previousGeometry = [transcript.clientWidth");
    const end = app.indexOf("observer.observe(composerWrap)", start);
    const body = app.slice(start, end);
    expect(body).toContain("geometry.some");
    expect(body).toContain("scheduleScrollToBottom(false)");
    expect(body).not.toContain("scheduleScrollToBottom(true");
  });
});
