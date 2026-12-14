import type { TranscriptTurn } from "./chat-logic";
import { toolDescriptionFromArgs } from "./tool-description";

export type ConversationSearchMatch = {
  turnKey: string;
  itemId: string;
  label: string;
  before: string;
  match: string;
  after: string;
};

/** Search data, not mounted DOM: virtualized rows and collapsed tool details
 * remain searchable. Return one result per matching item to bound navigation
 * for large tool outputs. Never persist a second copy of session data. */
export function searchConversation(turns: readonly TranscriptTurn[], query: string): ConversationSearchMatch[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const matches: ConversationSearchMatch[] = [];
  for (const turn of turns) {
    for (const item of [...turn.userItems, ...turn.agentItems]) {
      const fields: [string, string | undefined][] = [
        [item.title || item.kind, item.text],
        [item.title || item.kind, item.title],
        [`${item.title || item.kind} · description`, toolDescriptionFromArgs(item.toolArgs) || item.toolDescriptionPreview],
        [`${item.title || item.kind} · input`, item.toolInput],
        [`${item.title || item.kind} · output`, item.toolOutput],
        ["Compaction summary", item.compactionSummary],
      ];
      for (const [label, value] of fields) {
        if (!value) continue;
        const index = value.toLowerCase().indexOf(needle);
        if (index < 0) continue;
        const start = Math.max(0, index - 75);
        const end = Math.min(value.length, index + needle.length + 100);
        matches.push({ turnKey: turn.key, itemId: item.id, label,
          before: (start > 0 ? "…" : "") + value.slice(start, index),
          match: value.slice(index, index + needle.length),
          after: value.slice(index + needle.length, end) + (end < value.length ? "…" : ""),
        });
        break;
      }
    }
  }
  return matches;
}

export function nextConversationMatch(index: number, count: number, direction: -1 | 1): number {
  return count ? (Math.max(0, Math.min(index, count - 1)) + direction + count) % count : 0;
}
