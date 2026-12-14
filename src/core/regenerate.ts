import { finalRequestMetadata, type TranscriptTurn } from "./chat-logic";

/** Regenerate by navigating Pi’s tree before the last persisted user message.
 * The original session is preserved. Never reconstruct attachments from UI
 * strings; use the actual Pi user content, including image payloads. */
export type RegenerationPrompt = {
  entryId: string;
  message: string;
  images: { type: "image"; data: string; mimeType: string }[];
};

export function latestRegenerationPrompt(records: readonly unknown[]): RegenerationPrompt | null {
  let hasAssistant = false;
  for (let index = records.length - 1; index >= 0; index--) {
    const raw = records[index];
    if (!raw || typeof raw !== "object") continue;
    const record = raw as Record<string, unknown>;
    if (record.role === "assistant") { hasAssistant = true; continue; }
    if (record.role !== "user") continue;
    if (!hasAssistant || typeof record.__mfEntryId !== "string" || !record.__mfEntryId) return null;
    let message = "";
    const images: RegenerationPrompt["images"] = [];
    if (typeof record.content === "string") message = record.content;
    else if (Array.isArray(record.content)) {
      for (const part of record.content) {
        if (part?.type === "text" && typeof part.text === "string") message += part.text;
        else if (part?.type === "image" && typeof part.data === "string" && typeof part.mimeType === "string") images.push({ type: "image", data: part.data, mimeType: part.mimeType });
        else return null; // do not silently discard an unsupported payload
      }
    } else return null;
    return message.trim() || images.length ? { entryId: record.__mfEntryId, message, images } : null;
  }
  return null;
}

/** The action replays the last user prompt, so never attach it to an earlier
 * response or to a turn that has not yet produced a Pi request. */
export function latestRegenerationTarget(turns: readonly TranscriptTurn[], isStreaming: boolean): string | null {
  const last = turns[turns.length - 1];
  return !isStreaming && last?.userItems.length ? finalRequestMetadata(last)?.id ?? null : null;
}
