/** Pi reports USD cost as part of get_session_stats. Zero is indistinguishable
 * from a free/unpriced model, so omit it from the UI rather than showing $0.00.
 */
export function validSessionCost(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

/** Consistent USD presentation for header and context popover. */
export function formatSessionCost(value: number | null): string | null {
  const cost = validSessionCost(value);
  if (cost === null) return null;
  if (cost < 0.0001) return "<$0.0001";
  if (cost < 0.01) return `$${cost.toFixed(4)}`;
  if (cost < 1) return `$${cost.toFixed(3)}`;
  return `$${cost.toFixed(2)}`;
}
