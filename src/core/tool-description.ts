import type { TranscriptItem } from "./chat-logic";

export const TOOL_DESCRIPTION_FIELD = "required_description";
const LABEL_KEYS = [TOOL_DESCRIPTION_FIELD, "human_readable_description", "description", "title", "intent"] as const;
export const TOOL_DESCRIPTION_ENTRY_TYPE = "molten-forge.tool-descriptions.v1";
const MAX_LABEL_LENGTH = 240;

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

export function normalizeToolDescription(value: unknown): string {
  if (typeof value !== "string") return "";
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > MAX_LABEL_LENGTH ? `${text.slice(0, MAX_LABEL_LENGTH - 1)}…` : text;
}

export function toolDescriptionFromArgs(args: unknown): string {
  const fields = record(args);
  for (const key of LABEL_KEYS) {
    const label = normalizeToolDescription(fields?.[key]);
    if (label) return label;
  }
  return "";
}

/** Pi already parses partial JSON. Prefer its current tool-call snapshot and
 * never mistake text inside a command, file, or nested object for metadata. */
export function streamingToolDescription(event: unknown, message: unknown): string {
  const update = record(event);
  if (!update) return "";
  const index = update.contentIndex;
  const partial = record(update.partial);
  const content = partial?.content ?? record(message)?.content;
  const block = typeof index === "number" && Array.isArray(content) ? record(content[index]) : undefined;
  const call = record(update.toolCall) ?? (block?.type === "toolCall" ? block : undefined);
  return toolDescriptionFromArgs(call?.arguments);
}

/** Execution arguments can be normalized by Pi. Keep model-provided labels
 * for display even if execution events omit that optional metadata. */
export function preserveToolDescriptionArgs(incoming: unknown, previous: unknown): unknown {
  if (incoming == null) return previous ?? {};
  const next = record(incoming);
  const before = record(previous);
  if (!next || !before) return incoming;
  // A lower-priority native title must not erase our extracted label.
  for (const key of LABEL_KEYS) {
    if (normalizeToolDescription(next[key])) return incoming;
    if (normalizeToolDescription(before[key])) return { ...next, [key]: before[key] };
  }
  return incoming;
}

export function displayedToolDescription(item: Pick<TranscriptItem, "toolArgs" | "toolDescriptionPreview">, enabled: boolean): string {
  return enabled ? toolDescriptionFromArgs(item.toolArgs) || item.toolDescriptionPreview || "" : "";
}

/** Read legacy namespaced custom entries for historical display only. New calls store descriptions in their normal arguments. */
export function toolDescriptionEntry(value: unknown): { timestamp: number; calls: { id: string; name: string; description: string }[] } | undefined {
  const entry = record(value);
  if (entry?.type !== "custom" || entry.customType !== TOOL_DESCRIPTION_ENTRY_TYPE) return undefined;
  const data = record(entry.data);
  if (!data || typeof data.timestamp !== "number" || !Number.isFinite(data.timestamp) || !Array.isArray(data.calls)) return undefined;
  const calls = data.calls.flatMap(value => {
    const call = record(value);
    return call && typeof call.id === "string" && typeof call.name === "string" && typeof call.description === "string" && normalizeToolDescription(call.description)
      ? [{ id: call.id, name: call.name, description: call.description }] : [];
  });
  return { timestamp: data.timestamp, calls };
}
