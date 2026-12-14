import { extractToolResultText } from "./tool-text";

/** Keep high-frequency Pi streaming updates off the React hot path.
 * Lifecycle and other non-streaming RPC messages always act as ordering
 * barriers and are delivered synchronously (not on the 50ms timer).
 */
export const PI_DELTA_FLUSH_MS = 50;

type PiRecord = Record<string, any>;
type DeltaKind = "text_delta" | "thinking_delta" | "toolcall_delta";

type PendingDelta = {
  record: PiRecord;
  kind: DeltaKind;
  contentIndex: unknown;
  messageId: unknown;
};

type OrderedRecord = { record: PiRecord; order: number };
type PendingToolOutput = {
  latest: OrderedRecord;
  output?: OrderedRecord;
  details?: OrderedRecord;
};

type PendingBashOutput = { record: PiRecord; requestId: string; chunks: string[] };

function asPendingDelta(record: PiRecord): PendingDelta | null {
  if (record.type !== "message_update") return null;
  const event = record.assistantMessageEvent;
  if (!event || (event.type !== "text_delta" && event.type !== "thinking_delta" && event.type !== "toolcall_delta") || typeof event.delta !== "string") return null;
  return {
    record,
    kind: event.type,
    contentIndex: event.contentIndex,
    messageId: record.message?.id,
  };
}

export function createPiDeltaCoalescer(emit: (record: PiRecord) => void, delay = PI_DELTA_FLUSH_MS) {
  let pending: PendingDelta | null = null;
  const pendingTools = new Map<string, PendingToolOutput>();
  let pendingBash: PendingBashOutput | null = null;
  let order = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  function flush() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    const next = pending;
    const bash = pendingBash;
    // Preserve actual Pi records, including the last useful text/details when
    // a later snapshot omits them. Keep at most three snapshots per tool.
    const tools = [...new Set([...pendingTools.values()].flatMap(({ latest, output, details }) =>
      [latest, output, details].filter((entry): entry is OrderedRecord => entry !== undefined),
    ))].sort((a, b) => a.order - b.order);
    pending = null;
    pendingBash = null;
    pendingTools.clear();
    order = 0;
    if (disposed) return;
    if (next) emit(next.record);
    for (const tool of tools) emit(tool.record);
    if (bash) emit({ ...bash.record, delta: bash.chunks.join("") });
  }

  function scheduleFlush() {
    if (timer === null) timer = setTimeout(flush, delay);
  }

  function pushToolOutput(record: PiRecord, toolCallId: string) {
    if (pending || pendingBash) flush();
    const previous = pendingTools.get(toolCallId);
    const entry = { record, order: order++ };
    pendingTools.set(toolCallId, {
      latest: entry,
      output: extractToolResultText(record.partialResult) ? entry : previous?.output,
      details: record.partialResult?.details != null ? entry : previous?.details,
    });
    scheduleFlush();
  }

  function pushBashOutput(record: PiRecord, requestId: string) {
    if (pending || pendingTools.size || (pendingBash && pendingBash.requestId !== requestId)) flush();
    if (pendingBash) {
      pendingBash.record = record;
      pendingBash.chunks.push(record.delta);
    } else {
      pendingBash = { record, requestId, chunks: [record.delta] };
    }
    scheduleFlush();
  }

  function push(record: PiRecord) {
    if (disposed) return;
    // Built-in tools send cumulative snapshots; direct Bash sends deltas.
    // Never concatenate cumulative output or conflate distinct tool calls.
    if (record.type === "tool_execution_update" && typeof record.toolCallId === "string" && record.toolCallId) {
      pushToolOutput(record, record.toolCallId);
      return;
    }
    if (record.type === "bash_execution_update" && typeof record.delta === "string") {
      pushBashOutput(record, String(record.id ?? "direct"));
      return;
    }
    const next = asPendingDelta(record);
    if (!next) {
      flush();
      emit(record);
      return;
    }
    if (pending && pending.kind === next.kind && pending.contentIndex === next.contentIndex && pending.messageId === next.messageId) {
      // Keep the newest Pi partial snapshot while concatenating the delta payload.
      // Consumers may need the current tool identity or accumulated partial message.
      pending.record = {
        ...next.record,
        assistantMessageEvent: {
          ...next.record.assistantMessageEvent,
          delta: pending.record.assistantMessageEvent.delta + next.record.assistantMessageEvent.delta,
        },
      };
      return;
    }
    flush();
    pending = next;
    scheduleFlush();
  }

  function dispose() {
    disposed = true;
    pending = null;
    pendingBash = null;
    pendingTools.clear();
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }

  return { push, flush, dispose };
}
