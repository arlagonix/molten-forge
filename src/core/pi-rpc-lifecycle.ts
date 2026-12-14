export type PiRuntimeSnapshot = {
  busy: boolean;
  isStreaming: boolean;
  isCompacting: boolean;
  pendingMessageCount: number;
};

export type ExtensionWidget = {
  key: string;
  placement: "aboveEditor" | "belowEditor";
  lines: string[];
};

export type ExtensionWidgetUpdate = Omit<ExtensionWidget, "lines"> & { lines: string[] | null };

// Pi's terminal theme can add ANSI formatting even when an extension emits
// a plain-text RPC status/widget. Do not interpret terminal escape sequences
// as HTML, or expose the escape codes in the browser.
export function extensionUiPlainText(text: string): string {
  return text
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "")
    .replace(/(?:\x1b\[|\x9b)[0-?]*[ -/]*[@-~]/g, "")
    .replace(/[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f-\x9f]/g, "");
}

function validExtensionKey(key: unknown): key is string {
  return typeof key === "string" && key.trim().length > 0;
}

function removeExtensionKey<T>(current: Record<string, T>, key: string): Record<string, T> {
  if (!Object.hasOwn(current, key)) return current;
  const next = { ...current };
  delete next[key];
  return next;
}

export function applyExtensionStatus(current: Record<string, string>, record: unknown): Record<string, string> {
  if (!record || typeof record !== "object") return current;
  const { statusKey: key, statusText: text } = record as Record<string, unknown>;
  if (!validExtensionKey(key)) return current;
  if (text == null || text === "") return removeExtensionKey(current, key);
  if (typeof text !== "string") return current;
  const plain = extensionUiPlainText(text);
  if (!plain.trim()) return removeExtensionKey(current, key);
  if (Object.hasOwn(current, key) && current[key] === plain) return current;
  // Computed property keys remain own data properties (including __proto__).
  return { ...current, [key]: plain };
}

export function applyExtensionWidget(current: Record<string, ExtensionWidget>, update: ExtensionWidgetUpdate): Record<string, ExtensionWidget> {
  if (update.lines === null || !update.lines.length) return removeExtensionKey(current, update.key);
  const previous = Object.hasOwn(current, update.key) ? current[update.key] : undefined;
  if (previous?.placement === update.placement && previous.lines.length === update.lines.length
    && previous.lines.every((line, index) => line === update.lines![index])) return current;
  return { ...current, [update.key]: { key: update.key, placement: update.placement, lines: update.lines } };
}

export type ExtensionContentBlock =
  | { type: "text"; text: string }
  | { type: "image"; mimeType: string; data: string };

const INLINE_IMAGE_MIME = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/bmp", "image/avif"]);

function extensionContentBlocks(content: unknown): ExtensionContentBlock[] {
  if (!Array.isArray(content)) return [];
  const blocks: ExtensionContentBlock[] = [];
  for (const part of content) {
    if (!part || typeof part !== "object") continue;
    if (part.type === "text" && typeof part.text === "string") blocks.push({ type: "text", text: part.text });
    else if (part.type === "image" && typeof part.mimeType === "string" && INLINE_IMAGE_MIME.has(part.mimeType)
      && typeof part.data === "string" && part.data.length > 0 && part.data.length % 4 === 0
      && /^[A-Za-z0-9+/]+={0,2}$/.test(part.data)) {
      blocks.push({ type: "image", mimeType: part.mimeType, data: part.data });
    }
  }
  return blocks;
}

/** Use the same display contract for live message_end and restored history.
 * Internal extension context must never become a visible chat message. */
export function visibleExtensionMessage(message: unknown): { kind: "system"; title: string; text: string; extensionMessage: true; entryId?: string; timestamp?: string | number; extensionContent?: ExtensionContentBlock[]; extensionDetails?: unknown } | null {
  if (!message || typeof message !== "object") return null;
  const value = message as Record<string, unknown>;
  if (value.role !== "custom" || value.display !== true) return null;
  const content = value.content;
  const blocks = extensionContentBlocks(content);
  const text = typeof content === "string" ? content : blocks.flatMap(part => part.type === "text" ? [part.text] : []).join("\n");
  const hasImages = blocks.some(part => part.type === "image");
  const hasDetails = value.details !== undefined && value.details !== null;
  if (!text.trim() && !hasImages && !hasDetails) return null;
  return {
    kind: "system",
    title: typeof value.customType === "string" && value.customType.trim() ? value.customType : "Extension",
    text,
    extensionMessage: true,
    ...(hasImages ? { extensionContent: blocks } : {}),
    ...(hasDetails ? { extensionDetails: value.details } : {}),
    ...(typeof value.__mfEntryId === "string" && value.__mfEntryId ? { entryId: value.__mfEntryId } : {}),
    ...(typeof value.timestamp === "number" || typeof value.timestamp === "string" ? { timestamp: value.timestamp } : {}),
  };
}

export function piRuntimeSnapshot(data: unknown): PiRuntimeSnapshot {
  if (!data || typeof data !== "object") {
    return { busy: false, isStreaming: false, isCompacting: false, pendingMessageCount: 0 };
  }
  const record = data as Record<string, unknown>;
  const rawPending = typeof record.pendingMessageCount === "number"
    ? record.pendingMessageCount
    : Number(record.pendingMessageCount ?? 0);
  const pendingMessageCount = Number.isFinite(rawPending) ? Math.max(0, rawPending) : 0;
  const isStreaming = record.isStreaming === true;
  const isCompacting = record.isCompacting === true;
  return {
    busy: isStreaming || isCompacting || pendingMessageCount > 0,
    isStreaming,
    isCompacting,
    pendingMessageCount,
  };
}

export function extensionUiBlocksAgent(method: unknown): boolean {
  return method === "select" || method === "confirm" || method === "input" || method === "editor";
}

export function normalizeExtensionWidget(record: unknown): ExtensionWidgetUpdate | null {
  if (!record || typeof record !== "object") return null;
  const value = record as Record<string, unknown>;
  const key = value.widgetKey;
  if (!validExtensionKey(key)) return null;
  const placement = value.widgetPlacement === "belowEditor" ? "belowEditor" : "aboveEditor";
  if (value.widgetLines == null) return { key, placement, lines: null };
  if (!Array.isArray(value.widgetLines) || !value.widgetLines.every(line => typeof line === "string")) return null;
  return {
    key,
    placement,
    lines: value.widgetLines.map(extensionUiPlainText),
  };
}
