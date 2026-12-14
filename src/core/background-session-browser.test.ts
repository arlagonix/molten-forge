import { describe, expect, it } from "vitest";
import { conversationNavigation, pendingRuntimeTitle } from "./background-session-browser";

describe("single Pi runtime conversation browsing", () => {
  const runtime = { cwd: "C:\\work", path: "C:\\pi\\a.jsonl", busy: true };
  it("returns to the live transcript without switching Pi", () => {
    expect(conversationNavigation(runtime, { cwd: "c:\\WORK", path: "c:/PI/A.jsonl" })).toBe("return");
  });
  it("only previews other conversations while busy, including other projects", () => {
    expect(conversationNavigation(runtime, { cwd: runtime.cwd, path: "C:\\pi\\b.jsonl" })).toBe("preview");
    expect(conversationNavigation(runtime, { cwd: "C:\\other", path: "C:\\pi\\c.jsonl" })).toBe("preview");
  });
  it("allows a genuine switch when idle and never treats an incognito runtime as a saved session", () => {
    expect(conversationNavigation({ ...runtime, busy: false }, { cwd: runtime.cwd, path: "C:\\pi\\b.jsonl" })).toBe("activate");
    expect(conversationNavigation({ ...runtime, path: null }, { cwd: runtime.cwd, path: "C:\\pi\\a.jsonl" })).toBe("preview");
  });
});


describe("live runtime identity and deferred Pi persistence", () => {
  const runtime = { cwd: "C:/work", path: "C:\\pi\\a.jsonl", id: "a", busy: true };
  it("returns to the same file even if the project path uses different separators", () => {
    expect(conversationNavigation(runtime, { cwd: "c:\\WORK", path: "c:/PI/A.jsonl" })).toBe("return");
  });
  it("uses the native session id when the file path is absent or aliased", () => {
    expect(conversationNavigation({ ...runtime, path: null }, { cwd: runtime.cwd, path: "C:/pi/a.jsonl", id: "a" })).toBe("return");
    expect(conversationNavigation(runtime, { cwd: runtime.cwd, path: "D:/alias/a.jsonl", id: "a" })).toBe("return");
    expect(conversationNavigation(runtime, { cwd: runtime.cwd, path: "C:/pi/b.jsonl", id: "b" })).toBe("preview");
  });
  const pending = { connected: true, incognito: false, saved: false, busy: true, firstMessage: "  First prompt  " };
  it("shows the live prompt before Pi writes its first assistant message", () => {
    expect(pendingRuntimeTitle(pending)).toBe("First prompt");
    expect(pendingRuntimeTitle({ ...pending, name: "Named session" })).toBe("Named session");
    expect(pendingRuntimeTitle({ ...pending, firstMessage: null })).toBe("New session");
  });
  it("retains the row during the final discovery refresh, then removes it once saved", () => {
    expect(pendingRuntimeTitle({ ...pending, busy: false })).toBe("First prompt");
    expect(pendingRuntimeTitle({ ...pending, saved: true })).toBeNull();
  });
  it("does not invent saved sessions for incognito, disconnected or untouched empty chats", () => {
    expect(pendingRuntimeTitle({ ...pending, incognito: true })).toBeNull();
    expect(pendingRuntimeTitle({ ...pending, connected: false })).toBeNull();
    expect(pendingRuntimeTitle({ ...pending, busy: false, firstMessage: " " })).toBeNull();
  });
});
