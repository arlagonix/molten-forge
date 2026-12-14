import { visibleExtensionMessage, type ExtensionContentBlock } from "./pi-rpc-lifecycle";
import { TOOL_DESCRIPTION_FIELD, toolDescriptionEntry } from "./tool-description";

/** Stable render IDs let a viewport anchor survive independently loaded history.
 * Different content types from one Pi entry must have different IDs. */
export function historyTranscriptItemId(kind: string, entryId: unknown): string | null {
  return typeof entryId === "string" && entryId ? `${kind}-${entryId}` : null;
}

export type SessionEntryLike = {
  type?: unknown;
  id?: unknown;
  parentId?: unknown;
  [key: string]: unknown;
};

/**
 * Return only the active root→leaf path from Pi's append-only session entries.
 * get_entries intentionally includes abandoned branches, so rendering append order
 * directly would mix alternate histories into the visible conversation.
 */
export function activeSessionBranch(entries: unknown, leafId: unknown): SessionEntryLike[] {
  if (!Array.isArray(entries) || typeof leafId !== "string" || !leafId) return [];

  const byId = new Map<string, SessionEntryLike>();
  for (const value of entries) {
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const entry = value as SessionEntryLike;
    if (typeof entry.id === "string" && entry.id) byId.set(entry.id, entry);
  }

  const reversed: SessionEntryLike[] = [];
  const visited = new Set<string>();
  let currentId: string | null = leafId;

  while (currentId) {
    if (visited.has(currentId)) return [];
    visited.add(currentId);

    const entry = byId.get(currentId);
    if (!entry) return [];
    reversed.push(entry);

    if (entry.parentId == null) {
      currentId = null;
      continue;
    }
    if (typeof entry.parentId !== "string" || !entry.parentId) return [];
    currentId = entry.parentId;
  }

  return reversed.reverse();
}

/**
 * Convert the active session-entry path into the message-like records consumed by
 * Molten Forge's existing history renderer. Top-level compaction/branch/custom
 * entries are represented explicitly so reopening a session can restore the same
 * visible runtime history instead of only Pi's post-compaction model context.
 */
export function historyRecordsFromSessionEntries(entries: unknown, leafId: unknown): unknown[] {
  const branch = activeSessionBranch(entries, leafId);
  const records: unknown[] = [];
  // Restore legacy sidecar descriptions on the active branch only. Match by
  // assistant timestamp, tool ID and name. New calls already contain labels.
  const labels = new Map<string, string>();
  const key = (timestamp: unknown, id: unknown, name: unknown) => JSON.stringify([timestamp, id, name]);
  for (const entry of branch) {
    const metadata = toolDescriptionEntry(entry);
    if (metadata) {
      for (const call of metadata.calls) labels.set(key(metadata.timestamp, call.id, call.name), call.description);
    }
  }
  for (const entry of branch) {
    switch (entry.type) {
      case "custom": {
        if (entry.customType !== "molten-forge.agent-run.v1" || !entry.data || typeof entry.data !== "object") break;
        const { phase, id, timestamp } = entry.data as Record<string, unknown>;
        if ((phase === "start" || phase === "settled") && typeof id === "string" && id &&
            typeof timestamp === "number" && Number.isFinite(timestamp)) {
          records.push({ role: "__moltenForgeAgentRun", phase, id, timestamp });
        }
        break;
      }
      case "message":
        if (entry.message && typeof entry.message === "object") {
          const message = entry.message as Record<string, unknown>;
          const content = message.role === "assistant" && Array.isArray(message.content)
            ? message.content.map(part => {
                if (part?.type !== "toolCall") return part;
                const description = labels.get(key(message.timestamp, part.id, part.name));
                if (!description || !part.arguments || typeof part.arguments !== "object" || Array.isArray(part.arguments) || Object.hasOwn(part.arguments, TOOL_DESCRIPTION_FIELD)) return part;
                return { ...part, arguments: { ...part.arguments, [TOOL_DESCRIPTION_FIELD]: description } };
              }) : message.content;
          records.push({ ...message, ...(content !== undefined ? { content } : {}),
            __mfEntryId: entry.id, __mfEntryTimestamp: entry.timestamp });
        }
        break;
      case "compaction":
        records.push({
          role: "__moltenForgeCompactionEntry",
          id: entry.id,
          summary: entry.summary,
          firstKeptEntryId: entry.firstKeptEntryId,
          tokensBefore: entry.tokensBefore,
          estimatedTokensAfter: entry.estimatedTokensAfter,
          details: entry.details,
          timestamp: entry.timestamp,
        });
        break;
      case "branch_summary":
        records.push({
          role: "branchSummary",
          __mfEntryId: entry.id,
          summary: entry.summary,
          fromId: entry.fromId,
          timestamp: entry.timestamp,
        });
        break;
      case "custom_message":
        records.push({
          role: "custom",
          __mfEntryId: entry.id,
          customType: entry.customType,
          content: entry.content,
          display: entry.display,
          details: entry.details,
          timestamp: entry.timestamp,
        });
        break;
      default:
        // model/thinking/settings/labels/custom state affect Pi state but are not
        // conversation rows. Keep them out of the transcript.
        break;
    }
  }

  return records;
}

/**
 * Resolve a completed live assistant response to Pi's persisted entry ID.
 * Streaming events carry message timestamps, not session-entry IDs; avoid
 * replacing/reloading the visible transcript just to enable Fork.
 * Reject ambiguous matches rather than forking from a different response.
 */
export function assistantForkEntryId(
  records: readonly unknown[],
  target: { text: string; timestamp?: string | number; model?: string; provider?: string },
): string | null {
  if (!target.text) return null;
  const candidates = records.filter((record) => {
    if (!record || typeof record !== "object" || Array.isArray(record)) return false;
    const message = record as Record<string, any>;
    if (message.role !== "assistant" || typeof message.__mfEntryId !== "string") return false;
    if (target.model && message.model !== target.model) return false;
    if (target.provider && message.provider !== target.provider) return false;
    const text = Array.isArray(message.content)
      ? message.content.filter((part: any) => part?.type === "text" && typeof part.text === "string")
          .map((part: any) => part.text).join("")
      : typeof message.content === "string" ? message.content : "";
    return text === target.text;
  }) as Array<{ __mfEntryId: string; timestamp?: string | number }>;
  if (candidates.length === 1) return candidates[0].__mfEntryId;
  if (target.timestamp == null) return null;
  const exact = candidates.filter((message) => message.timestamp === target.timestamp);
  return exact.length === 1 ? exact[0].__mfEntryId : null;
}

/** Identity from Pi's user message_start, never from the optimistic UI clock. */
export type PiUserForkIdentity = { timestamp: number | string; text: string };

function userContentText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.filter(part => part?.type === "text" && typeof part.text === "string")
    .map(part => part.text).join("\n");
}

export function piUserForkIdentity(message: unknown): PiUserForkIdentity | undefined {
  if (!message || typeof message !== "object") return undefined;
  const record = message as Record<string, unknown>;
  const timestamp = record.timestamp;
  if (record.role !== "user" || !(typeof timestamp === "number" && Number.isFinite(timestamp) ||
      typeof timestamp === "string" && timestamp.length > 0)) return undefined;
  return { timestamp, text: userContentText(record.content) };
}

/** Resolve only an exact, unique user message on the current persisted branch.
 * Never guess by similar text, local timestamps or the most recent user entry. */
export function userForkEntryId(records: readonly unknown[], identity: PiUserForkIdentity): string | null {
  const matches = records.filter((record): record is Record<string, unknown> => {
    if (!record || typeof record !== "object" || Array.isArray(record)) return false;
    const candidate = record as Record<string, unknown>;
    const actual = piUserForkIdentity(candidate);
    return actual !== undefined && actual.timestamp === identity.timestamp && actual.text === identity.text;
  });
  const id = matches[0]?.__mfEntryId;
  return matches.length === 1 && typeof id === "string" && id.length > 0 ? id : null;
}

/** Pi persists custom-message timestamps independently of the live message.
 * Resolve a live event only when the active branch contains one unambiguous
 * matching visible message; never select a previous identical notification. */
export function extensionForkEntryId(
  records: readonly unknown[],
  target: { title?: string; text: string; timestamp?: string | number; extensionContent?: ExtensionContentBlock[]; extensionDetails?: unknown },
): string | null {
  const time = target.timestamp == null ? NaN : new Date(target.timestamp).getTime();
  if (!Number.isFinite(time)) return null;
  const matches = records.filter((record): record is Record<string, unknown> => {
    if (!record || typeof record !== "object") return false;
    const value = record as Record<string, unknown>;
    const message = visibleExtensionMessage(value);
    return !!message && message.title === target.title && message.text === target.text
      && JSON.stringify(message.extensionContent) === JSON.stringify(target.extensionContent)
      && JSON.stringify(message.extensionDetails) === JSON.stringify(target.extensionDetails)
      && typeof value.__mfEntryId === "string" && !!value.__mfEntryId;
  });
  const exact = matches.filter(record => {
    const stamp = record.timestamp;
    return (typeof stamp === "string" || typeof stamp === "number") && new Date(stamp).getTime() === time;
  });
  if (exact.length === 1) return exact[0].__mfEntryId as string;
  if (matches.length !== 1) return null;
  const stamp = matches[0].timestamp;
  // Saving may follow emission, so ISO entry time need not equal the live clock.
  // Reject earlier entries and avoid guessing among repeated notifications.
  if (typeof stamp !== "string" && typeof stamp !== "number") return null;
  return new Date(stamp).getTime() >= time ? matches[0].__mfEntryId as string : null;
}
