import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const component = app.slice(app.indexOf("function ExtensionTranscript("), app.indexOf("function Transcript({"));

describe("visible extension messages", () => {
  it("preserves the shared live/history visibility rule and independent message identity", () => {
    expect(app).toMatch(/if \(item\.extensionMessage === true\) return <MemoExtensionTranscript item=\{item\} \/>;/);
    expect(app).toContain('className={`notice ${item.kind}`}');
    expect(component).not.toContain("tool-state");
    expect(component).not.toContain('className="user-bubble');
  });
  it("uses a collapsed tool-style row with full content only on expansion", () => {
    expect(component).toContain('className="tool extension-activity"');
    expect(component).toContain('className="activity-header tool-header"');
    expect(component).toContain('toolExpandedOverrideById.get(item.id) ?? false');
    expect(component).toContain('useContext(SearchTargetContext) === item.id || manualExpanded');
    expect(component).toContain('leadingActivityPreview(extensionUiPlainText(item.text)');
    expect(component).toContain('icon={Puzzle}');
    expect(component).toContain('aria-expanded={expanded}');
    expect(component).toContain('{expanded && (');
    const details = component.slice(component.indexOf('{expanded && ('));
    expect(details).toContain('text={extensionOutputJson(item)} toolName="Extension" args={{ language: "json" }}');
    expect(component).toContain('className="thinking-preview"');
    expect(details).not.toContain('<MessageMetadata');
    expect(details).toContain("<InlineMessageImage");
    expect(details).not.toContain('extension-message-details');
    expect(details).not.toContain('item.extensionDetails');
    expect(css).toMatch(/\.extension-activity \.extension-content\s*\{[^}]*max-height: clamp\(240px, 44dvh, 480px\)/);
    expect(css).not.toContain('.extension-activity .message-metadata');
  });
  it("does not leave a blank interrupted message in a folded activity group", () => {
    const transcript = app.slice(app.indexOf("function Transcript({"), app.indexOf("const MemoThinkingTranscript"));
    expect(transcript).toContain('if (!isRenderableTranscriptItem(item)) return null;');
    expect(app).toContain('renderableTranscriptTurns(rawTurns)');
    expect(app).toContain('turn.agentItems.filter(isRenderableTranscriptItem)');
    expect(app).not.toContain('metadata-only-assistant');
    expect(css).toContain('.work-inline-metadata > .message-metadata');
  });
  it("renders extension events in both activity group renderers without message actions", () => {
    const compact = app.slice(app.indexOf("function CompactRuntimeTranscriptGroup("), app.indexOf("const MemoCompactRuntimeTranscriptGroup"));
    const full = app.slice(app.indexOf("function RuntimeTranscriptGroup("), app.indexOf("function MessageBranchNavigation("));
    expect(compact).toContain('<MemoExtensionTranscript item={item} />');
    expect(full).toContain('<MemoExtensionTranscript item={item} />');
    expect(component).not.toContain('MessageMetadata');
    expect(component).not.toContain('MessageActionsContext');
    expect(app).not.toContain('Fork conversation after this extension message');
    expect(app).toContain('assistant ? forkFromAssistant(item) : forkSession(item)');
  });
});
