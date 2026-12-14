import { sessionPathKey } from "./session-tree";

type RuntimeSession = { path: string | null; id?: string | null };
type SavedSession = { path: string; id?: string | null };

/** A saved file identifies the runtime independently of the displayed project. */
export function isRuntimeSession(runtime: RuntimeSession, target: SavedSession): boolean {
  return Boolean((runtime.path && sessionPathKey(runtime.path) === sessionPathKey(target.path))
    || (runtime.id && target.id && runtime.id === target.id));
}

/** Only an idle runtime may be switched. Viewing saved history never owns Pi. */
export function conversationNavigation(runtime: RuntimeSession & { cwd: string; busy: boolean }, target: SavedSession & { cwd: string }): "return" | "preview" | "activate" {
  if (isRuntimeSession(runtime, target)) return "return";
  return runtime.busy ? "preview" : "activate";
}

/** Pi may keep the first prompt in memory until its first assistant message. */
export function pendingRuntimeTitle(input: { connected: boolean; incognito: boolean; saved: boolean; busy: boolean; name?: string | null; firstMessage?: string | null }): string | null {
  const firstMessage = input.firstMessage?.trim();
  if (!input.connected || input.incognito || input.saved || (!input.busy && !firstMessage)) return null;
  return input.name?.trim() || firstMessage || "New session";
}
