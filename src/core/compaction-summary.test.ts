import { describe, expect, it } from "vitest";
import { compactionSummaryText } from "./compaction-summary";

describe("Pi compaction summary text", () => {
  it("preserves complete multiline Markdown, including large summaries", () => {
    const summary = "# Context\n" + "- A long decision record\n".repeat(5000);
    expect(compactionSummaryText(summary)).toBe(summary);
  });
  it("does not render empty or malformed RPC values as summary content", () => {
    for (const value of [null, undefined, "", "  \n ", 123, { summary: "not text" }, ["text"]]) {
      expect(compactionSummaryText(value)).toBeUndefined();
    }
  });
});
