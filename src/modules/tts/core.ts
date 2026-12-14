export type SpeechSettings = {
  enabled: boolean;
  engine: "api" | "system";
  apiFormat: "openai" | "form";
  baseUrl: string;
  model: string;
  voice: string;
  systemVoice: string;
  speed: number;
  volume: number;
  skipCode: boolean;
  scope: "final" | "all";
  duckWallpaper: boolean;
};
export const DEFAULT_SPEECH_SETTINGS: SpeechSettings = {
  enabled: false, engine: "api", apiFormat: "openai", baseUrl: "", model: "", voice: "", systemVoice: "",
  speed: 1, volume: 80, skipCode: true, scope: "final", duckWallpaper: false,
};
export const SPEECH_SETTINGS_KEY = "mf.tts.settings.v1";
export const SPEECH_AUTO_KEY = "mf.tts.auto.v1";
const text = (value: unknown) => typeof value === "string" ? value : "";
const record = (value: unknown): Record<string, unknown> => value && typeof value === "object" ? value as Record<string, unknown> : {};
const bounded = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
export function normalizeSpeechSettings(raw: unknown): SpeechSettings {
  const r = record(raw);
  return {
    enabled: r.enabled === true, engine: r.engine === "system" ? "system" : "api",
    apiFormat: r.apiFormat === "form" ? "form" : "openai",
    baseUrl: text(r.baseUrl), model: text(r.model), voice: text(r.voice), systemVoice: text(r.systemVoice),
    speed: bounded(r.speed, 1, .5, 2), volume: bounded(r.volume, 80, 0, 100),
    skipCode: r.skipCode !== false, scope: r.scope === "all" ? "all" : "final", duckWallpaper: r.duckWallpaper === true,
  };
}
export function speechBaseUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password || url.search || url.hash) return null;
    return url.href.replace(/\/+$/, "");
  } catch { return null; }
}
export function speechConfigured(s: SpeechSettings): boolean {
  return s.enabled && (s.engine === "system" || Boolean(speechBaseUrl(s.baseUrl) && (s.apiFormat === "form" || s.model.trim()) && s.voice.trim()));
}
export type CatalogEntry = { id: string; label: string };
/** Voice discovery is a provider extension: accept common arrays, data and voices envelopes. */
export function parseSpeechCatalog(raw: unknown, kind: "models" | "voices"): CatalogEntry[] {
  const envelope = record(raw);
  const rows = Array.isArray(raw) ? raw : Array.isArray(envelope[kind]) ? envelope[kind] : envelope.data;
  if (!Array.isArray(rows)) throw new Error("Unrecognized catalog response. Enter an ID manually.");
  const result = new Map<string, CatalogEntry>();
  for (const row of rows) {
    const r = record(row);
    const id = (typeof row === "string" ? row : text(r.id) || text(r.voice_id) || text(r.name)).trim();
    if (id && !result.has(id)) result.set(id, { id, label: text(r.name).trim() || id });
  }
  return [...result.values()];
}
/** Strip common Markdown presentation syntax, not the original transcript. */
export function spokenText(markdown: string, skipCode: boolean): string {
  let value = markdown.replace(/\r\n?/g, "\n");
  if (skipCode) {
    const lines: string[] = [];
    let fence: { char: string; length: number } | null = null;
    for (const line of value.split("\n")) {
      const match = line.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
      if (fence) {
        if (match && match[1][0] === fence.char && match[1].length >= fence.length && !match[2].trim()) fence = null;
        continue;
      }
      if (match) { fence = { char: match[1][0], length: match[1].length }; continue; }
      lines.push(line);
    }
    value = lines.join("\n");
  }
  return value
    .replace(/^\s{0,3}(?:`{3,}|~{3,}).*$/gm, "")
    .replace(/!\[([^\]]*)\]\([^\n)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^\n)]*\)/g, "$1")
    .replace(/^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/gm, "")
    .replace(/^\s{0,3}(?:#{1,6}\s+|>\s?|[-+*]\s+)/gm, "")
    .replace(/^\s*(?:---+|\*\*\*+|___+)\s*$/gm, "")
    .replace(/(`+)([^`\n]+)\1/g, "$2")
    .replace(/(\*\*|__|~~)(.+?)\1/g, "$2")
    .replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.,!?;:]|$)/g, "$1$2")
    .replace(/\s*\|\s*/g, ", ").replace(/\n{3,}/g, "\n\n").trim();
}
/** Limit requests for providers with input-length limits; prefer sentence/word boundaries. */
export function speechChunks(value: string, max = 3000): string[] {
  max = Math.max(2, Math.floor(max) || 3000);
  const result: string[] = [];
  let remaining = value.trim();
  while (remaining.length > max) {
    const prefix = remaining.slice(0, max);
    const sentence = Math.max(prefix.lastIndexOf(". ") + 1, prefix.lastIndexOf("! ") + 1, prefix.lastIndexOf("? ") + 1, prefix.lastIndexOf("\n"));
    const word = Math.max(prefix.lastIndexOf(" "), prefix.lastIndexOf("\t"));
    let end = sentence > max / 2 ? sentence : word > max / 2 ? word : max;
    if (/^[\uD800-\uDBFF]$/.test(remaining[end - 1])) end--;
    result.push(remaining.slice(0, end).trim());
    remaining = remaining.slice(end).trimStart();
  }
  if (remaining) result.push(remaining);
  return result;
}
export type SpeechCandidate = { id: string; text: string };
/** Only successful finalized prose; never read tool calls, thinking, retry or aborted attempts. */
export function finalSpeechCandidate(message: unknown, id: string | null): SpeechCandidate | null {
  const r = record(message);
  if (!id || r.role !== "assistant" || r.stopReason !== "stop") return null;
  if (Array.isArray(r.content) && r.content.some(part => record(part).type === "toolCall")) return null;
  const value = typeof r.content === "string" ? r.content : Array.isArray(r.content)
    ? r.content.filter(part => record(part).type === "text").map(part => text(record(part).text)).join("") : "";
  return value.trim() ? { id, text: value } : null;
}
export function intermediateSpeechCandidate(message: unknown, id: string | null): SpeechCandidate | null {
  const r = record(message);
  if (r.stopReason !== "toolUse" || !id || r.role !== "assistant") return null;
  const value = Array.isArray(r.content) ? r.content.filter(part => record(part).type === "text").map(part => text(record(part).text)).join("") : text(r.content);
  return value.trim() ? { id, text: value } : null;
}
