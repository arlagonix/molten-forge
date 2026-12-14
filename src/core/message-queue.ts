/** Pi owns the queue; every queue_update is a complete snapshot. */
export type QueueDelivery = "steer" | "followUp";
export type PiQueue = { steering: string[]; followUp: string[] };
export const EMPTY_PI_QUEUE: PiQueue = { steering: [], followUp: [] };

export function normalizePiQueue(record: { steering?: unknown; followUp?: unknown }): PiQueue {
  const strings = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
  return { steering: strings(record.steering), followUp: strings(record.followUp) };
}

/** No streamingBehavior is needed (or desirable) when Pi is idle. */
export function sendBehavior(running: boolean, selected: QueueDelivery): QueueDelivery | undefined {
  return running ? selected : undefined;
}

/** An idle prompt is rendered optimistically, while queued messages must only
 * appear after Pi emits their user message_start. Consume exactly one echo for
 * each locally rendered idle prompt, even when Pi expands the prompt text.
 */
export function createPiUserMessageDelivery() {
  let awaitingInitialEcho = false;
  return {
    noteLocallyRenderedPrompt() { awaitingInitialEcho = true; },
    shouldAppendDeliveredMessage() {
      if (awaitingInitialEcho) {
        awaitingInitialEcho = false;
        return false;
      }
      return true;
    },
    noteAssistantStarted() { awaitingInitialEcho = false; },
    reset() { awaitingInitialEcho = false; },
  };
}

/** Never allow a tall draft to occupy most of a short chat window. */
export function textareaHeightLimit(paneHeight: number, lineHeight: number, topPadding: number, bottomPadding: number): number {
  const configuredMax = lineHeight * 11 + topPadding + bottomPadding;
  return Math.min(configuredMax, Math.max(lineHeight * 3 + topPadding + bottomPadding, Math.floor(paneHeight * 0.35)));
}


/** Measure the natural height without temporarily shrinking the live grid row.
 * Reading scrollHeight on a live textarea after setting height:auto can clamp
 * the transcript's scrollTop before we restore the editor's old height. Use a
 * hidden, out-of-flow copy in the same CSS context instead. Only commit a real
 * height change; same-line keystrokes must never touch the scroll controller.
 */
export function resizeComposerTextarea(textarea: HTMLTextAreaElement, onResize: (resize: () => void) => void): void {
  const parent = textarea.parentElement;
  if (!parent || textarea.getBoundingClientRect().width <= 0) return;
  const style = window.getComputedStyle(textarea);
  const paneHeight = textarea.closest<HTMLElement>(".chat-pane")?.clientHeight ?? window.innerHeight;
  const maxHeight = textareaHeightLimit(paneHeight, Number.parseFloat(style.lineHeight) || 24,
    Number.parseFloat(style.paddingTop) || 0, Number.parseFloat(style.paddingBottom) || 0);

  const measure = textarea.cloneNode(false) as HTMLTextAreaElement;
  measure.removeAttribute("autofocus");
  measure.removeAttribute("id");
  measure.removeAttribute("name");
  measure.tabIndex = -1;
  measure.setAttribute("aria-hidden", "true");
  measure.value = textarea.value;
  Object.assign(measure.style, {
    position: "fixed", top: "0", left: "0", width: style.width,
    height: "auto", maxHeight: "none", flex: "none",
    visibility: "hidden", pointerEvents: "none", overflowY: "hidden",
  });
  let height: number;
  parent.appendChild(measure);
  try {
    height = Math.floor(Math.min(measure.scrollHeight, maxHeight));
  } finally {
    measure.remove();
  }
  const nextHeight = `${height}px`;
  if (textarea.style.height === nextHeight) return;
  onResize(() => { textarea.style.height = nextHeight; });
}
