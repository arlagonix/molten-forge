import { isRuntimeSession } from "./background-session-browser";
import { piRuntimeSnapshot } from "./pi-rpc-lifecycle";

type SessionIdentity = { path: string; id?: string | null };
type DeletionOperations = {
  getState: () => Promise<unknown>;
  createFreshSession: () => Promise<boolean>;
  remove: (activeSessionPath: string | null) => Promise<void>;
};

function idleSession(data: unknown): { path: string | null; id: string | null } {
  if (!data || typeof data !== "object") throw new Error("Pi state is unavailable.");
  const state = data as Record<string, unknown>;
  if (piRuntimeSnapshot(state).busy) throw new Error("Pi is not idle.");
  const path = typeof state.sessionFile === "string" && state.sessionFile ? state.sessionFile : null;
  const id = typeof state.sessionId === "string" && state.sessionId ? state.sessionId : null;
  if (!path && !id) throw new Error("Could not verify the active Pi session.");
  return { path, id };
}

/** Never remove a session until Pi has acknowledged leaving it and is idle. */
export async function deleteIdleSession(target: SessionIdentity, ops: DeletionOperations): Promise<boolean> {
  let runtime = idleSession(await ops.getState());
  if (isRuntimeSession(runtime, target)) {
    if (!await ops.createFreshSession()) return false;
    runtime = idleSession(await ops.getState());
    if (isRuntimeSession(runtime, target)) throw new Error("Pi did not leave the selected session.");
  }
  await ops.remove(runtime.path);
  return true;
}
