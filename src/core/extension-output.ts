import type { TranscriptItem } from "./chat-logic";
import { extensionUiPlainText } from "./pi-rpc-lifecycle";

/** Present extension content as JSON in the ordinary tool-output viewer.
 * Keep internal details out of the UI. Image data is displayed by the existing
 * thumbnail renderer, not duplicated as potentially enormous base64 strings. */
export function extensionOutputJson(item: Pick<TranscriptItem, "title" | "text" | "extensionContent">): string {
  const content = item.extensionContent
    ? item.extensionContent.map(part => part.type === "text"
      ? { type: "text", text: extensionUiPlainText(part.text) }
      : { type: "image", mimeType: part.mimeType })
    : extensionUiPlainText(item.text);
  return JSON.stringify({ customType: item.title || "Extension", content }, null, 2);
}
