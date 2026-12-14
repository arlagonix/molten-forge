import { describe, expect, it } from "vitest";
import { applyExtensionStatus, applyExtensionWidget, extensionUiBlocksAgent, extensionUiPlainText, normalizeExtensionWidget, piRuntimeSnapshot, visibleExtensionMessage } from "./pi-rpc-lifecycle";

describe("Pi RPC lifecycle helpers", () => {
  it("treats streaming as busy", () => expect(piRuntimeSnapshot({ isStreaming: true })).toMatchObject({ busy: true, isStreaming: true }));
  it("treats compaction as busy", () => expect(piRuntimeSnapshot({ isCompacting: true })).toMatchObject({ busy: true, isCompacting: true }));
  it("treats queued messages as busy even when streaming is false", () => expect(piRuntimeSnapshot({ pendingMessageCount: 2 })).toMatchObject({ busy: true, pendingMessageCount: 2 }));
  it("normalizes numeric pending-message strings", () => expect(piRuntimeSnapshot({ pendingMessageCount: "3" }).pendingMessageCount).toBe(3));
  it("clamps invalid negative pending counts", () => expect(piRuntimeSnapshot({ pendingMessageCount: -2 }).pendingMessageCount).toBe(0));
  it("defaults malformed state to idle", () => expect(piRuntimeSnapshot(null).busy).toBe(false));
  it.each(["select", "confirm", "input", "editor"])("marks %s extension UI as blocking", (method) => expect(extensionUiBlocksAgent(method)).toBe(true));
  it.each(["notify", "setStatus", "setTitle", "setWidget", "set_editor_text"])("keeps %s extension UI non-blocking", (method) => expect(extensionUiBlocksAgent(method)).toBe(false));
  it("normalizes an above-editor widget", () => expect(normalizeExtensionWidget({ widgetKey: "usage", widgetLines: ["one", "two"] })).toEqual({ key: "usage", placement: "aboveEditor", lines: ["one", "two"] }));
  it("keeps below-editor placement", () => expect(normalizeExtensionWidget({ widgetKey: "usage", widgetPlacement: "belowEditor", widgetLines: ["one"] })?.placement).toBe("belowEditor"));
  it("uses missing lines as widget removal", () => expect(normalizeExtensionWidget({ widgetKey: "usage" })?.lines).toBeNull());
  it("rejects missing widget keys", () => expect(normalizeExtensionWidget({ widgetLines: ["one"] })).toBeNull());
});

describe("generic extension UI state", () => {
  it("keeps independent statuses and replaces or clears by exact key", () => {
    const a = applyExtensionStatus({}, { statusKey: "a", statusText: "Running" });
    const b = applyExtensionStatus(a, { statusKey: "b", statusText: "Ready" });
    const c = applyExtensionStatus(b, { statusKey: "a", statusText: "Done" });
    expect(c).toEqual({ a: "Done", b: "Ready" });
    expect(applyExtensionStatus(c, { statusKey: "a" })).toEqual({ b: "Ready" });
    expect(a).toEqual({ a: "Running" });
    expect(applyExtensionStatus(c, { statusKey: "a", statusText: "Done" })).toBe(c);
    expect(applyExtensionStatus(c, { statusKey: "missing" })).toBe(c);
  });
  it("ignores malformed status records and safely preserves unusual keys", () => {
    const original = { usage: "Ready" };
    for (const invalid of [null, {}, { statusKey: 5 }, { statusKey: "usage", statusText: {} }, { statusKey: "  ", statusText: "bad" }]) {
      expect(applyExtensionStatus(original, invalid)).toBe(original);
    }
    const updated = applyExtensionStatus(original, { statusKey: "__proto__", statusText: "Safe" });
    expect(Object.hasOwn(updated, "__proto__")).toBe(true);
    expect(Object.getPrototypeOf(updated)).toBe(Object.prototype);
    expect(updated["__proto__"]).toBe("Safe");
  });
  it("converts ANSI-colored status and widget text into browser-safe plain text", () => {
    expect(extensionUiPlainText("\x1b[32mReady\x1b[0m\nNext\tstep")).toBe("Ready\nNext\tstep");
    expect(extensionUiPlainText("\x1b]8;;https://example.com\x1b\\Link\x1b]8;;\x1b\\")).toBe("Link");
    expect(applyExtensionStatus({}, { statusKey: "a", statusText: "\x1b[33mRunning\x1b[0m" })).toEqual({ a: "Running" });
    expect(normalizeExtensionWidget({ widgetKey: "a", widgetLines: ["\x1b[31mError\x1b[0m", ""] })?.lines).toEqual(["Error", ""]);
  });
  it("replaces and moves widgets by key without creating duplicate panels", () => {
    const a = applyExtensionWidget({}, normalizeExtensionWidget({ widgetKey: "a", widgetLines: ["one"] })!);
    const b = applyExtensionWidget(a, normalizeExtensionWidget({ widgetKey: "b", widgetLines: ["two"] })!);
    const moved = applyExtensionWidget(b, normalizeExtensionWidget({ widgetKey: "a", widgetLines: ["updated"], widgetPlacement: "belowEditor" })!);
    expect(Object.keys(moved)).toEqual(["a", "b"]);
    expect(moved.a).toEqual({ key: "a", placement: "belowEditor", lines: ["updated"] });
    expect(applyExtensionWidget(moved, normalizeExtensionWidget({ widgetKey: "a", widgetLines: ["updated"], widgetPlacement: "belowEditor" })!)).toBe(moved);
    expect(applyExtensionWidget(moved, normalizeExtensionWidget({ widgetKey: "a" })!)).toEqual({ b: moved.b });
    expect(applyExtensionWidget(moved, normalizeExtensionWidget({ widgetKey: "b", widgetLines: [] })!)).toEqual({ a: moved.a });
    expect(normalizeExtensionWidget({ widgetKey: "a", widgetLines: "not a widget" })).toBeNull();
    expect(normalizeExtensionWidget({ widgetKey: "a", widgetLines: ["ok", {}] })).toBeNull();
  });
  it("renders only explicitly visible custom messages, preserving details and rejecting malformed images", () => {
    const message = { role: "custom", customType: "test-extension", content: [{ type: "text", text: "Done" }, { type: "image", data: "hidden" }, { type: "text", text: "Exit code 0" }], display: true, timestamp: 123, details: { private: true } };
    expect(visibleExtensionMessage(message)).toEqual({ kind: "system", title: "test-extension", text: "Done\nExit code 0", extensionMessage: true, timestamp: 123, extensionDetails: { private: true } });
    expect(visibleExtensionMessage({ ...message, __mfEntryId: "entry-1" })?.entryId).toBe("entry-1");
    expect(visibleExtensionMessage({ ...message, display: false })).toBeNull();
    expect(visibleExtensionMessage({ ...message, display: undefined })).toBeNull();
    expect(visibleExtensionMessage({ ...message, role: "assistant" })).toBeNull();
    expect(visibleExtensionMessage({ ...message, content: "  ", details: undefined })).toBeNull();
    expect(visibleExtensionMessage({ ...message, customType: "", content: "Update" })?.title).toBe("Extension");
  });
});

describe("native extension content", () => {
  const image = { type: "image", mimeType: "image/png", data: "YWJj" };
  const custom = { role: "custom", customType: "test", display: true };
  it("preserves mixed image/text order and details", () => {
    const content = [{ type: "text", text: "Before" }, image, { type: "text", text: "After" }];
    const message = visibleExtensionMessage({ ...custom, content, details: { result: [1, 2] } });
    expect(message?.text).toBe("Before\nAfter");
    expect(message?.extensionContent).toEqual(content);
    expect(message?.extensionDetails).toEqual({ result: [1, 2] });
  });
  it("supports image-only and details-only visible messages", () => {
    expect(visibleExtensionMessage({ ...custom, content: [image] })?.extensionContent).toEqual([image]);
    expect(visibleExtensionMessage({ ...custom, content: "", details: false })?.extensionDetails).toBe(false);
    expect(visibleExtensionMessage({ ...custom, display: false, content: [image], details: { hidden: true } })).toBeNull();
  });
  it("rejects unsupported image MIME and malformed data", () => {
    for (const part of [{ ...image, mimeType: "image/svg+xml" }, { ...image, data: "https://example.com" }, { ...image, data: "" }, { ...image, data: "bad" }]) {
      expect(visibleExtensionMessage({ ...custom, content: [part] })).toBeNull();
    }
  });
});
