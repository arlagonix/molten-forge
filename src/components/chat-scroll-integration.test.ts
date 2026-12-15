import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const appSource = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

describe("chat scroll integration contracts", () => {
  it("restores the old Molten Forge moving-bottom rAF lerp", () => {
    expect(appSource).toContain("nextStickyScrollTop(transcript.scrollTop, target)");
    expect(appSource).toContain("stickyScrollTarget({");
    expect(appSource).toMatch(/stickyScrollFrameRef\.current = window\.requestAnimationFrame\(runFrame\)/);
    expect(appSource).not.toContain("AUTO_FOLLOW_INTERVAL_MS");
    expect(appSource).not.toContain("animateToSampledBottom");
  });


  it("remeasures virtual Markdown blocks when CodeMirror changes real geometry", () => {
    expect(appSource).toContain("const VirtualMarkdownMeasuredBlock = memo");
    expect(appSource).toMatch(/const observer = new ResizeObserver\(measure\);[\s\S]{0,80}observer\.observe\(element\)/);
    expect(appSource).toContain("onMeasuredHeight={updateMeasuredBlockHeight}");
    expect(styles).toMatch(/\.virtual-markdown-block\s*\{[^}]*display:\s*flow-root;/);
    expect(styles).not.toMatch(/\.virtual-markdown-block\s*\{[^}]*position:\s*absolute;/);
    expect(appSource).toContain("markdownFlowSpacing(offsets, startIndex, visibleBlocks.length)");
  });

  it("ends Thinking as soon as assistant text begins, not at agent settlement", () => {
    expect(appSource).toMatch(/update\?\.type === "text_start"[\s\S]{0,220}patchItem\(thinkingId\.current, \{ state: "done" \}\)/);
    expect(appSource).toMatch(/update\?\.type === "text_delta"[\s\S]{0,220}patchItem\(thinkingId\.current, \{ state: "done" \}\)/);
    expect(appSource).toMatch(/update\?\.type === "text_end"[\s\S]{0,220}patchItem\(thinkingId\.current, \{ state: "done" \}\)/);
  });
  it("freezes the visible transcript while authoritative Pi state keeps updating", () => {
    expect(appSource).toContain("const [frozenTranscriptItems, setFrozenTranscriptItems]");
    expect(appSource).toContain("const visibleTranscriptItems = frozenTranscriptItems ?? items");
    expect(appSource).toMatch(/const snapshot = committedVisibleTranscriptItemsRef\.current;[\s\S]{0,120}setFrozenTranscriptItems\(snapshot\)/);
    expect(appSource).toContain("items={visibleTranscriptItems}");
  });

  it("flushes frozen generation once at agent_settled and preserves a logical reader anchor", () => {
    const settlement = appSource.slice(appSource.indexOf('case "agent_settled"'), appSource.indexOf('case "message_start"'));
    expect(settlement).toContain("flushFrozenTranscriptAtSettle()");
    expect(appSource).toMatch(/holdReaderAnchorThroughFinalFlush\(\)[\s\S]{0,180}setFrozenTranscriptItems\(null\)/);
    expect(appSource).toContain("captureReaderScrollAnchor()");
    expect(appSource).toContain("readerScrollTopForAnchor({");
  });

  it("lets inner tool/Thinking/CodeMirror scrolling work without freezing live Pi updates", () => {
    expect(appSource).toContain('const overflowY = window.getComputedStyle(element).overflowY;');
    expect(appSource).toContain('nestedScrollerCanConsumeWheel(element.scrollTop, element.scrollHeight, element.clientHeight, event.deltaY)');
    expect(appSource).toContain('shouldKeepLiveFollowOnActivityInteraction(isStreamingRef.current, shouldAutoScroll.current)');
  });

  it("does not force a bottom jump or reset virtual rows whenever focus returns", () => {
    const recoverStart = appSource.indexOf("const recoverLiveTranscriptOnReturn = useCallback");
    const recoverEnd = appSource.indexOf("const flushFrozenTranscriptAtSettle", recoverStart);
    const recover = appSource.slice(recoverStart, recoverEnd);
    expect(recover).toContain('if (action !== "resume") return;');
    expect(recover).not.toContain("scheduleScrollToBottom(true");
    expect(recover).not.toContain('action === "remeasure"');
  });

  it("renders a live streamed tool preview in collapsed Compact activity", () => {
    const start = appSource.indexOf("function CompactRuntimeTranscriptGroup(");
    const end = appSource.indexOf("const MemoCompactRuntimeTranscriptGroup", start);
    const body = appSource.slice(start, end);
    expect(body).toContain('const livePreview = activeItem?.kind === "tool"');
    expect(body).toContain("<LiveActivityPreview");
    expect(body).toContain("!expanded && livePreview");
  });

  it("does not freeze a short chat on empty-scroll wheel, Up, or scrollbar-gutter input", () => {
    expect(appSource).toContain("chatHasScrollableContent(transcript)");
    expect(appSource).toContain("!transcriptRef.current || !chatHasScrollableContent(transcriptRef.current)");
    expect(appSource).toContain("if (!chatHasScrollableContent(transcript)) return;");
    expect(appSource).toContain("liveTranscriptForegroundAction({");
    expect(appSource).toContain("window.addEventListener(\"focus\", onWindowReturn)");
    expect(appSource).toContain("document.addEventListener(\"visibilitychange\", onWindowReturn)");
    expect(appSource).toContain("virtualizer.measure()");
  });

  it("lets explicit reader input own the viewport until the reader actually reaches bottom", () => {
    expect(appSource).toMatch(/event\.deltaY < 0[\s\S]{0,120}disableAutoFollow\(true\)/);
    expect(appSource).toContain("keyboardStopsAutoFollow(event.key)");
    expect(appSource).toContain("shouldResumeAutoFollowFromManualScroll({");
    expect(appSource).toContain("resumeAutoFollow()");
  });

  it("does not keep the v0.36.19 monotonic virtual-row height floor", () => {
    expect(appSource).not.toContain("monotonicStreamingMeasurement(");
    expect(appSource).toMatch(/measuredHeightsRef\.current\.set\(key, rawHeight\);[\s\S]{0,40}return rawHeight;/);
  });

  it("keeps TanStack from becoming a second scroll writer during streaming/final flush", () => {
    expect(appSource).toMatch(
      /virtualizer\.shouldAdjustScrollPositionOnItemSizeChange\s*=\s*disableVirtualizerScrollCorrection[\s\S]{0,100}\?\s*\(\)\s*=>\s*false/,
    );
    expect(appSource).toContain("disableVirtualizerScrollCorrection={autoScrollEnabled || isStreaming || visualFlushSettling || Boolean(reloadViewport)}");
  });

  it("keeps the bottom controller in charge during idle layout changes and composer typing", () => {
    const composer = appSource.slice(appSource.indexOf("const preserveViewportOnComposerResize"), appSource.indexOf("const resumeAutoFollow"));
    expect(composer).toMatch(/if \(shouldAutoScroll\.current\) \{[\s\S]*?before\.scrollTop !== after\.scrollTop[\s\S]*?scheduleScrollToBottom\(\);\s*return;/);
    const effect = appSource.slice(appSource.indexOf("  useLayoutEffect(() => {\n    if (readerScrollLockRef.current)"), appSource.indexOf("  useEffect(() => {\n    const handleDocumentKeyDown"));
    expect(effect).not.toContain("isStreamingRef.current && shouldAutoScroll.current");
    expect(effect).toContain("if (shouldAutoScroll.current)");
  });

  it("refreshes short-transcript geometry without a scroll event", () => {
    expect(appSource).toContain("transcriptFlowSpacing(virtualItems, scrollMargin, virtualizer.getTotalSize())");
    expect(appSource).toMatch(/marginTop:\s*renderAllTurns[\s\S]{0,120}flowSpacing\.before\[visibleIndex\]/);
    expect(appSource).toContain('style={{ height: flowSpacing.after }}');
    expect(appSource).toContain('ref={virtualizer.measureElement}');
    expect(appSource).toContain('[transcriptRef, remeasureMountedTurns, turns.length > 0]');
    expect(appSource).toContain('[turnKeySignature]');
    expect(appSource).toContain('shouldRenderAllTurns(turns.length)');
    expect(appSource).toContain('includeTranscriptTail(defaultRangeExtractor(range), range.count, followLatest)');
    expect(appSource).toContain('!renderAllTurns && flowSpacing.after > 0');
    expect(appSource).toMatch(/virtualizer\.measure\(\);[\s\S]{0,500}virtualizer\.measureElement\(row\)/);
    expect(appSource).toContain('if (freezeVisuals && transcript && !chatHasScrollableContent(transcript)) return;');
  });

  it("keeps native browser scroll anchoring disabled like old Molten Forge", () => {
    expect(styles).toMatch(/\.transcript\s*\{[^}]*overflow-anchor:\s*none;/);
    expect(styles).toMatch(/\.transcript-content\s*\{[^}]*overflow-anchor:\s*none;/);
  });

  it("marks height-changing activity controls as reader intent", () => {
    const markers = appSource.match(/data-reader-layout-interaction="true"/g) ?? [];
    expect(markers.length).toBeGreaterThanOrEqual(3);
    expect(appSource).toContain("target?.closest(READER_LAYOUT_INTERACTION_SELECTOR)");
    expect(appSource).toContain("keyboardActivatesReaderLayoutInteraction(event.key)");
    expect(appSource).toContain("shouldKeepLiveFollowOnActivityInteraction(isStreamingRef.current, shouldAutoScroll.current)");
    expect(appSource).toMatch(/target\?\.closest\(READER_LAYOUT_INTERACTION_SELECTOR\)[\s\S]{0,450}disableAutoFollow\(true\)/);
    expect(appSource).toContain("holdReaderAnchorThroughLayoutChange()");
  });

  it("derives activity expansion from lifecycle/manual override instead of a remount-sensitive wasRunning ref", () => {
    expect(appSource).toContain("resolveActivityExpanded(manualExpandedOverride, running, autoExpandThinking)");
    expect(appSource).toContain("resolveActivityExpanded(manualExpandedOverride, running, autoExpandTools)");
    expect(appSource).not.toContain("const wasRunning = useRef(running)");
  });

  it("bounds active thinking but lets completed expanded reasoning use natural height", () => {
    expect(styles).toMatch(/\.user-bubble\s*\{[\s\S]*?max-height:\s*clamp\(240px,\s*44dvh,\s*480px\);[\s\S]*?overflow-y:\s*auto;/);
    expect(styles).toMatch(/\.thinking\.running \.thinking-content\s*\{[\s\S]*?max-height:\s*min\(52dvh,\s*560px\);[\s\S]*?overflow-y:\s*auto;/);
    expect(styles).toMatch(/\.thinking:not\(\.running\) \.thinking-content\s*\{[\s\S]*?max-height:\s*none;[\s\S]*?overflow-y:\s*visible;/);
  });

  it("auto-follows only the nested thinking pane while reasoning is running", () => {
    expect(appSource).toContain("const thinkingContentRef = useRef<HTMLDivElement | null>(null)");
    expect(appSource).toContain("if (!running || !expanded) return");
    expect(appSource).toContain("content.scrollHeight <= content.clientHeight");
    expect(appSource).toContain("content.scrollTop = content.scrollHeight");
    expect(appSource).toContain('className="thinking-content" ref={thinkingContentRef}');

    const effectStart = appSource.indexOf("const thinkingContentRef = useRef<HTMLDivElement | null>(null)");
    const effectEnd = appSource.indexOf("const preview = displayedThinkingPreview", effectStart);
    expect(effectStart).toBeGreaterThanOrEqual(0);
    expect(effectEnd).toBeGreaterThan(effectStart);
    expect(appSource.slice(effectStart, effectEnd)).not.toContain("transcriptRef");
    expect(appSource.slice(effectStart, effectEnd)).not.toContain("disableAutoFollow");
  });

  it("preserves a manually reached chat bottom when typing expands the composer", () => {
    // Composer owns its local draft/textarea measurement; App remains the only
    // writer to transcript scrollTop and records that write as programmatic.
    expect(appSource).toContain("onComposerResize={preserveViewportOnComposerResize}");
    expect(appSource).toContain("targetAfterComposerResize(geometry, resize)");
    expect(appSource).toContain("markProgrammaticScroll(80)");
    expect(appSource).toContain("lastTranscriptScrollTopRef.current = transcript.scrollTop");
    expect(appSource).toContain("resizeComposerTextarea(textarea, onComposerResize, measure)");
  });

  it("mirrors the rendered transcript geometry into composer-adjacent surfaces", () => {
    expect(appSource).toContain("chatContentGeometry(");
    expect(appSource).toContain('setProperty("--chat-content-physical-width"');
    expect(appSource).toContain('setProperty("--chat-content-center-offset"');
    expect(styles).toMatch(/\.composer,[\s\S]*?--chat-content-physical-width/);
    expect(styles).toMatch(/\.composer,[\s\S]*?--chat-content-center-offset/);
    expect(styles).toMatch(/\.command-menu\s*\{[\s\S]*?--chat-content-center-offset/);
    expect(styles).toMatch(/\.chat-width-guides\s*\{[\s\S]*?--chat-content-center-offset/);
  });
  it("keeps composer alignment stable across empty/history/loading transcript states", () => {
    expect(styles).toMatch(/\.transcript\.transcript-empty[\s\S]{0,160}scrollbar-gutter:\s*stable;/);
    expect(styles).toMatch(/\.transcript\.transcript-history-loading[\s\S]{0,160}scrollbar-gutter:\s*stable;/);
    expect(appSource).toContain("[activeSessionPath, chatWidth, connected, settingsOpen, sidebarVisible, switchingFolder]");
    expect(appSource).not.toContain("[chatWidth, connected, historyLoading, items.length, settingsOpen, sidebarVisible, switchingFolder]");
  });

  it("lets the chat grid own composer height and clips the transcript before the dock", () => {
    expect(styles).toMatch(/\.chat-pane\s*\{[^}]*grid-template-rows:\s*minmax\(min\(160px, 33%\), 1fr\) minmax\(0, auto\);/);
    expect(styles).toMatch(/\.chat-pane > \.composer-dock\s*\{[^}]*position:\s*relative;/);
    expect(styles).toMatch(/\.chat-pane > \.composer-dock\s*\{[^}]*grid-row:\s*2;/);
    expect(styles).toMatch(/\.transcript-frame\s*\{[^}]*grid-row:\s*1;/);
    expect(styles).toMatch(/\.transcript-frame > \.transcript\s*\{[^}]*height:\s*100%;/);
    expect(appSource).toContain('className={`transcript-frame');
    expect(appSource).toContain('className="composer-dock"');
    expect(appSource).not.toContain('setProperty("--composer-fade-inset"');
    expect(appSource).not.toContain('setProperty("--composer-overlay-clearance"');
  });

  it("fades only the last pixels of the clipped transcript instead of measuring composer overlap", () => {
    expect(styles).toMatch(/\.transcript-frame:not\(\.transcript-frame-empty\):not\(\.transcript-frame-history-loading\)\s*\{[^}]*mask-image:\s*linear-gradient\(to bottom,/);
    expect(styles).toMatch(/-webkit-mask-image:\s*linear-gradient\(to bottom,/);
    expect(styles).not.toContain("var(--composer-fade-inset, 0px)");
    expect(styles).toMatch(/\.transcript:not\(\.transcript-empty\):not\(\.transcript-history-loading\) \.transcript-content\s*\{[^}]*padding-bottom:\s*48px;/);
    expect(appSource).not.toContain('composerFadeInset(transcriptBottom, composerTop)');
  });

  it("lets nested CodeMirror panes hand wheel scrolling back to the transcript", () => {
    expect(styles).toMatch(/\.chat-code-viewer \.cm-scroller\s*\{[\s\S]*?overscroll-behavior-y:\s*auto;/);
    expect(styles).toMatch(/\.tool-text-viewer,[\s\S]*?\.thinking-content\s*\{[\s\S]*?overscroll-behavior-y:\s*auto;/);
  });

  it("forwards wheel input from chat-width resize gutters into the transcript", () => {
    expect(appSource).toContain("const handleChatResizeWheel = useCallback");
    expect(appSource).toContain("transcript.scrollTop += event.deltaY * multiplier");
    expect(appSource).toContain("onWheel={handleChatResizeWheel}");
  });

  it("keeps running tool auto-follow local to the tool payload scrollers", () => {
    expect(appSource).toContain("const inputScrollRef = useRef<HTMLPreElement | null>(null)");
    expect(appSource).toContain("const outputScrollRootRef = useRef<HTMLDivElement | null>(null)");
    expect(appSource).toContain("inputTarget.scrollTop = inputTarget.scrollHeight");
    expect(appSource).toContain("target.scrollTop = target.scrollHeight");

    const effectStart = appSource.indexOf("const useOutput = Boolean(item.toolExecutionStarted && output.trim())");
    const effectEnd = appSource.indexOf("const preview = running ? sampledLivePreview : completedPreview", effectStart);
    const effect = appSource.slice(effectStart, effectEnd);
    expect(effect).not.toContain("disableAutoFollow");
    expect(effect).not.toContain("transcriptRef");
    expect(effect).not.toContain("scrollTranscript");
  });

  it("keeps the transcript mounted behind Settings and preserves reflow-sensitive reader position", () => {
    expect(appSource).toContain('${settingsOpen ? "settings-covered" : ""}');
    expect(appSource).toContain("preserveChatViewportThroughSettingsChange");
    expect(appSource).toContain("onAppFontFamilyChange={(font) => preserveChatViewportThroughSettingsChange");
    expect(appSource).toContain("onAutoExpandThinkingChange={(value) => preserveChatViewportThroughSettingsChange");
    expect(appSource).toContain("onAutoExpandToolsChange={(value) => preserveChatViewportThroughSettingsChange");
    expect(styles).toMatch(/\.workspace\.settings-covered\s*\{[\s\S]*?visibility:\s*hidden;/);
  });

  it("shows an explicit jump-to-bottom control only when meaningfully away and jumps immediately", () => {
    expect(appSource).toContain("shouldShowScrollToBottomButton(distanceFromBottom)");
    expect(appSource).toContain("showScrollToBottomButton && !historyLoading && items.length > 0");
    expect(appSource).toContain('aria-label="Scroll to bottom"');
    expect(appSource).toContain("transcript.scrollTop = target");
    expect(appSource).toContain("setAutoScrollMode(true)");
    expect(styles).toMatch(/\.composer-surface-slot > \.scroll-to-bottom-anchor\s*\{[\s\S]*?top:\s*-50px;/);
    expect(styles).toMatch(/\.chat-pane > \.composer-dock\s*\{[^}]*grid-row:\s*2;/);
    expect(appSource).toContain('className="composer-dock"');
    expect(appSource).not.toContain('transcriptForMask.style.setProperty');
  });


});


describe("read-only conversation scroll wiring", () => {
  const preview = appSource.slice(appSource.indexOf("function SavedConversationPreview("), appSource.indexOf("type TranscriptViewProps"));
  it("shares the edit-mode viewport storage and restore path without using the live controller", () => {
    expect(preview).toContain("readSessionViewport(window.sessionStorage, directory, path)");
    expect(preview).toContain("persistSessionViewport(window.sessionStorage,");
    expect(preview).toContain("captureTranscriptViewportAnchor(transcript)");
    expect(preview).toContain("restoreViewport={restoreViewport}");
    expect(preview).toContain("onRestoreScroll={finishPreviewRestore}");
    expect(preview).toContain("onScroll={handlePreviewScroll}");
    expect(preview).toContain("savePreviewViewport(transcript)");
    expect(preview).not.toContain("scheduleScrollToBottom");
    expect(preview).not.toContain("setAutoScrollMode");
  });
  it("defaults unread histories to the bottom and renders a reader-local bottom button", () => {
    expect(preview).toMatch(/scrollTop:\s*0,\s*atBottom:\s*true/);
    expect(preview).toContain("shouldShowScrollToBottomButton(chatDistanceFromBottom(transcript))");
    expect(preview).toContain("onClick={jumpPreviewToBottom}");
    expect(styles).toMatch(/\.saved-conversation-transcript > \.scroll-to-bottom-anchor\s*\{[^}]*bottom:\s*16px;/);
  });
});
