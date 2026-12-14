import { useLayoutEffect, useRef } from "react";
import { ChevronUp, ChevronDown, X } from "lucide-react";
import type { ConversationSearchMatch } from "../core/conversation-search";

export function ConversationSearch({ query, count, index, match, onQuery, onMove, onClose, focusRequest }: {
  query: string; count: number; index: number; match?: ConversationSearchMatch;
  onQuery: (query: string) => void; onMove: (direction: -1 | 1) => void;
  onClose: () => void; focusRequest: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => { input.current?.focus(); input.current?.select(); }, [focusRequest]);
  return <div className="conversation-search" role="search" aria-label="Search conversation" onKeyDown={(event) => {
    if (event.key === "Enter" && event.target === input.current) {
      event.preventDefault(); onMove(event.shiftKey ? -1 : 1);
    } else if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onClose(); }
  }}>
    <div className="conversation-search-controls">
      <input ref={input} value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Find in conversation" aria-label="Find in conversation" spellCheck={false} />
      <span className="conversation-search-count" aria-live="polite">{query.trim() ? count ? `${index + 1}/${count}` : "0 matches" : ""}</span>
      <button type="button" className="icon-button" title="Previous match (Shift+Enter)" aria-label="Previous match" disabled={!count} onClick={() => onMove(-1)}><ChevronUp size={16} /></button>
      <button type="button" className="icon-button" title="Next match (Enter)" aria-label="Next match" disabled={!count} onClick={() => onMove(1)}><ChevronDown size={16} /></button>
      <button type="button" className="icon-button" title="Close (Esc)" aria-label="Close search" onClick={onClose}><X size={16} /></button>
    </div>
    {match && <div className="conversation-search-excerpt"><span className="conversation-search-label">{match.label}</span><div>{match.before}<mark>{match.match}</mark>{match.after}</div></div>}
  </div>;
}
