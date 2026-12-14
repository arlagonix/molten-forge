import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronRight, Ellipsis, FolderOpen, Loader2, Pencil, Trash2 } from "lucide-react";
import { changedSessionName, formatSessionDate } from "../core/session-display";
import type { SidebarSession } from "./project-session-sidebar";

export function titleForSession(session: SidebarSession): string {
  return session.name?.trim() || session.firstMessage?.trim() || "New session";
}

type Props = {
  session: SidebarSession; active: boolean; disabled: boolean; actionsDisabled: boolean; working?: boolean; loading?: boolean;
  depth: number; hasChildren: boolean; collapsed: boolean; onToggle: () => void;
  onOpen: () => void; onRename?: (name: string) => void; onReveal?: () => void; onDelete?: () => void;
};
export function SessionSidebarRow({session, active, disabled, actionsDisabled, working = false, loading = false, depth, hasChildren, collapsed, onToggle, onOpen, onRename, onReveal, onDelete}: Props) {
  const title = titleForSession(session);
  const [menu, setMenu] = useState<{left: number; top: number} | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);
  const actionsAvailable = Boolean(onRename || onReveal || onDelete);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const outside = (e: PointerEvent) => {
      if (!popup.current?.contains(e.target as Node) && !trigger.current?.contains(e.target as Node)) close();
    };
    const key = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); close(); trigger.current?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    popup.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
    return () => {
      document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", key);
      window.removeEventListener("resize", close); window.removeEventListener("scroll", close, true);
    };
  }, [menu]);
  useEffect(() => { if (editing) { input.current?.focus(); input.current?.select(); } }, [editing]);
  useEffect(() => { if (actionsDisabled) { setMenu(null); setEditing(false); } }, [actionsDisabled]);
  const finishRename = () => {
    const name = changedSessionName(draft, title, cancelled.current, actionsDisabled);
    setEditing(false);
    if (name !== null) onRename?.(name);
  };
  return <div className={`session-row-host${menu ? " menu-open" : ""}${editing ? " editing" : ""}${depth ? " nested" : ""}`} style={{"--session-depth": Math.min(depth, 4)} as CSSProperties}>
    {hasChildren && <button type="button" className="session-tree-toggle icon-button tiny" aria-expanded={!collapsed} aria-label={`${collapsed ? "Expand" : "Collapse"} forks of ${title}`} onClick={onToggle}>{collapsed ? <ChevronRight size={13}/> : <ChevronDown size={13}/>}</button>}
    {editing ? <div className={`session-row project-session-row session-rename-row${active ? " active" : ""}`}><input ref={input} aria-label="Conversation name" value={draft} onChange={e => setDraft(e.target.value)} onBlur={finishRename} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } else if (e.key === "Escape") { e.preventDefault(); cancelled.current = true; e.currentTarget.blur(); } }} /></div> : <>
      <button type="button" className={`session-row project-session-row${active ? " active" : ""}`} onClick={onOpen} disabled={disabled} title={title}>
        <span className="session-title">{title.length > 100 ? `${title.slice(0,99)}…` : title}</span>
        {working || loading ? <Loader2 size={14} className="session-working-spinner" role="img" aria-label={loading ? "Loading conversation" : "Pi working"}/> : <span className="session-date">{formatSessionDate(session.activityTimestamp ?? session.timestamp ?? session.modifiedAt)}</span>}
      </button>
      {actionsAvailable && <button ref={trigger} type="button" className="session-row-menu-trigger icon-button tiny" aria-label={`Actions for ${title}`} aria-expanded={Boolean(menu)} title="Conversation actions" disabled={actionsDisabled} onClick={() => {
        if (menu) { setMenu(null); return; }
        const rect = trigger.current!.getBoundingClientRect();
        setMenu({left: Math.max(4, Math.min(rect.right - 216, window.innerWidth - 220)), top: Math.max(4, Math.min(rect.bottom, window.innerHeight - 116))});
      }}><Ellipsis size={16}/></button>}
    </>}
    {menu && createPortal(<div ref={popup} className="session-actions-popup" style={{left:menu.left,top:menu.top}} aria-label="Conversation actions">
      <button type="button" disabled={!onRename} onClick={() => { setMenu(null); cancelled.current = false; setDraft(title); setEditing(true); }}><Pencil size={14}/>Rename</button>
      <button type="button" disabled={!onReveal} onClick={() => { setMenu(null); onReveal?.(); }}><FolderOpen size={14}/>Open folder</button>
      <button type="button" disabled={!onDelete || actionsDisabled} title={active ? "Delete conversation and start a new one" : "Delete conversation"} onClick={() => { setMenu(null); onDelete?.(); }}><Trash2 size={14}/>Delete</button>
    </div>, document.body)}
  </div>;
}
