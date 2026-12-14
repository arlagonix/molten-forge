import { useEffect, useRef, useState } from "react";
import { changedSessionName } from "../core/session-display";

/** Same commit/cancel contract as the sidebar editor. */
export function SessionHeaderName({ title, disabled, onRename }: { title: string; disabled: boolean; onRename: (name: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);
  useEffect(() => { if (editing) { input.current?.focus(); input.current?.select(); } }, [editing]);
  useEffect(() => { if (disabled) setEditing(false); }, [disabled]);
  const finish = () => {
    setEditing(false);
    const name = changedSessionName(draft, title, cancelled.current, disabled);
    if (name !== null) onRename(name);
  };
  return <strong className="session-header-name">
    {editing ? <input ref={input} aria-label="Conversation name" value={draft} onChange={e => setDraft(e.target.value)} onBlur={finish} onKeyDown={e => {
      if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); cancelled.current = e.key === "Escape"; e.currentTarget.blur(); }
    }}/> : <button type="button" disabled={disabled} title={disabled ? title : "Rename conversation"} aria-label={`Rename conversation: ${title}`} onClick={() => { cancelled.current = false; setDraft(title); setEditing(true); }}>{title}</button>}
  </strong>;
}
