import { describe, expect, it } from "vitest";
import {
  AUTO_FOLLOW_RESUME_THRESHOLD_PX,
  MANUAL_SCROLL_INPUT_MS,
  PROGRAMMATIC_SCROLL_GUARD_MS,
  STICKY_SCROLL_LERP,
  TOUCH_SCROLL_INPUT_MS,
  chatDistanceFromBottom,
  chatHasScrollableContent,
  targetAfterComposerResize,
  historyLandingPosition,
  liveTranscriptForegroundAction,
  keyboardActivatesReaderLayoutInteraction,
  keyboardMarksManualScroll,
  keyboardStopsAutoFollow,
  nextStickyScrollTop,
  nestedScrollerCanConsumeWheel,
  pointerMarksManualScroll,
  readerScrollTopForAnchor,
  shouldResumeAutoFollow,
  shouldResumeAutoFollowFromManualScroll,
  shouldKeepLiveFollowOnActivityInteraction,
  shouldShowScrollToBottomButton,
  stickyScrollReachedTarget,
  stickyScrollTarget,
} from "./chat-autoscroll";

describe("old Molten Forge lerp auto-follow geometry", () => {
  it("targets the maximum legal scrollTop", () => {
    expect(stickyScrollTarget({ scrollHeight: 1500, scrollTop: 200, clientHeight: 600 })).toBe(900);
  });

  it("keeps the mature Electron lerp coefficient", () => {
    expect(STICKY_SCROLL_LERP).toBe(0.12);
    expect(PROGRAMMATIC_SCROLL_GUARD_MS).toBe(200);
  });

  it("eases downward toward the current moving bottom", () => {
    expect(nextStickyScrollTop(100, 300)).toBeCloseTo(124);
    expect(nextStickyScrollTop(299.7, 300)).toBe(300);
  });

  it("never adds an explicit upward write when real layout contracts", () => {
    expect(nextStickyScrollTop(500, 420)).toBe(500);
  });

  it("detects when the lerp has settled at the target", () => {
    expect(stickyScrollReachedTarget(499.6, 500)).toBe(true);
    expect(stickyScrollReachedTarget(490, 500)).toBe(false);
  });
});

describe("nested activity wheel ownership", () => {
  it("does not pause live chat while a Thinking/tool/code viewport handles the wheel", () => {
    expect(nestedScrollerCanConsumeWheel(80, 500, 200, -60)).toBe(true);
    expect(nestedScrollerCanConsumeWheel(80, 500, 200, 60)).toBe(true);
  });

  it("releases wheel input to the transcript when the nested viewport hits an edge", () => {
    expect(nestedScrollerCanConsumeWheel(0, 500, 200, -60)).toBe(false);
    expect(nestedScrollerCanConsumeWheel(300, 500, 200, 60)).toBe(false);
    expect(nestedScrollerCanConsumeWheel(0, 200, 200, -60)).toBe(false);
    expect(nestedScrollerCanConsumeWheel(0, 200, 200, 60)).toBe(false);
    expect(nestedScrollerCanConsumeWheel(80, 500, 200, 0)).toBe(false);
  });
});

describe("live activity interactions", () => {
  it("keeps new Pi events visible when clicking a disclosure during live bottom-follow", () => {
    expect(shouldKeepLiveFollowOnActivityInteraction(true, true)).toBe(true);
  });

  it("still freezes the reader's view when the reader owns the viewport", () => {
    expect(shouldKeepLiveFollowOnActivityInteraction(true, false)).toBe(false);
    expect(shouldKeepLiveFollowOnActivityInteraction(false, true)).toBe(false);
    expect(shouldKeepLiveFollowOnActivityInteraction(false, false)).toBe(false);
  });
});

describe("manual follow ownership", () => {
  it("only resumes once the reader actually reaches the bottom", () => {
    expect(AUTO_FOLLOW_RESUME_THRESHOLD_PX).toBe(2);
    expect(shouldResumeAutoFollow(2)).toBe(true);
    expect(shouldResumeAutoFollow(2.1)).toBe(false);
    expect(shouldResumeAutoFollow(80)).toBe(false);
  });

  it.each(["ArrowUp", "PageUp", "Home"])("treats %s as reader intent", (key) => {
    expect(keyboardStopsAutoFollow(key)).toBe(true);
  });

  it.each(["ArrowDown", "PageDown", "End", "Enter"])("does not stop follow for %s", (key) => {
    expect(keyboardStopsAutoFollow(key)).toBe(false);
  });

  it.each(["ArrowUp", "PageUp", "Home", "ArrowDown", "PageDown", "End", " "])("marks %j as manual scroll input", (key) => {
    expect(keyboardMarksManualScroll(key)).toBe(true);
  });

  it.each(["Enter", " "])("treats %j as keyboard activation for a layout control", (key) => {
    expect(keyboardActivatesReaderLayoutInteraction(key)).toBe(true);
  });

  it("keeps short manual-input windows only for recognizing a deliberate return to bottom", () => {
    expect(MANUAL_SCROLL_INPUT_MS).toBeGreaterThan(0);
    expect(TOUCH_SCROLL_INPUT_MS).toBeGreaterThan(MANUAL_SCROLL_INPUT_MS);
  });
});


describe("manual follow re-arm guards", () => {
  it("does not re-arm follow from an upward gesture that remains near bottom", () => {
    expect(shouldResumeAutoFollowFromManualScroll({
      previousScrollTop: 1000,
      currentScrollTop: 999,
      distanceFromBottom: 1,
    })).toBe(false);
  });

  it("re-arms only after a downward manual movement reaches the real bottom", () => {
    expect(shouldResumeAutoFollowFromManualScroll({
      previousScrollTop: 990,
      currentScrollTop: 999,
      distanceFromBottom: 1,
    })).toBe(true);
    expect(shouldResumeAutoFollowFromManualScroll({
      previousScrollTop: 990,
      currentScrollTop: 995,
      distanceFromBottom: 5,
    })).toBe(false);
  });
});

describe("scroll-to-bottom affordance", () => {
  it("stays hidden for small bottom offsets and appears once meaningfully away", () => {
    expect(shouldShowScrollToBottomButton(30)).toBe(false);
    expect(shouldShowScrollToBottomButton(119)).toBe(false);
    expect(shouldShowScrollToBottomButton(120)).toBe(true);
  });
});

describe("short-chat manual input during streaming", () => {
  it("treats a tiny first prompt and the blank space below it as already at bottom", () => {
    expect(chatDistanceFromBottom({ scrollTop: 0, scrollHeight: 180, clientHeight: 740 })).toBe(0);
    expect(chatHasScrollableContent({ scrollHeight: 180, clientHeight: 740 })).toBe(false);
    expect(chatHasScrollableContent({ scrollHeight: 740.5, clientHeight: 740 })).toBe(false);
    expect(chatHasScrollableContent({ scrollHeight: 900, clientHeight: 740 })).toBe(true);
  });

  it("preserves the same reader semantics once tools make the chat scrollable", () => {
    expect(chatDistanceFromBottom({ scrollTop: 0, scrollHeight: 900, clientHeight: 740 })).toBe(160);
    expect(chatHasScrollableContent({ scrollHeight: 900, clientHeight: 740 })).toBe(true);
  });
});

describe("foreground return during an active Pi tool run", () => {
  const active = { isStreaming: true, isFollowing: false, hasFrozenSnapshot: true, isScrollable: true };

  it("unfreezes the snapshot when the reader returns at the live bottom", () => {
    expect(liveTranscriptForegroundAction({ ...active, distanceFromBottom: 0 })).toBe("resume");
    expect(liveTranscriptForegroundAction({ ...active, distanceFromBottom: 2 })).toBe("resume");
  });

  it("never overrides a reader deliberately inspecting earlier messages", () => {
    expect(liveTranscriptForegroundAction({ ...active, distanceFromBottom: 3 })).toBe("none");
    expect(liveTranscriptForegroundAction({ ...active, distanceFromBottom: 450 })).toBe("none");
  });

  it("does not remeasure or force scroll on an ordinary window focus while already following", () => {
    expect(liveTranscriptForegroundAction({ isStreaming: true, isFollowing: true, hasFrozenSnapshot: false, distanceFromBottom: 0, isScrollable: true })).toBe("none");
    expect(liveTranscriptForegroundAction({ isStreaming: true, isFollowing: true, hasFrozenSnapshot: false, distanceFromBottom: 800, isScrollable: true })).toBe("none");
  });

  it("never changes settled or manual-reader state", () => {
    expect(liveTranscriptForegroundAction({ ...active, isStreaming: false, distanceFromBottom: 0 })).toBe("none");
    expect(liveTranscriptForegroundAction({ isStreaming: true, isFollowing: false, hasFrozenSnapshot: false, distanceFromBottom: 0, isScrollable: true })).toBe("none");
  });

  it("recovers follow after returning to a short chat that never had a scrollbar", () => {
    expect(liveTranscriptForegroundAction({ isStreaming: true, isFollowing: false, hasFrozenSnapshot: false, distanceFromBottom: 0, isScrollable: false })).toBe("resume");
    expect(liveTranscriptForegroundAction({ isStreaming: false, isFollowing: false, hasFrozenSnapshot: false, distanceFromBottom: 0, isScrollable: false })).toBe("none");
  });
});

describe("reader anchor correction", () => {
  it("keeps the viewport still inside the settle epsilon", () => {
    expect(readerScrollTopForAnchor({
      scrollTop: 500,
      maxScrollTop: 1500,
      currentViewportOffset: 8.3,
      desiredViewportOffset: 8,
    })).toBe(500);
  });

  it("preserves the same visual anchor through one final layout flush", () => {
    expect(readerScrollTopForAnchor({
      scrollTop: 500,
      maxScrollTop: 1500,
      currentViewportOffset: 38,
      desiredViewportOffset: 8,
    })).toBe(530);
  });

  it("clamps correction to the legal scroll range", () => {
    expect(readerScrollTopForAnchor({
      scrollTop: 4,
      maxScrollTop: 1500,
      currentViewportOffset: -20,
      desiredViewportOffset: 8,
    })).toBe(0);
    expect(readerScrollTopForAnchor({
      scrollTop: 1495,
      maxScrollTop: 1500,
      currentViewportOffset: 40,
      desiredViewportOffset: 8,
    })).toBe(1500);
  });
});

describe("manual input detection", () => {
  it("marks touch and pen drags as manual scroll input", () => {
    expect(pointerMarksManualScroll("touch", 10, 100, 100, 90)).toBe(true);
    expect(pointerMarksManualScroll("pen", 10, 100, 100, 90)).toBe(true);
  });

  it("recognizes pointer-down in the native scrollbar gutter", () => {
    expect(pointerMarksManualScroll("mouse", 193, 200, 200, 184)).toBe(true);
  });

  it("does not mark ordinary mouse clicks in transcript content", () => {
    expect(pointerMarksManualScroll("mouse", 120, 200, 200, 184)).toBe(false);
  });
});

describe("history landing", () => {
  it("keeps an empty session at the top", () => {
    expect(historyLandingPosition(0)).toBe("top");
  });

  it("lands populated history at the latest content", () => {
    expect(historyLandingPosition(1)).toBe("bottom");
    expect(historyLandingPosition(250)).toBe("bottom");
  });
});

describe("bottom distance", () => {
  it("clamps negative distance to zero", () => {
    expect(chatDistanceFromBottom({ scrollHeight: 400, scrollTop: 10, clientHeight: 500 })).toBe(0);
  });
});


describe("composer typing viewport ownership", () => {
  function viewport(scrollTop = 900, clientHeight = 600, scrollHeight = 1500) {
    const state = { scrollTop, clientHeight, scrollHeight };
    return { state, read: () => ({ ...state }) };
  }

  it("keeps a manually reached bottom pinned when a multiline draft shrinks the transcript", () => {
    const { state, read } = viewport();
    const target = targetAfterComposerResize(read, () => { state.clientHeight = 465; });
    expect(target).toBe(1035);
  });

  it("preserves reader-owned scrollTop when writing while reading above the bottom", () => {
    const { state, read } = viewport(500);
    const target = targetAfterComposerResize(read, () => { state.clientHeight = 465; });
    expect(target).toBeNull();
    expect(state.scrollTop).toBe(500);
  });

  it("does not write scrollTop for ordinary single-line typing without a dock resize", () => {
    const { read } = viewport();
    expect(targetAfterComposerResize(read, () => {})).toBeNull();
  });

  it("accepts a subpixel bottom difference but never issues an upward correction", () => {
    const { state, read } = viewport(899.5);
    expect(targetAfterComposerResize(read, () => { state.clientHeight = 500; })).toBe(1000);
    const shrinking = viewport(900);
    expect(targetAfterComposerResize(shrinking.read, () => {
      shrinking.state.clientHeight = 700;
      shrinking.state.scrollTop = 800; // Browser clamps naturally when dock contracts.
    })).toBeNull();
  });

  it("runs the local textarea resize even if no transcript exists", () => {
    let called = false;
    expect(targetAfterComposerResize(() => null, () => { called = true; })).toBeNull();
    expect(called).toBe(true);
  });
});
