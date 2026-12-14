/** Compact header/compaction counts. Promote a rounded 1000k to the M unit. */
export function formatCompactTokens(value: number): string {
  const safe = Math.max(0, value);
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(safe >= 10_000_000 ? 0 : 1)}M`;
  if (safe >= 1_000) {
    const thousands = (safe / 1_000).toFixed(safe >= 100_000 ? 0 : 1);
    if (Number(thousands) >= 1000) return `${(safe / 1_000_000).toFixed(1)}M`;
    return `${thousands}k`;
  }
  return `${Math.round(safe)}`;
}
