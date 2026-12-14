import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

describe("expanded Pi compaction summary", () => {
  it("preserves summary text across live RPC completion, fallback responses and restored sessions", () => {
    expect(app).toContain("compactionSummary: compactionSummaryText(message.summary)");
    expect(app).toContain("compactionSummary: !aborted && !failed ? compactionSummaryText(result.summary) : undefined");
    expect(app).toContain("compactionSummary: compactionSummaryText(record.data?.summary)");
    expect(app).toContain("compactionSummary: compactionSummaryText(record.result?.summary ?? record.summary)");
  });
  it("renders the full summary only behind the tool disclosure, with virtual Markdown", () => {
    const toolStart = app.indexOf("function ToolTranscript(");
    const toolEnd = app.indexOf("const MemoToolTranscript =", toolStart);
    const tool = app.slice(toolStart, toolEnd);
    expect(tool).toContain("{expanded && (");
    expect(tool).toContain('aria-label="Compaction summary"');
    expect(tool).toContain('virtualizeAt={12_000}');
    expect(tool).toContain("{compactionSummary}");
    expect(css).toMatch(/\.compaction-summary-scroll\s*\{[^}]*max-height:\s*min\(480px,\s*55vh\)/s);
    expect(css).toMatch(/\.compaction-summary-scroll\s*\{[^}]*overflow-y:\s*auto/s);
  });
  it("keeps Worked for telemetry at regular weight", () => {
    expect(css).toMatch(/\.completed-work-summary[\s\S]*?font-weight:\s*400/);
  });
});
