import type { ReloadViewport, ViewportAnchor } from "./reload-state";
import { chatDistanceFromBottom, FORCED_SCROLL_SETTLE_FRAMES, keyboardMarksManualScroll, shouldResumeAutoFollow, stickyScrollTarget } from "./chat-autoscroll";

function getElementPathWithinMessage(root: HTMLElement, element: HTMLElement) {
  const path: number[] = [];
  let current: HTMLElement | null = element;

  while (current && current !== root) {
    const parent: HTMLElement | null = current.parentElement;
    if (!parent) return null;
    const index = Array.prototype.indexOf.call(parent.children, current);
    if (index < 0) return null;
    path.unshift(index);
    current = parent;
  }

  return current === root ? path : null;
}

export function captureTranscriptViewportAnchor(transcript: HTMLElement | null): ViewportAnchor | null {
  if (!transcript) return null;

  const scrollRect = transcript.getBoundingClientRect();
  const anchorY = scrollRect.top + 8;
  const messageElements = transcript.querySelectorAll<HTMLElement>("[data-message-id]");
  let anchorMessage: HTMLElement | null = null;
  let nearestMessage: HTMLElement | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;

  for (const messageElement of messageElements) {
    const rect = messageElement.getBoundingClientRect();
    if (rect.height <= 0 || rect.bottom <= scrollRect.top || rect.top >= scrollRect.bottom) continue;
    if (rect.top <= anchorY && rect.bottom >= anchorY) {
      anchorMessage = messageElement;
      break;
    }
    const distance = Math.abs(rect.top - anchorY);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestMessage = messageElement;
    }
  }

  anchorMessage = anchorMessage ?? nearestMessage;
  const messageId = anchorMessage?.getAttribute("data-message-id");
  if (!anchorMessage || !messageId) return null;

  const candidates = [
    anchorMessage,
    ...anchorMessage.querySelectorAll<HTMLElement>(
      [
        ".virtual-markdown-block",
        ".chat-code-block",
        ".chat-code-viewer",
        "blockquote",
        "details",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
        "li",
        "ol",
        "p",
        "pre",
        "table",
        "ul",
      ].join(","),
    ),
  ];

  let anchorElement: HTMLElement = anchorMessage;
  let containingCandidate: HTMLElement | null = null;
  let nearestCandidate: HTMLElement | null = null;
  let nearestCandidateDistance = Number.POSITIVE_INFINITY;
  let containingDepth = -1;

  for (const candidate of candidates) {
    const rect = candidate.getBoundingClientRect();
    if (rect.height <= 0 || rect.bottom <= scrollRect.top || rect.top >= scrollRect.bottom) continue;
    if (rect.top <= anchorY && rect.bottom >= anchorY) {
      let depth = 0;
      let current: HTMLElement | null = candidate;
      while (current && current !== anchorMessage) {
        depth += 1;
        current = current.parentElement;
      }
      if (current !== anchorMessage) continue;
      if (depth > containingDepth) {
        containingDepth = depth;
        containingCandidate = candidate;
      }
      continue;
    }
    const distance = Math.abs(rect.top - anchorY);
    if (distance < nearestCandidateDistance) {
      nearestCandidateDistance = distance;
      nearestCandidate = candidate;
    }
  }

  anchorElement = containingCandidate ?? nearestCandidate ?? anchorMessage;
  const elementPath = getElementPathWithinMessage(anchorMessage, anchorElement);
  if (!elementPath) return null;

  return {
    messageId,
    elementPath,
    viewportOffset: anchorElement.getBoundingClientRect().top - scrollRect.top,
  };
}

/** A one-shot landing shared by edit and reading mode. No live-follow state
 * or React state is owned here. The caller cancels it on unmount or navigation. */
export function restoreTranscriptViewport({ scrollElement, restoreViewport, turnIndex, turnCount, scrollToIndex, scrollToOffset, onRestoreScroll }: {
  scrollElement: HTMLElement;
  restoreViewport: ReloadViewport;
  turnIndex: number;
  turnCount: number;
  scrollToIndex: (index: number, options: { align: "start" | "end" }) => void;
  scrollToOffset: (offset: number, options: { align: "start" }) => void;
  onRestoreScroll?: () => void;
}): () => void {
  const anchor = restoreViewport.anchor;
  let frame = 0;
  let attempts = 0;
  let stableFrames = 0;
  let cancelled = false;
  let anchorWasFound = false;
  const abandonForUser = () => {
    if (cancelled) return;
    cleanup();
    onRestoreScroll?.();
  };
  scrollElement.addEventListener("wheel", abandonForUser, { once: true, passive: true });
  scrollElement.addEventListener("pointerdown", abandonForUser, { once: true });
  const abandonForKeyboard = (event: globalThis.KeyboardEvent) => {
    if (keyboardMarksManualScroll(event.key)) abandonForUser();
  };
  scrollElement.addEventListener("keydown", abandonForKeyboard);

  // Locate the virtual row containing the old visible message first. Numeric
  // offsets from an unmeasured virtual list are often hundreds of pixels off.
  if (restoreViewport.atBottom) {
    scrollToIndex(turnCount - 1, { align: "end" });
    scrollElement.scrollTop = stickyScrollTarget(scrollElement);
  } else if (turnIndex >= 0) scrollToIndex(turnIndex, { align: "start" });
  else scrollToOffset(restoreViewport.scrollTop, { align: "start" });

  const restore = () => {
    if (cancelled) return;
    attempts += 1;
    if (restoreViewport.atBottom) {
      const distance = chatDistanceFromBottom(scrollElement);
      scrollElement.scrollTop = stickyScrollTarget(scrollElement);
      stableFrames = shouldResumeAutoFollow(distance) ? stableFrames + 1 : 0;
      if (stableFrames >= FORCED_SCROLL_SETTLE_FRAMES || attempts >= 90) {
        abandonForUser();
        return;
      }
      frame = window.requestAnimationFrame(restore);
      return;
    }
    let found = false;
    if (anchor && turnIndex >= 0) {
      const escaped = typeof CSS !== "undefined" && CSS.escape
        ? CSS.escape(anchor.messageId)
        : anchor.messageId.replace(/["\\]/g, "\\$&");
      const message = scrollElement.querySelector<HTMLElement>(`[data-message-id="${escaped}"]`);
      if (message) {
        let child: HTMLElement = message;
        for (const index of anchor.elementPath) {
          const next = child.children.item(index);
          if (!(next instanceof HTMLElement)) break;
          child = next;
        }
        const offset = child.getBoundingClientRect().top - scrollElement.getBoundingClientRect().top;
        const delta = offset - anchor.viewportOffset;
        if (Number.isFinite(delta)) {
          scrollElement.scrollTop = Math.max(0,
            Math.min(scrollElement.scrollHeight - scrollElement.clientHeight, scrollElement.scrollTop + delta));
          found = true;
          anchorWasFound = true;
          stableFrames = Math.abs(delta) <= 0.75 ? stableFrames + 1 : 0;
        }
      }
    }
    if (!found && !anchorWasFound) {
      stableFrames = 0;
      if (attempts === 12 && turnIndex >= 0) scrollToIndex(turnIndex, { align: "start" });
      if (turnIndex < 0) scrollToOffset(restoreViewport.scrollTop, { align: "start" });
    }
    if (stableFrames >= 4 || attempts >= 90) {
      // If the anchor was removed from history, retain the legacy numerical
      // position instead of snapping to the first virtual row.
      if (!anchorWasFound) scrollToOffset(restoreViewport.scrollTop, { align: "start" });
      abandonForUser();
      return;
    }
    frame = window.requestAnimationFrame(restore);
  };
  const cleanup = () => {
    cancelled = true;
    window.cancelAnimationFrame(frame);
    scrollElement.removeEventListener("wheel", abandonForUser);
    scrollElement.removeEventListener("pointerdown", abandonForUser);
    scrollElement.removeEventListener("keydown", abandonForKeyboard);
  };
  frame = window.requestAnimationFrame(restore);
  return cleanup;
}
