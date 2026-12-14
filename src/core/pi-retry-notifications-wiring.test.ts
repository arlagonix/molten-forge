import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const app = fs.readFileSync(path.resolve("src/App.tsx"), "utf8");
const settings = fs.readFileSync(path.resolve("src/components/settings-view.tsx"), "utf8");
const rust = fs.readFileSync(path.resolve("src-tauri/src/lib.rs"), "utf8");
const caps = fs.readFileSync(path.resolve("src-tauri/capabilities/default.json"), "utf8");

describe("provider retry notice lifecycle", () => {
  it("dismisses transient notices when an assistant resumes or auto retry succeeds", () => {
    const reconnect = app.slice(app.indexOf('case "auto_retry_end"'), app.indexOf('case "summarization_retry_scheduled"'));
    expect(reconnect).toContain("if (success)");
    expect(reconnect).toContain("dismissRetryNotices()");
    const assistantResumption = app.slice(app.indexOf('case "message_start"'), app.indexOf('case "message_update"'));
    expect(assistantResumption).toContain("dismissRetryNotices()");
  });

  it("dismisses a stale provider retry before preparing or executing a resumed tool", () => {
    for (const marker of ['update?.type === "toolcall_start"', 'update?.type === "toolcall_end"', 'case "tool_execution_start"']) {
      const start = app.indexOf(marker);
      expect(start).toBeGreaterThan(-1);
      const branch = app.slice(start, app.indexOf("setGenerationStatus(", start));
      expect(branch).toContain("if (activeRetryId.current) dismissRetryNotices()");
    }
  });

  it("checks for a frozen bottom snapshot only on provider retry recovery without reader input", () => {
    const dismiss = app.slice(app.indexOf("const dismissRetryNotices ="), app.indexOf("const markRunningRuntimeInterrupted ="));
    expect(dismiss).toContain("const wasProviderRetry = activeRetryId.current !== null");
    expect(dismiss).toMatch(/if \(wasProviderRetry && frozenTranscriptItemsRef.current &&\s*!readerScrollLockRef.current && Date.now\(\) >= manualScrollInputUntilRef.current\) \{\s*recoverLiveTranscriptOnReturn\(\)/);
    expect(dismiss).not.toContain("jumpToChatBottom");
    const reconnect = app.slice(app.indexOf('case "auto_retry_end"'), app.indexOf('case "summarization_retry_scheduled"'));
    expect(reconnect).toContain('if (!success || id) setGenerationStatus(success ? "Composing" : "Retry failed")');
  });

  it("shares a Pi retry deadline between the row and status and keeps the run unsettled", () => {
    const retry = app.slice(app.indexOf('case "auto_retry_start"'), app.indexOf('case "auto_retry_end"'));
    expect(retry).toContain("retryDeadlineMs(delayMs, Date.now())");
    expect(retry).toContain('deadlineMs, separator: " in "');
    expect(retry).toContain("retryDeadlineMs: deadlineMs");
    expect(retry).toContain("retryRunPendingRef.current = true");
    expect(app).toContain("setStreamingState(runtime.busy || retryPending)");
    expect(app).toContain("retryRunPendingRef.current = false");
    expect(app).toContain("<GenerationStatusText status={generationStatus} />");
  });

  it("preserves a failed retry as an error and never boxes status into a runtime group", () => {
    expect(app).toContain('kind: "retry", title: "Retry failed"');
    expect(app).toContain('state: "error"');
  });
});

describe("native completion notification wiring", () => {
  it("is opt-in with a native permission request on enable", () => {
    expect(settings).toContain("Notify when a response finishes in the background");
    expect(app).toContain('getStoredBoolean(BACKGROUND_COMPLETION_NOTIFICATION_KEY, false)');
    expect(app).toContain("await requestPermission()");
  });

  it("checks actual window focus at the settled boundary, never on turn_end", () => {
    const handler = app.slice(app.indexOf('case "agent_settled"'), app.indexOf('case "message_start"'));
    expect(handler).toContain("getCurrentWindow().isFocused()");
    expect(handler).toContain("shouldNotifyForSettledRun");
    expect(handler).toContain("document.hasFocus()");
    const completion = handler.slice(handler.indexOf("const readForeground ="));
    expect(handler.indexOf("const readForeground =")).toBeGreaterThanOrEqual(0);
    expect(completion).not.toContain("viewingOtherConversation");
    expect(completion).not.toContain("browsedConversationRef");
    expect(handler).toMatch(/await isPermissionGranted\(\)\s*&& !await readForeground\(\)/);
    expect(handler).toContain("sendNotification(");
  });

  it("registers Tauri plugin with only necessary capabilities", () => {
    expect(rust).toContain(".plugin(tauri_plugin_notification::init())");
    expect(caps).toContain("notification:allow-notify");
    expect(caps).toContain("notification:allow-request-permission");
    expect(caps).not.toContain("notification:default");
  });
});


describe("background completion sound wiring", () => {
  it("enables sound by default independently from opt-in desktop toasts", () => {
    expect(app).toContain("BACKGROUND_COMPLETION_SOUND_KEY");
    expect(app).toContain("getStoredBoolean(BACKGROUND_COMPLETION_SOUND_KEY, true)");
    expect(settings).toContain("Play sound when background work finishes");
    expect(settings).toContain("checked={soundWhenBackground}");
    expect(settings).toContain("onSoundWhenBackgroundChange(event.target.checked)");
  });

  it("uses Pi settlement and native focus to play once, not each tool or intermediate turn", () => {
    const handler = app.slice(app.indexOf('case "agent_settled"'), app.indexOf('case "message_start"'));
    expect(handler).toContain("getCurrentWindow().isFocused()");
    expect(handler).toContain("shouldPlayCompletionSound");
    expect(handler).toContain('invoke<boolean>("play_completion_sound")');
    expect(handler).toContain("backgroundRunStartedRef.current = false;");
    expect(handler).toContain("silent: true");
    expect(rust).toContain("fn play_completion_sound() -> bool");
    expect(rust).toContain("MessageBeep");
    expect(rust).toContain("play_completion_sound,");
  });
});


describe("native taskbar activity", () => {
  const chrome = fs.readFileSync(path.resolve("src/components/use-taskbar-progress.ts"), "utf8");
  it("projects connected agent/direct Shell activity into the native indicator", () => {
    expect(app).toContain("useTaskbarProgress(connected && (isStreaming || isBashRunning))");
    expect(chrome).toContain("busy ? ProgressBarStatus.Indeterminate : ProgressBarStatus.None");
    expect(caps).toContain("core:window:allow-set-progress-bar");
  });
  it("signals completed work, not intermediate tool results or Stop", () => {
    const settled = app.slice(app.indexOf('case "agent_settled"'), app.indexOf('case "message_start"'));
    expect(settled).toContain("signalBackgroundCompletion(hadActiveResponse && !interruptInFlightRef.current && !providerAbortNeedsReconcile)");
    expect(app).toContain("signalBackgroundCompletion(record.success === true && record.data?.cancelled !== true)");
    expect(app).toContain("requestUserAttention(UserAttentionType.Informational)");
    expect(chrome).toContain("requestUserAttention(null)");
    expect(caps).toContain("core:window:allow-request-user-attention");
  });
});
