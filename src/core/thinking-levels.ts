/** Pi owns available levels, including provider-specific additions. */
export function parseThinkingLevels(value: unknown): string[] {
  return Array.isArray(value)
    ? [...new Set(value.filter((level): level is string => typeof level === "string" && level.trim().length > 0))]
    : [];
}

export function thinkingLevelLabel(level: string): string {
  return level === "xhigh" ? "Extra high" : level.charAt(0).toUpperCase() + level.slice(1);
}

export function canDisplayThinkingPicker(levels: readonly string[], current: string | null): current is string {
  return current !== null && levels.includes(current) && levels.some((level) => level !== "off");
}

const PREFERRED_THINKING_KEY = "molten-forge-pi-preferred-thinking";

export function readPreferredThinking(storage: Pick<Storage, "getItem">): string | null {
  try { return storage.getItem(PREFERRED_THINKING_KEY)?.trim() || null; }
  catch { return null; }
}

export function writePreferredThinking(storage: Pick<Storage, "setItem">, level: string): void {
  try { storage.setItem(PREFERRED_THINKING_KEY, level); } catch { /* Persistence is optional. */ }
}

type ThinkingRpc = (record: Record<string, unknown>) => Promise<{
  success?: boolean; error?: unknown; data?: { levels?: unknown };
}>;

/** Restore only a supported explicit preference. Never replace it with a model's fallback. */
export async function restoreThinkingPreference(preferred: string | null, request: ThinkingRpc, current?: unknown): Promise<boolean> {
  if (!preferred || preferred === current) return false;
  const available = await request({ type: "get_available_thinking_levels" });
  if (!available.success) throw new Error(String(available.error ?? "Pi rejected thinking capabilities."));
  if (!parseThinkingLevels(available.data?.levels).includes(preferred)) return false;
  const response = await request({ type: "set_thinking_level", level: preferred });
  if (!response.success) throw new Error(String(response.error ?? "Pi rejected thinking preference."));
  return true;
}
