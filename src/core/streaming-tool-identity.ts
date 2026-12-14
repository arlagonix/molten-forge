import type { TranscriptItem } from "./chat-logic";
import { streamingToolDescription } from "./tool-description";

/** Pi's streaming start can omit the id/name from the event itself; the
 * partial assistant message carries the corresponding toolCall block. */
function streamingToolCall(record: Record<string, any>) {
  const event = record.assistantMessageEvent ?? {};
  const index = Number(event.contentIndex);
  const block = event.partial?.content?.[index] ?? record.message?.content?.[index];
  return event.toolCall ?? (block?.type === "toolCall" ? block : undefined);
}

export function streamingToolIdentity(record: Record<string, any>): { id: string; name: string; provisional: boolean } {
  const event = record.assistantMessageEvent ?? {};
  const call = streamingToolCall(record);
  const id = event.id ?? call?.id;
  const name = event.toolName ?? call?.name;
  return { id: typeof id === "string" && id ? id : `stream-${event.contentIndex}`,
    name: typeof name === "string" && name ? name : "tool", provisional: !(typeof id === "string" && id) };
}

/** If Pi assigned the real id only at toolcall_end, migrate the provisional
 * row instead of leaving a second perpetually-running tool in the timeline. */
export function reconcileStreamingToolId(items: TranscriptItem[], previousId: string | undefined, toolCallId: string): TranscriptItem[] {
  if (!previousId || previousId === toolCallId) return items;
  const previous = `tool-${previousId}`;
  const next = `tool-${toolCallId}`;
  if (!items.some((item) => item.id === previous)) return items;
  if (items.some((item) => item.id === next)) return items.filter((item) => item.id !== previous);
  return items.map((item) => item.id === previous ? { ...item, id: next, toolCallId } : item);
}

/** One upsert for start and delta. A missing start must not discard input.
 * Keep the raw wire buffer separate from older Pi's parsed snapshots. */
export function upsertStreamingToolInput(items: TranscriptItem[], record: Record<string, any>, previousId: string | undefined, toolCallId: string, batchId?: string): TranscriptItem[] {
  const identity = streamingToolIdentity(record);
  const event = record.assistantMessageEvent ?? {};
  const delta = event.type === "toolcall_delta" && typeof event.delta === "string" ? event.delta : "";
  const args = streamingToolCall(record)?.arguments;
  const description = streamingToolDescription(event, record.message);
  const current = reconcileStreamingToolId(items, previousId, toolCallId);
  const id = `tool-${toolCallId}`;
  const index = current.findIndex(item => item.id === id);
  const existing: TranscriptItem = index >= 0 ? current[index] : {
    id, kind: "tool", title: "tool", text: "", toolInput: "", toolOutput: "",
    toolCallId, toolBatchId: batchId, toolExecutionStarted: false, state: "running",
  };
  // A late construction event cannot turn an executing or finished row back
  // into a partial call.
  if (index >= 0 && (existing.toolExecutionStarted || existing.state !== "running")) return current;
  const item: TranscriptItem = {
    ...existing,
    title: identity.name === "tool" ? existing.title : identity.name,
    toolInput: (existing.toolInput ?? existing.text) + delta,
    toolArgs: args && typeof args === "object" && Object.keys(args).length ? args : existing.toolArgs,
    toolDescriptionPreview: description || existing.toolDescriptionPreview,
  };
  if (index < 0) return [...current, item];
  const next = current.slice();
  next[index] = item;
  return next;
}

/** Only use a snapshot if the wire buffer contains no meaningful input yet.
 * Finalized arguments always retain their normal formatted representation. */
export function streamingToolInputText(item: TranscriptItem): string {
  const raw = item.toolInput ?? item.text;
  if (item.state === "running" && !item.toolExecutionStarted && !/[^\s{}\[\](),;]/.test(raw)
      && item.toolArgs && typeof item.toolArgs === "object" && Object.keys(item.toolArgs).length) {
    return JSON.stringify(item.toolArgs, null, 2);
  }
  return raw;
}
