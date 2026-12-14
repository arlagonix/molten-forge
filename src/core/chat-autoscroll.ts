export const AUTO_FOLLOW_RESUME_THRESHOLD_PX = 2;
export const SCROLL_TO_BOTTOM_BUTTON_THRESHOLD_PX = 120;
export const MANUAL_SCROLL_INPUT_MS = 250;
export const TOUCH_SCROLL_INPUT_MS = 1000;
export const PROGRAMMATIC_SCROLL_GUARD_MS = 200;

// Exact smooth-follow constants carried over from the mature Electron Molten
// Forge implementation. The target is re-read every animation frame, so the
// viewport continuously eases toward a moving bottom instead of running a
// sequence of fixed-duration sampled animations.
export const STICKY_SCROLL_LERP = 0.12;
export const STICKY_SCROLL_SETTLE_EPSILON_PX = 0.5;
export const STICKY_SCROLL_SETTLE_FRAMES = 4;
export const FORCED_SCROLL_SETTLE_FRAMES = 8;

export type ScrollGeometry = {
  scrollHeight: number;
  scrollTop: number;
  clientHeight: number;
};

export type ReaderAnchorCorrectionInput = {
  scrollTop: number;
  maxScrollTop: number;
  currentViewportOffset: number;
  desiredViewportOffset: number;
};

/** An empty or short chat has no meaningful reader scroll position. A wheel,
 * scrollbar-gutter click or Up key cannot move away from the live bottom if
 * the transcript has no scroll range. Ignore subpixel layout noise. */
export function chatHasScrollableContent(geometry: Pick<ScrollGeometry, "scrollHeight" | "clientHeight">) {
  return geometry.scrollHeight - geometry.clientHeight > AUTO_FOLLOW_RESUME_THRESHOLD_PX;
}

export function chatDistanceFromBottom(geometry: ScrollGeometry) {
  return Math.max(
    0,
    geometry.scrollHeight - geometry.scrollTop - geometry.clientHeight,
  );
}

/**
 * The composer owns textarea sizing, but the transcript owns scrolling.
 * Capture the physical bottom BEFORE a draft changes the grid row, then read
 * it again AFTER. Manual readers away from the bottom keep their scrollTop;
 * manual readers at the bottom must not be pushed off it by a growing editor.
 *
 * Return a target, not a DOM write: the app's single scroll controller records
 * programmatic writes, and neither Composer nor the virtualizer becomes a
 * competing transcript scroll owner.
 */
export function targetAfterComposerResize(
  geometry: () => ScrollGeometry | null,
  resize: () => void,
): number | null {
  const before = geometry();
  const wasAtBottom = before !== null && shouldResumeAutoFollow(chatDistanceFromBottom(before));
  resize();
  if (!wasAtBottom) return null;
  const after = geometry();
  if (!after) return null;
  const target = stickyScrollTarget(after);
  // Let the browser clamp naturally on contraction; never scroll upward.
  return target > after.scrollTop + STICKY_SCROLL_SETTLE_EPSILON_PX ? target : null;
}

export function historyLandingPosition(itemCount: number): "top" | "bottom" {
  return itemCount > 0 ? "bottom" : "top";
}

export function stickyScrollTarget(geometry: ScrollGeometry) {
  return Math.max(0, geometry.scrollHeight - geometry.clientHeight);
}

export function nextStickyScrollTop(
  currentScrollTop: number,
  targetScrollTop: number,
  lerp = STICKY_SCROLL_LERP,
) {
  // Auto-follow owns downward catch-up only. If real layout contraction makes
  // the legal bottom smaller, the browser may clamp naturally; adding our own
  // explicit upward write is what previously created visible up/down fighting.
  if (targetScrollTop <= currentScrollTop) return currentScrollTop;

  const distance = targetScrollTop - currentScrollTop;
  if (distance <= STICKY_SCROLL_SETTLE_EPSILON_PX) return targetScrollTop;
  return currentScrollTop + distance * lerp;
}

export function stickyScrollReachedTarget(
  currentScrollTop: number,
  targetScrollTop: number,
) {
  return targetScrollTop - currentScrollTop <= STICKY_SCROLL_SETTLE_EPSILON_PX;
}

export function shouldResumeAutoFollow(distanceFromBottom: number) {
  return distanceFromBottom <= AUTO_FOLLOW_RESUME_THRESHOLD_PX;
}

/** Window/Settings reentry can leave WebView2's virtual list with stale
 * measurements, or a frozen visual snapshot even though the reader is back
 * at the live bottom. Recover only when the reader has not deliberately
 * moved away from the active conversation. */
export function liveTranscriptForegroundAction({
  isStreaming,
  isFollowing,
  hasFrozenSnapshot,
  distanceFromBottom,
  isScrollable,
}: {
  isStreaming: boolean;
  isFollowing: boolean;
  hasFrozenSnapshot: boolean;
  distanceFromBottom: number;
  isScrollable: boolean;
}): "none" | "remeasure" | "resume" {
  if (!isStreaming) return "none";
  if (hasFrozenSnapshot) {
    return shouldResumeAutoFollow(distanceFromBottom) ? "resume" : "none";
  }
  // A normal focus event is not a scroll or a reason to reset TanStack's
  // measurements. The live ResizeObserver + bottom lerp already owns layout;
  // forcing another measure/jump here visibly moves text on every Alt+Tab.
  if (isFollowing) return "none";
  // An old or interrupted transition may have disabled follow before the
  // first short message could create a frozen snapshot. There is no reader
  // position to preserve in a non-scrollable transcript.
  return !isScrollable ? "resume" : "none";
}

export function shouldShowScrollToBottomButton(distanceFromBottom: number) {
  return distanceFromBottom >= SCROLL_TO_BOTTOM_BUTTON_THRESHOLD_PX;
}

export function shouldResumeAutoFollowFromManualScroll({
  previousScrollTop,
  currentScrollTop,
  distanceFromBottom,
}: {
  previousScrollTop: number;
  currentScrollTop: number;
  distanceFromBottom: number;
}) {
  // Explicit upward reader intent owns the viewport even when the resulting
  // position remains inside the tiny numerical bottom tolerance. Only a later
  // downward manual movement that actually reaches the bottom can re-arm.
  return currentScrollTop > previousScrollTop
    && shouldResumeAutoFollow(distanceFromBottom);
}

export function readerScrollTopForAnchor(input: ReaderAnchorCorrectionInput) {
  const delta = input.currentViewportOffset - input.desiredViewportOffset;
  if (Math.abs(delta) <= STICKY_SCROLL_SETTLE_EPSILON_PX) {
    return input.scrollTop;
  }

  return Math.min(
    Math.max(0, input.scrollTop + delta),
    Math.max(0, input.maxScrollTop),
  );
}

/** An activity disclosure click/Enter is not reader scroll intent while Pi is
 * actively auto-following. Otherwise the visual transcript freezes at the
 * first interaction, hiding new Thinking/tools until agent_settled. */
export function shouldKeepLiveFollowOnActivityInteraction(isStreaming: boolean, isFollowing: boolean): boolean {
  return isStreaming && isFollowing;
}

export function keyboardStopsAutoFollow(key: string) {
  return key === "ArrowUp" || key === "PageUp" || key === "Home";
}

export function keyboardMarksManualScroll(key: string) {
  return keyboardStopsAutoFollow(key)
    || key === "ArrowDown"
    || key === "PageDown"
    || key === "End"
    || key === " ";
}

export function keyboardActivatesReaderLayoutInteraction(key: string) {
  return key === "Enter" || key === " ";
}

export function pointerMarksManualScroll(
  pointerType: string,
  clientX: number,
  rectRight: number,
  offsetWidth: number,
  clientWidth: number,
) {
  if (pointerType === "touch" || pointerType === "pen") return true;

  const scrollbarGutterWidth = offsetWidth - clientWidth;
  return (
    scrollbarGutterWidth > 0 &&
    clientX >= rectRight - scrollbarGutterWidth - 2
  );
}

export function nestedScrollerCanConsumeWheel(
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number,
  deltaY: number,
) {
  if (scrollHeight <= clientHeight + 1 || deltaY === 0) return false;
  if (deltaY < 0) return scrollTop > 0;
  return scrollTop + clientHeight < scrollHeight - 1;
}
