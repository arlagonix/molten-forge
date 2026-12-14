/** One-tab, reload-only UI recovery. Never use this to override Pi session data. */
export const RELOAD_VIEWPORT_KEY = "molten-forge-reload-viewport-v1";
export const RELOAD_DRAFT_KEY = "molten-forge-reload-draft-v1";
export const SESSION_VIEWPORTS_KEY = "molten-forge-session-viewports-v1";
const MAX_AGE_MS = 15 * 60 * 1000;
const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_SAVED_SESSIONS = 40;

export type ViewportAnchor = {
  messageId: string;
  elementPath: number[];
  viewportOffset: number;
};

export type ReloadViewport = {
  cwd: string;
  session: string | null;
  scrollTop: number;
  atBottom: boolean;
  anchor?: ViewportAnchor | null;
  savedAt: number;
};

type ReloadDraft = {
  cwd: string;
  session: string | null;
  value: string;
  savedAt: number;
};

type ReadWriteStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function readSnapshot<T extends { cwd: string; savedAt: number }>(storage: ReadWriteStorage, key: string): T | null {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const record = JSON.parse(raw);
    if (!record || typeof record.cwd !== "string" || !record.cwd.trim() ||
      !Number.isFinite(record.savedAt) || Date.now() - record.savedAt > MAX_AGE_MS || record.savedAt > Date.now()) {
      storage.removeItem(key);
      return null;
    }
    return record as T;
  } catch { return null; }
}

function validAnchor(anchor: unknown): anchor is ViewportAnchor {
  if (!anchor || typeof anchor !== "object") return false;
  const value = anchor as Partial<ViewportAnchor>;
  return typeof value.messageId === "string" && value.messageId.length > 0 && value.messageId.length < 512 &&
    Array.isArray(value.elementPath) && value.elementPath.length <= 32 &&
    value.elementPath.every((part) => Number.isSafeInteger(part) && part >= 0) &&
    typeof value.viewportOffset === "number" && Number.isFinite(value.viewportOffset) && Math.abs(value.viewportOffset) <= 1_000_000;
}

function validViewport(value: unknown, maxAge = MAX_AGE_MS): value is ReloadViewport {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<ReloadViewport>;
  return typeof state.cwd === "string" && !!state.cwd.trim() &&
    (state.session === null || typeof state.session === "string") &&
    typeof state.scrollTop === "number" && Number.isFinite(state.scrollTop) && state.scrollTop >= 0 &&
    typeof state.atBottom === "boolean" &&
    typeof state.savedAt === "number" && Number.isFinite(state.savedAt) &&
    Date.now() - state.savedAt <= maxAge && state.savedAt <= Date.now() &&
    (state.anchor == null || validAnchor(state.anchor));
}

function makeViewport(state: Omit<ReloadViewport, "savedAt">): ReloadViewport {
  return { ...state, anchor: state.anchor && validAnchor(state.anchor) ? state.anchor : null, savedAt: Date.now() };
}

export function persistReloadViewport(
  storage: ReadWriteStorage, state: Omit<ReloadViewport, "savedAt">,
): void {
  if (!state.cwd || !Number.isFinite(state.scrollTop) || state.scrollTop < 0) return;
  try { storage.setItem(RELOAD_VIEWPORT_KEY, JSON.stringify(makeViewport(state))); } catch {}
}

export function readReloadViewport(storage: ReadWriteStorage): ReloadViewport | null {
  const state = readSnapshot<ReloadViewport>(storage, RELOAD_VIEWPORT_KEY);
  if (!validViewport(state)) return null;
  return state;
}

export function clearReloadViewport(storage: ReadWriteStorage): void {
  try { storage.removeItem(RELOAD_VIEWPORT_KEY); } catch {}
}

/** Session-scoped positions survive chat switches and Ctrl+R but not new tabs. */
function savedSessionKey(cwd: string, session: string | null): string {
  return JSON.stringify([cwd, session]);
}

function readSessionMap(storage: ReadWriteStorage): Record<string, ReloadViewport> {
  try {
    const raw = storage.getItem(SESSION_VIEWPORTS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, value]) => validViewport(value, SESSION_MAX_AGE_MS))) as Record<string, ReloadViewport>;
  } catch { return {}; }
}

export function persistSessionViewport(storage: ReadWriteStorage, state: Omit<ReloadViewport, "savedAt">): void {
  if (!state.cwd || !Number.isFinite(state.scrollTop) || state.scrollTop < 0) return;
  try {
    const saved = readSessionMap(storage);
    saved[savedSessionKey(state.cwd, state.session)] = makeViewport(state);
    const recent = Object.entries(saved).sort((a, b) => b[1].savedAt - a[1].savedAt).slice(0, MAX_SAVED_SESSIONS);
    storage.setItem(SESSION_VIEWPORTS_KEY, JSON.stringify(Object.fromEntries(recent)));
  } catch {}
}

export function readSessionViewport(storage: ReadWriteStorage, cwd: string, session: string | null): ReloadViewport | null {
  const found = readSessionMap(storage)[savedSessionKey(cwd, session)];
  return validViewport(found, SESSION_MAX_AGE_MS) ? found : null;
}

export function persistReloadDraft(
  storage: ReadWriteStorage, state: Omit<ReloadDraft, "savedAt">,
): void {
  if (!state.cwd) return;
  try { storage.setItem(RELOAD_DRAFT_KEY, JSON.stringify({ ...state, savedAt: Date.now() })); } catch {}
}

export function takeReloadDraft(storage: ReadWriteStorage, cwd: string, session: string | null): string {
  const state = readSnapshot<ReloadDraft>(storage, RELOAD_DRAFT_KEY);
  if (!state || state.cwd !== cwd || typeof state.value !== "string" ||
    (session && state.session && state.session !== session)) return "";
  try { storage.removeItem(RELOAD_DRAFT_KEY); } catch {}
  return state.value;
}

export function reloadViewportApplies(state: ReloadViewport | null, cwd: string, session: string | null): boolean {
  return Boolean(state && state.cwd === cwd && state.session === session);
}
