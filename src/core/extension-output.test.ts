import { describe, expect, it } from "vitest";
import { extensionOutputJson } from "./extension-output";
import { toolTextViewerDecision } from "./tool-text";
import type { TranscriptItem } from "./chat-logic";

describe("extension output presentation", () => {
  it("renders plain content as valid JSON, preserving quotes and line breaks", () => {
    const item: TranscriptItem = { id: "e", kind: "system", extensionMessage: true, title: "terminal-result", text: 'Exited \"ok\".\nstdout: done', extensionDetails: { secret: "hidden" } };
    const text = extensionOutputJson(item);
    expect(JSON.parse(text)).toEqual({ customType: "terminal-result", content: item.text });
    expect(text).not.toContain("hidden");
    expect(toolTextViewerDecision({ toolName: "Extension", args: { language: "json" }, text })).toMatchObject({ useViewer: true, language: "json", lineNumbers: false });
  });
  it("keeps mixed content order and avoids putting image bytes into code blocks", () => {
    const item: TranscriptItem = { id: "e", kind: "system", text: "One\nTwo", extensionContent: [{ type: "text", text: "One" }, { type: "image", mimeType: "image/png", data: "AAAA" }, { type: "text", text: "Two" }] };
    expect(JSON.parse(extensionOutputJson(item))).toEqual({ customType: "Extension", content: [{ type: "text", text: "One" }, { type: "image", mimeType: "image/png" }, { type: "text", text: "Two" }] });
  });
  it("strips ANSI escape codes and preserves valid JSON for empty content", () => {
    expect(JSON.parse(extensionOutputJson({ text: "\x1b[32mDone\x1b[0m" })).content).toBe("Done");
    expect(JSON.parse(extensionOutputJson({ text: "" })).content).toBe("");
  });
});
