/** Only Pi's actual summary text is eligible for the expanded compaction view. */
export function compactionSummaryText(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}
