/** Compact display only. Keep the original provider error for expanded details. */
export function retryErrorPreview(raw: string): string {
  const text = raw.trim();
  const status = /^(?:HTTP\s+)?([45]\d{2})(?=$|\s|:|\{)/i.exec(text);
  const body = status ? text.slice(status[0].length).replace(/^\s*:?\s*/, "") : text;
  let message = body;
  if (body.startsWith("{")) {
    try {
      const value = JSON.parse(body);
      const humanMessage = [value?.detail?.message, value?.error?.message, value?.message, value?.detail, value?.error]
        .find((entry): entry is string => typeof entry === "string" && entry.trim().length > 0);
      if (humanMessage) message = humanMessage;
    } catch {
      // Some providers return malformed JSON; show the original body instead.
    }
  }
  const preview = message.replace(/\s+/g, " ").trim() || (status ? "HTTP error" : "Provider error");
  return status ? `${preview}, ${status[1]}` : preview;
}
