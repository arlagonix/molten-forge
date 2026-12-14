import { sessionActivityTime } from "./project-sidebar";
import { activeSessionBranch, historyRecordsFromSessionEntries, type SessionEntryLike } from "./session-history";
import { unmatchedToolCallIds } from "./interruption-lifecycle";

export type SessionTreeRecord = { path: string; parentSessionPath?: string | null; activityTimestamp?: string | null; timestamp?: string | null; modifiedAt?: number };
export type SessionTreeNode<T> = { session: T; children: SessionTreeNode<T>[]; activity: number };
export function sessionPathKey(path: string): string {
  const normalized = path.replace(/\\/g, "/");
  return /^[a-z]:\//i.test(normalized) || normalized.startsWith("//") ? normalized.toLowerCase() : normalized;
}
/** Orphans and corrupt/cyclic links are roots. Sort by newest descendant activity. */
export function buildSessionForest<T extends SessionTreeRecord>(sessions: readonly T[]): SessionTreeNode<T>[] {
  const nodes = new Map(sessions.map(session => [sessionPathKey(session.path), { session, children: [], activity: sessionActivityTime(session) } as SessionTreeNode<T>]));
  const roots: SessionTreeNode<T>[] = [];
  const parentKey = (node: SessionTreeNode<T>) => node.session.parentSessionPath ? sessionPathKey(node.session.parentSessionPath) : "";
  for (const [key, node] of nodes) {
    const parent = nodes.get(parentKey(node));
    const seen = new Set([key]);
    let ancestor = parent;
    let cyclic = false;
    while (ancestor) {
      const k = sessionPathKey(ancestor.session.path);
      if (seen.has(k)) { cyclic = true; break; }
      seen.add(k);
      ancestor = nodes.get(parentKey(ancestor));
    }
    if (parent && !cyclic) parent.children.push(node); else roots.push(node);
  }
  const compare = (a: SessionTreeNode<T>, b: SessionTreeNode<T>) => b.activity - a.activity || a.session.path.localeCompare(b.session.path);
  const update = (node: SessionTreeNode<T>) => {
    for (const child of node.children) { update(child); node.activity = Math.max(node.activity, child.activity); }
    node.children.sort(compare);
  };
  roots.forEach(update);
  return roots.sort(compare);
}
export type SessionBranchNavigation = { targets: string[]; index: number };
/** Navigation endpoints are actual Pi leaves, plus the currently selected point.
 * Never offer a dangling tool-call path or a user leaf that Pi would rewind past. */
export function sessionBranchNavigation(entries: unknown, leafId: unknown): SessionBranchNavigation | null {
  if (!Array.isArray(entries) || (leafId !== null && typeof leafId !== "string")) return null;
  const valid = entries.filter((entry): entry is SessionEntryLike & {id: string} => Boolean(entry && typeof entry === "object" && typeof entry.id === "string"));
  const parents = new Set(valid.map(entry => entry.parentId).filter(id => typeof id === "string"));
  const positions = new Map(valid.map((entry, index) => [entry.id, index]));
  // Renames/model changes can append metadata after a response. Deduplicate
  // leaves that have the same visible endpoint instead of counting fake replies.
  const alternatives = new Map<string, { target: string; order: number }>();
  for (const entry of valid) {
    const current = entry.id === leafId;
    if (!current && parents.has(entry.id)) continue;
    const branch = activeSessionBranch(valid, entry.id);
    if (!branch.length) continue;
    const visible = [...branch].reverse().find(node => ["message", "compaction", "branch_summary", "custom_message"].includes(String(node.type)));
    if (!visible || typeof visible.id !== "string") continue;
    if (!current) {
      // Pi's tree navigation rewinds before user/custom prompt entries. Do not
      // offer them as if they were completed assistant alternatives.
      if (entry.type === "custom_message" || visible.type === "custom_message" || (visible.type === "message" && (visible.message as {role?: string})?.role === "user")) continue;
      const records = historyRecordsFromSessionEntries(valid, entry.id);
      if (!records.some(record => (record as {role?: string})?.role === "assistant") || unmatchedToolCallIds(records).length) continue;
    }
    const previous = alternatives.get(visible.id);
    if (!previous || current || previous.target !== leafId) alternatives.set(visible.id, {target: entry.id, order: positions.get(visible.id) ?? 0});
  }
  const targets = [...alternatives.values()].sort((a,b) => a.order - b.order).map(item => item.target);
  const index = typeof leafId === "string" ? targets.indexOf(leafId) : -1;
  return targets.length > (index >= 0 ? 1 : 0) ? { targets, index } : null;
}
