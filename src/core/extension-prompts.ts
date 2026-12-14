import { extensionUiPlainText } from "./pi-rpc-lifecycle";

/** Pi's blocking extension UI requests have their own IDs, unlike ui_prompt_end. */
export type ExtensionPromptMethod = "select" | "confirm" | "input" | "editor";
export type ExtensionPrompt = {
  id: string;
  method: ExtensionPromptMethod;
  title?: string;
  message?: string;
  options?: string[];
  placeholder?: string;
  prefill?: string;
  expiresAt?: number;
  sending: boolean;
};
export type ExtensionPromptAnswer = { value: string } | { confirmed: boolean } | { cancelled: true };

export function parseExtensionPrompt(record: Record<string, unknown>, now = Date.now()): ExtensionPrompt | null {
  const { id, method } = record;
  if (typeof id !== "string" || !id || (method !== "select" && method !== "confirm" && method !== "input" && method !== "editor")) return null;
  if (method === "select" && (!Array.isArray(record.options) || !record.options.every(option => typeof option === "string"))) return null;
  const str = (key: string) => typeof record[key] === "string" ? record[key] as string : undefined;
  const timeout = typeof record.timeout === "number" && Number.isFinite(record.timeout) && record.timeout > 0 ? record.timeout : undefined;
  return { id, method, title: str("title"), message: str("message"), placeholder: str("placeholder"), prefill: str("prefill"),
    options: method === "select" ? record.options as string[] : undefined,
    expiresAt: timeout === undefined ? undefined : now + timeout, sending: false };
}

/** RPC select options are strings, not structured labels/descriptions. Split
 * the conventional spaced em dash only for presentation; keep the raw value
 * (including formatting) for the reply. */
export function extensionOptionDisplay(option: string): { label: string; description?: string } {
  const text = extensionUiPlainText(option);
  const separator = text.indexOf(" — ");
  if (separator < 0) return { label: text };
  const label = text.slice(0, separator).trim();
  const description = text.slice(separator + 3).trim();
  return label && description ? { label, description } : { label: text };
}

/** Synchronous ownership, so RPC records arriving during a native write cannot
 * be overwritten by an older React render or a completed write. */
export class ExtensionPromptQueue {
  private pending: ExtensionPrompt[] = [];
  private replied: ExtensionPrompt[] = [];
  get current(): ExtensionPrompt | null { return this.pending[0] ?? null; }
  get ids(): string[] { return this.pending.filter(prompt => !prompt.sending).map(prompt => prompt.id); }

  add(prompt: ExtensionPrompt): boolean {
    if (this.pending.some(item => item.id === prompt.id) || this.replied.some(item => item.id === prompt.id)) return false;
    this.pending.push(prompt);
    return true;
  }

  beginReply(id: string): ExtensionPrompt | null {
    const index = this.pending.findIndex(prompt => prompt.id === id && !prompt.sending);
    if (index < 0) return null;
    const prompt = { ...this.pending[index], sending: true };
    this.pending[index] = prompt;
    this.replied.push(prompt);
    return prompt;
  }

  finishReply(prompt: ExtensionPrompt, success: boolean) {
    // Use object identity as well as ID; a process reset invalidates old writes.
    const index = this.pending.indexOf(prompt);
    if (index < 0) return;
    if (success) this.pending.splice(index, 1);
    else {
      this.pending[index] = { ...prompt, sending: false };
      this.replied = this.replied.filter(item => item !== prompt);
    }
  }

  end(record: Record<string, unknown>) {
    // Pi's lifecycle event can arrive after another request. It carries kind
    // and title, not the request ID. Consume matching already-answered prompts
    // before touching a still-unanswered prompt. Ignore unrelated custom UI.
    const matches = (prompt: ExtensionPrompt) => prompt.method === record.kind && (prompt.title || undefined) === (record.title || undefined);
    const answered = this.replied.findIndex(matches);
    if (answered >= 0) {
      const [prompt] = this.replied.splice(answered, 1);
      this.pending = this.pending.filter(item => item !== prompt);
      return;
    }
    const index = this.pending.findIndex(matches);
    if (index >= 0) this.pending.splice(index, 1);
  }

  expire(now = Date.now()) {
    this.pending = this.pending.filter(prompt => {
      if (prompt.expiresAt === undefined || prompt.expiresAt > now) return true;
      // A delayed end event for this expired request must not clear its successor.
      if (!this.replied.some(item => item.id === prompt.id)) this.replied.push(prompt);
      return false;
    });
  }

  clear() { this.pending = []; this.replied = []; }
}
