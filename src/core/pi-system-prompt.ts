import type { CommandInfo } from "./chat-logic";

export const SYSTEM_PROMPT_COMMAND = "mf-system-prompt";
export const SYSTEM_PROMPT_STATUS_PREFIX = "mf-system-prompt:";

export function hasSystemPromptCommand(commands: readonly CommandInfo[]): boolean {
  return commands.some(command => command.name === SYSTEM_PROMPT_COMMAND && command.source === "extension"
    && /(?:^|[\\/])molten-forge-diff-extension-[^\\/]+\.js$/i.test(command.sourceInfo?.path ?? ""));
}

type PromptReply = { prompt: string } | { error: string };

export function parseSystemPromptReply(value: unknown): PromptReply {
  if (typeof value === "string") {
    try {
      const data = JSON.parse(value);
      if (typeof data?.prompt === "string") return { prompt: data.prompt };
      if (typeof data?.error === "string") return { error: data.error };
    } catch { /* malformed extension payload */ }
  }
  return { error: "Pi returned an invalid system prompt response." };
}

// The prompt acknowledgement can arrive before or after the extension's UI
// event. Wait for both, and discard unsolicited or late events.
export class SystemPromptRequests {
  private pending = new Map<string, (reply: PromptReply) => void>();

  capture(record: { method?: unknown; statusKey?: unknown; statusText?: unknown }): boolean {
    if (record.method !== "setStatus" || typeof record.statusKey !== "string" || !record.statusKey.startsWith(SYSTEM_PROMPT_STATUS_PREFIX)) return false;
    this.pending.get(record.statusKey)?.(parseSystemPromptReply(record.statusText));
    return true;
  }

  async request(id: string, send: (message: string) => Promise<{ success?: boolean; error?: unknown; data?: { disposition?: string } }>, timeoutMs = 10000): Promise<string> {
    const key = SYSTEM_PROMPT_STATUS_PREFIX + id;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reply = new Promise<PromptReply>(resolve => {
      this.pending.set(key, resolve);
      timer = setTimeout(() => resolve({ error: "Timed out waiting for Pi's system prompt." }), timeoutMs);
    });
    try {
      const [, result] = await Promise.all([
        send(`/${SYSTEM_PROMPT_COMMAND} ${id}`).then(response => {
          if (!response.success) throw new Error(String(response.error ?? "Pi rejected the system prompt command."));
          if (response.data?.disposition && response.data.disposition !== "handled") throw new Error("Pi did not handle the system prompt inspection as an extension command.");
        }),
        reply,
      ]);
      if ("error" in result) throw new Error(result.error);
      return result.prompt;
    } finally {
      clearTimeout(timer);
      this.pending.delete(key);
    }
  }

  cancelAll() {
    for (const resolve of this.pending.values()) resolve({ error: "Pi disconnected." });
    this.pending.clear();
  }
}
