import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronsUp, EyeOff, Folder, FolderOpen, Loader2, Plus, X } from "lucide-react";
import { HoverMarqueeText } from "./hover-marquee-text";
import { buildSessionForest, sessionPathKey, type SessionTreeNode } from "../core/session-tree";
import { SessionSidebarRow } from "./session-sidebar-row";
import { projectNameFromPath } from "../core/recent-projects";
import {
  PROJECT_BATCH_SIZE, SESSION_BATCH_SIZE, filterReachableProjects, nextVisibleProjectCount, nextVisibleSessionCount,
  orderedProjectPaths, projectKeyForSidebar, sortSessionsByActivity, visibleProjectPaths,
  type ProjectSummary,
} from "../core/project-sidebar";

export type SidebarSession = {
  path: string;
  parentSessionPath?: string | null;
  id: string;
  name?: string | null;
  firstMessage?: string | null;
  timestamp?: string | null;
  activityTimestamp?: string | null;
  modifiedAt: number;
};

type Props = {
  cwd: string;
  recentProjects: readonly string[];
  projects: readonly ProjectSummary[];
  sessions: readonly SidebarSession[];
  sessionsLoading: boolean;
  sessionsError: boolean;
  missingProjectPath?: string | null;
  activeSessionPath: string | null;
  runtimeProject?: string;
  workingSessionPath?: string | null;
  loadingSessionPath?: string | null;
  pendingRuntimeTitle?: string | null;
  runtimeBusy?: boolean;
  viewingRuntime?: boolean;
  onReturnToRuntime?: () => void;
  disabled: boolean;
  newSessionBusy: boolean;
  onOpenSession: (session: SidebarSession) => void;
  onActivateProject: (project: string) => void;
  onNewSessionInProject: (project: string) => void;
  onOpenInExplorer: (project: string) => void;
  viewMode?: "threaded" | "flat";
  incognito?: boolean;
  onNewIncognito?: (project: string) => void;
  onCloseIncognito?: () => void;
  onRenameSession?: (session: SidebarSession, name: string) => void;
  onRevealSession?: (session: SidebarSession) => void;
  onDeleteSession?: (session: SidebarSession) => void;
};

export function ProjectSessionSidebar({
  cwd, recentProjects, projects, sessions, sessionsLoading, sessionsError, missingProjectPath, activeSessionPath,
  disabled, newSessionBusy, onOpenSession, onActivateProject, onNewSessionInProject, onOpenInExplorer,
  runtimeProject = cwd, workingSessionPath = null, loadingSessionPath = null, pendingRuntimeTitle = null, runtimeBusy = false, viewingRuntime = true, onReturnToRuntime,
  viewMode = "threaded", incognito = false, onNewIncognito, onCloseIncognito, onRenameSession, onRevealSession, onDeleteSession,
}: Props) {
  const activeKey = projectKeyForSidebar(cwd);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [visibleProjects, setVisibleProjects] = useState(PROJECT_BATCH_SIZE);
  const [leaving, setLeaving] = useState<{ key: string; sessions: SidebarSession[] } | null>(null);
  // New projects open only after their complete session list is ready.
  // Deferring the class change by one frame gives CSS a real 0 -> 1fr
  // transition instead of instantly displaying an already-expanded list.
  const [openedKey, setOpenedKey] = useState(activeKey && !sessionsLoading ? activeKey : "");
  const previous = useRef({ key: activeKey, sessions: [...sessions] });
  const viewport = useRef<HTMLElement>(null);
  const activeChildrenRef = useRef<HTMLDivElement | null>(null);
  const pendingBatchAnimationRef = useRef<{ key: string; from: number } | null>(null);
  const batchAnimationRef = useRef<Animation | null>(null);

  const changeVisibleSessionCount = (key: string, current: number, total: number, direction: "more" | "less" | "reset") => {
    const next = nextVisibleSessionCount(current, total, direction);
    if (next === current) return;
    // Record geometry before React changes the children. The animation is
    // intentionally restricted to explicit Show more / Show less clicks.
    const container = activeChildrenRef.current;
    if (container) pendingBatchAnimationRef.current = { key, from: container.getBoundingClientRect().height };
    setCounts((all) => ({ ...all, [key]: next }));
  };

  useLayoutEffect(() => {
    const pending = pendingBatchAnimationRef.current;
    if (!pending) return;
    pendingBatchAnimationRef.current = null;
    const container = activeChildrenRef.current;
    if (pending.key !== activeKey || !container || sessionsLoading || sessionsError) return;
    batchAnimationRef.current?.cancel();
    const to = container.scrollHeight;
    if (Math.abs(to - pending.from) < 1 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    container.style.overflow = "hidden";
    const animation = container.animate(
      [{ height: `${pending.from}px` }, { height: `${to}px` }],
      { duration: 240, easing: "cubic-bezier(.2,.7,.2,1)" },
    );
    batchAnimationRef.current = animation;
    const cleanup = () => {
      if (batchAnimationRef.current !== animation) return;
      container.style.overflow = "";
      batchAnimationRef.current = null;
    };
    animation.addEventListener("finish", cleanup, { once: true });
    animation.addEventListener("cancel", cleanup, { once: true });
  }, [counts, activeKey, sessionsLoading, sessionsError]);

  useEffect(() => () => { batchAnimationRef.current?.cancel(); }, []);

  useEffect(() => {
    const old = previous.current;
    if (old.key && old.key !== activeKey) {
      setLeaving({ key: old.key, sessions: old.sessions });
      const timer = window.setTimeout(() => setLeaving(null), 270);
      previous.current = { key: activeKey, sessions: [...sessions] };
      return () => window.clearTimeout(timer);
    }
    previous.current = { key: activeKey, sessions: [...sessions] };
  }, [activeKey]);
  useEffect(() => {
    if (previous.current.key === activeKey && !sessionsLoading) {
      previous.current.sessions = [...sessions];
    }
  }, [activeKey, sessions, sessionsLoading]);
  useEffect(() => {
    if (!activeKey || sessionsLoading || sessionsError || openedKey === activeKey) return;
    const frame = window.requestAnimationFrame(() => setOpenedKey(activeKey));
    return () => window.cancelAnimationFrame(frame);
  }, [activeKey, sessionsError, sessionsLoading, openedKey]);

  // Recent openings are newest-first. Keep the current project at the top even
  // before its first session; historical Pi projects follow persisted recents.
  const paths = useMemo(() => orderedProjectPaths(cwd, [
    runtimeProject, ...recentProjects, ...projects.map((entry) => entry.cwd),
  ]), [cwd, runtimeProject, recentProjects, projects]);
  // Projects whose folder is gone cannot host a session, so they are not listed.
  const listedPaths = useMemo(() => filterReachableProjects(paths, projects, cwd), [paths, projects, cwd]);
  const visiblePaths = useMemo(
    () => visibleProjectPaths(listedPaths, visibleProjects, cwd),
    [listedPaths, visibleProjects, cwd],
  );
  const remainingProjects = Math.max(0, listedPaths.length - visiblePaths.length);
  const canShowFewerProjects = visibleProjects > PROJECT_BATCH_SIZE;
  const sortedSessions = useMemo(() => sortSessionsByActivity(sessions), [sessions]);
  const forest = useMemo(() => buildSessionForest(sortedSessions), [sortedSessions]);
  // Reveal ancestors when a different session is selected or its ancestry
  // becomes available, not on every session-list refresh.
  const activeAncestorKey = useMemo(() => {
    if (!activeSessionPath) return "";
    const byPath = new Map(sessions.map(session => [sessionPathKey(session.path), session]));
    const ancestors = new Set<string>();
    let parent = byPath.get(sessionPathKey(activeSessionPath))?.parentSessionPath;
    while (parent && !ancestors.has(sessionPathKey(parent))) {
      const key = sessionPathKey(parent); ancestors.add(key); parent = byPath.get(key)?.parentSessionPath;
    }
    return JSON.stringify([...ancestors]);
  }, [activeSessionPath, sessions]);
  useEffect(() => {
    if (!activeAncestorKey) return;
    const ancestors: string[] = JSON.parse(activeAncestorKey);
    setCollapsed(old => {
      if (!ancestors.some(key => old.has(key))) return old;
      const next = new Set(old); ancestors.forEach(key => next.delete(key)); return next;
    });
  }, [activeSessionPath, activeAncestorKey]);
  // On the first render after cwd changes the effect that stores `leaving`
  // hasn't run yet. Read the last committed project's rows synchronously,
  // otherwise the outgoing list vanishes before its collapse can animate.
  const departing = previous.current.key && previous.current.key !== activeKey
    ? previous.current : leaving;

  return (
    <nav className="session-list project-session-list" aria-label="Projects and Pi sessions" ref={viewport}>
      {visiblePaths.map((project) => {
        const key = projectKeyForSidebar(project);
        const current = key === activeKey;
        const runtimeProjectRow = key === projectKeyForSidebar(runtimeProject);
        const missing = missingProjectPath ? key === projectKeyForSidebar(missingProjectPath) : false;
        const outgoing = !current && departing?.key === key;
        const expanded = current && openedKey === activeKey;
        const showPendingRuntime = current && runtimeProjectRow && !incognito && Boolean(pendingRuntimeTitle);
        const list = current ? sortedSessions : outgoing ? departing.sessions : [];
        const nodes: SessionTreeNode<SidebarSession>[] = viewMode === "threaded"
          ? (current ? forest : buildSessionForest(list))
          : list.map(session => ({session, children: [], activity: 0}));
        const count = counts[key] ?? SESSION_BATCH_SIZE;
        const visible = nodes.slice(0, count);
        const remaining = Math.max(0, nodes.length - visible.length);
        const canShowLess = count > SESSION_BATCH_SIZE && visible.length > SESSION_BATCH_SIZE;
        // One status decision for both the already-open list and the initial
        // collapsed/loading transition. A failed refresh must never show stale rows.
        const sessionStatus = !current ? null : sessionsLoading ? (
          <div className="project-session-loading" role="status">Loading sessions…</div>
        ) : sessionsError ? (
          <div className="project-session-loading" role="alert">Could not load sessions</div>
        ) : null;
        return (
          <section className="project-session-group" key={key} aria-label={projectNameFromPath(project)}>
            <div className={`project-session-heading ${current ? "current" : ""} ${missing ? "missing" : ""}${onNewIncognito ? " has-incognito" : ""}`}>
              <button
                type="button"
                className="project-session-activate"
                title={project}
                aria-current={current ? "true" : undefined}
                aria-expanded={current}
                disabled={current || disabled}
                onClick={() => onActivateProject(project)}
              >
                <Folder size={15} className="project-session-folder" aria-hidden="true" />
                <HoverMarqueeText text={projectNameFromPath(project)} className="project-session-name" motion="reveal" />
              </button>
              <button
                type="button" className="project-session-explorer icon-button tiny"
                title={`Open ${projectNameFromPath(project)} in Explorer`}
                aria-label={`Open ${projectNameFromPath(project)} in Explorer`}
                onClick={() => onOpenInExplorer(project)}
              ><FolderOpen size={15} /></button>
              {onNewIncognito && <button type="button" className="project-session-incognito icon-button tiny"
                title={`New incognito session in ${projectNameFromPath(project)}`}
                aria-label={`New incognito session in ${projectNameFromPath(project)}`}
                disabled={disabled || newSessionBusy}
                onClick={() => onNewIncognito(project)}><EyeOff size={15} /></button>}
              <button
                type="button" className="project-session-new icon-button tiny"
                title={`New session in ${projectNameFromPath(project)}`}
                aria-label={`New session in ${projectNameFromPath(project)}`}
                disabled={disabled || newSessionBusy}
                onClick={() => onNewSessionInProject(project)}
              ><Plus size={15} /></button>
              {runtimeProjectRow && (runtimeBusy ? <Loader2 className="project-working-spinner session-working-spinner" size={13} role="img" aria-label="Pi working in this project"/> : <span className="project-session-current-indicator" title="Active Pi project" />)}
            </div>
            {missing && !current && (
              <div className="project-session-missing" role="status" title={project}>
                Folder not found — use Open Folder above.
              </div>
            )}
            {!expanded && sessionStatus}
            <div className={`project-session-animated ${expanded ? "expanded" : ""} ${outgoing ? "leaving" : ""}`}>
              <div className="project-session-animated-inner">
                <div className="project-session-children" ref={current ? activeChildrenRef : undefined}>
                  {current && incognito && <div className={`session-row project-session-row${viewingRuntime ? " active" : ""} incognito-session-row`} aria-current={viewingRuntime ? "true" : undefined}>
                    <EyeOff size={14} aria-hidden="true"/>{viewingRuntime ? <span className="session-title">Incognito session</span> : <button type="button" className="session-title incognito-return-button" onClick={onReturnToRuntime}>Incognito session</button>}{runtimeBusy && <Loader2 size={13} className="session-working-spinner" role="img" aria-label="Pi working"/>}
                    <button type="button" className="icon-button tiny" title="Close incognito session" aria-label="Close incognito session" disabled={disabled || newSessionBusy} onClick={onCloseIncognito}><X size={14}/></button>
                  </div>}
                  {showPendingRuntime && <div className="session-row-host">
                    <button type="button" className={`session-row project-session-row${viewingRuntime ? " active" : ""}`} aria-current={viewingRuntime ? "true" : undefined} disabled={disabled} title={pendingRuntimeTitle ?? undefined} onClick={onReturnToRuntime}>
                      <span className="session-title">{pendingRuntimeTitle && pendingRuntimeTitle.length > 100 ? `${pendingRuntimeTitle.slice(0, 99)}…` : pendingRuntimeTitle}</span>
                      {runtimeBusy && <Loader2 size={14} className="session-working-spinner" role="img" aria-label="Pi working"/>}
                    </button>
                  </div>}
                  {expanded && sessionStatus}
                  {current && !sessionsLoading && !sessionsError && list.length === 0 && !incognito && !showPendingRuntime && <div className="sidebar-empty">No saved conversations</div>}
                  {(!current || (!sessionsLoading && !sessionsError)) && (() => {
                    const rows: {node: SessionTreeNode<SidebarSession>; depth: number}[] = [];
                    const visit = (node: SessionTreeNode<SidebarSession>, depth: number) => {
                      rows.push({node, depth});
                      if (!collapsed.has(sessionPathKey(node.session.path))) node.children.forEach(child => visit(child, depth + 1));
                    };
                    visible.forEach(node => visit(node, 0));
                    return rows.map(({node, depth}) => {
                      const session = node.session;
                      const pathKey = sessionPathKey(session.path);
                      const loading = loadingSessionPath !== null && pathKey === sessionPathKey(loadingSessionPath);
                      return <SessionSidebarRow key={session.path} session={session} depth={depth}
                        active={current && activeSessionPath !== null && sessionPathKey(session.path) === sessionPathKey(activeSessionPath)} disabled={disabled || !current}
                        working={workingSessionPath !== null && pathKey === sessionPathKey(workingSessionPath)}
                        loading={loading}
                        actionsDisabled={disabled || !current || newSessionBusy || loading}
                        hasChildren={node.children.length > 0} collapsed={collapsed.has(pathKey)}
                        onToggle={() => setCollapsed(old => { const next = new Set(old); if (next.has(pathKey)) next.delete(pathKey); else next.add(pathKey); return next; })}
                        onOpen={() => onOpenSession(session)}
                        onRename={onRenameSession ? name => onRenameSession(session, name) : undefined}
                        onReveal={onRevealSession ? () => onRevealSession(session) : undefined}
                        onDelete={onDeleteSession ? () => onDeleteSession(session) : undefined} />;
                    });
                  })()}
                  {current && !sessionsLoading && !sessionsError && (remaining > 0 || canShowLess) && (
                    <div className="project-session-pagination">
                      {remaining > 0 && <button type="button" className="project-session-show-more" onClick={() => changeVisibleSessionCount(key, count, nodes.length, "more")}>
                        Show {SESSION_BATCH_SIZE} more ({remaining})
                      </button>}
                      {canShowLess && <span className="project-session-less-actions">
                        <button type="button" className="icon-button tiny" title="Reset to first five conversations" aria-label="Reset to first five conversations" onClick={() => changeVisibleSessionCount(key, count, nodes.length, "reset")}><ChevronsUp size={15}/></button>
                        <button type="button" className="project-session-show-more" onClick={() => changeVisibleSessionCount(key, count, nodes.length, "less")}>Show less</button>
                      </span>}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        );
      })}
      {(remainingProjects > 0 || canShowFewerProjects) && (
        <div className="project-session-pagination">
          {remainingProjects > 0 && (
            <button
              type="button"
              className="project-session-show-more"
              onClick={() => setVisibleProjects(
                (count) => nextVisibleProjectCount(count, listedPaths.length, "more"),
              )}
            >
              Show {PROJECT_BATCH_SIZE} more ({remainingProjects})
            </button>
          )}
          {canShowFewerProjects && (
            <button
              type="button"
              className="project-session-show-more"
              onClick={() => setVisibleProjects(
                (count) => nextVisibleProjectCount(count, listedPaths.length, "less"),
              )}
            >
              Show less
            </button>
          )}
        </div>
      )}
    </nav>
  );
}
