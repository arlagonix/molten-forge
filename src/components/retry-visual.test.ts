import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const css = readFileSync("src/styles.css", "utf8");
const app = readFileSync("src/App.tsx", "utf8");
const retry = app.slice(app.indexOf("function RetryTranscript("), app.indexOf("function ToolTranscript("));

describe("retry activity regression", () => {
  it("shares the standalone tool surface and header without wrapping collapsed errors", () => {
    expect(css).toMatch(/\.transcript-turn-agent > :is\(\.thinking, \.tool\),\s*\.retry-activity\s*\{[^}]*padding: 7px 10px;/);
    expect(retry).toContain('className="activity-header tool-header retry-header"');
    expect(retry).toContain('className="tool-preview retry-preview"');
    expect(retry).toContain("icon={CircleAlert}");
    expect(retry).toContain('className="activity-title">Error</span>');
    expect(retry).toContain("retryErrorPreview(item.text)");
    expect(css).toMatch(/\.retry-header \.retry-preview\s*\{[^}]*flex: 0 1 auto;/);
    expect(css).toMatch(/\.retry-status\s*\{[^}]*white-space: nowrap;/);
    expect(css).toMatch(/\.tool-preview\s*\{[^}]*overflow: hidden;[^}]*text-overflow: ellipsis;[^}]*white-space: nowrap;/);
    expect(css).toMatch(/\.retry-activity\.error \.retry-status/);
  });
  it("reveals the full raw error only on explicit expansion or a search hit", () => {
    expect(retry).toContain('aria-expanded={expanded}');
    expect(retry).toContain('data-reader-layout-interaction="true"');
    expect(retry).toContain('useContext(SearchTargetContext) === item.id');
    expect(retry).toMatch(/\{expanded && item\.text && <div className="retry-error-text">\{item\.text\}<\/div>\}/);
    expect(css).toMatch(/\.retry-error-text\s*\{[^}]*white-space: pre-wrap;[^}]*overflow-wrap: anywhere;/);
  });
  it("preserves the first agent_start until the whole run settles", () => {
    expect(app).toContain("preserveAgentRunStart(agentRunStartedAtRef.current, performance.now())");
    expect(app).toContain('case "agent_settled":');
  });
});
