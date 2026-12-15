import { FolderIcon } from "./components/folder-icon";
import {
  ChangeEvent,
  CSSProperties,
  type Dispatch,
  FormEvent,
  KeyboardEvent,
  PointerEvent as ReactPointerEvent,
  WheelEvent as ReactWheelEvent,
  RefObject,
  ReactNode,
  TransitionEvent as ReactTransitionEvent,
  type SetStateAction,
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow, UserAttentionType } from "@tauri-apps/api/window";
import { useTaskbarProgress } from "./components/use-taskbar-progress";
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import { includeTranscriptTail, markdownFlowSpacing, shouldRenderAllTurns, stableTranscriptRowHeight, transcriptFlowSpacing, transcriptTurnGap, renderableTranscriptTurns } from "./core/transcript-flow";
import { ArrowUp, BookOpen, Brain, Check, CircleAlert, ChevronDown, ChevronLeft, ChevronRight, FilePenLine, FilePlus2, Image as ImageIcon, Loader2, Copy, GitFork, Menu, Paperclip, Plus, Puzzle, Settings, Square, Terminal, Wrench, X, RefreshCw } from "lucide-react";
import { SpeechHeaderActions, SpeechMessageAction } from "./modules/tts/ui";
import { speechModule, speechPlayer } from "./modules/tts/store";
import { finalSpeechCandidate, intermediateSpeechCandidate, type SpeechCandidate } from "./modules/tts/core";
import { ConversationSearch } from "./components/conversation-search";
import { searchConversation, nextConversationMatch } from "./core/conversation-search";
import { latestRegenerationPrompt, latestRegenerationTarget } from "./core/regenerate";
import { sessionBranchNavigation, sessionPathKey, type SessionBranchNavigation } from "./core/session-tree";
import { streamingToolIdentity, reconcileStreamingToolId, upsertStreamingToolInput, streamingToolInputText } from "./core/streaming-tool-identity";
import { useRetryCountdownLabel } from "./components/retry-countdown";
import { retryErrorPreview } from "./core/retry-error-preview";
import { retryDeadlineMs, type RetryCountdown } from "./core/retry-countdown";
import { MarkdownRenderer } from "./components/markdown-renderer";
import { AttachmentChip, InlineMessageImage } from "./components/attachment-chip";
import { MAX_ATTACHMENTS_PER_MESSAGE, MAX_WEBVIEW_ATTACHMENT_BYTES, composeAttachmentPrompt, parseAttachmentPrompt, supportsImageInput, uint8ToBase64, type ManagedAttachment } from "./core/attachments";
import { ModelSwitcher } from "./components/model-switcher";
import { MessageQueue } from "./components/message-queue";
import { QueueModeSelect } from "./components/queue-mode-select";
import { ThinkingLevelSelect } from "./components/thinking-level-select";
import { parseThinkingLevels, readPreferredThinking, writePreferredThinking, restoreThinkingPreference } from "./core/thinking-levels";
import { createPiUserMessageDelivery, normalizePiQueue, sendBehavior, resizeComposerTextarea, type PiQueue, type QueueDelivery } from "./core/message-queue";
import { ContextUsagePopover, type ContextUsageDetails } from "./components/context-usage-popover";
import { ProjectSessionSidebar } from "./components/project-session-sidebar";
import { SessionHeaderName } from "./components/session-header-name";
import { clearReloadViewport, persistReloadDraft, persistReloadViewport, persistSessionViewport, readReloadViewport, readSessionViewport, reloadViewportApplies, takeReloadDraft, type ReloadViewport } from "./core/reload-state";
import { captureTranscriptViewportAnchor, restoreTranscriptViewport } from "./core/transcript-viewport";
import { type ProjectSummary, projectKeyForSidebar, sortSessionsByActivity } from "./core/project-sidebar";
import { readLastProjectSessions, rememberLastProjectSession, writeLastProjectSessions } from "./core/project-history";
import { executeProjectSwitch } from "./core/project-switch-lifecycle";
import { conversationNavigation, isRuntimeSession, pendingRuntimeTitle } from "./core/background-session-browser";
import { requestFullHistory } from "./core/pi-history-rpc";
import { createPiDeltaCoalescer } from "./core/pi-delta-coalescer";
import { ToolDiffViewer, ToolWriteContentViewer } from "./components/tool-diff-viewer";
import { ToolOutputContent } from "./components/tool-text-viewer";
import { extensionOutputJson } from "./core/extension-output";
import { LoadingScreen } from "./components/loading-screen";
import { AnimatedWallpaper } from "./components/animated-wallpaper";
import { validateBackgroundMedia } from "./core/background-media";
import { PiStartupWelcome } from "./components/pi-startup-welcome";
import { PI_RELEASE_STATUS_KEY, parsePiReleaseStatus, type PiRelease } from "./core/pi-startup";
import { hasSystemPromptCommand, SystemPromptRequests } from "./core/pi-system-prompt";
import { SettingsView, type SettingsSection } from "./components/settings-view";
import { activeSemiCompactActivity, groupCompactActivityGroups, readTimelineMode, completedWorkDisclosure, keepInterruptedWorkOpen, firstUnsettledTurnIndex, isUnsettledWorkTurn, isLiveActivityTurn, lastTurnIndexByRun, shouldAnimateCompletedWork, summarizeCompactActivity, type TimelineMode } from "./core/timeline-detail";
import { isCompletionForeground, requestBackgroundCompletionAttention, shouldNotifyForSettledRun, shouldPlayCompletionSound } from "./core/response-notifications";
import { playCompletionSound, playBrowserCompletionSound } from "./core/completion-sound";
import { WindowControls } from "./components/window-controls";
import { ExtensionPromptPanel } from "./components/extension-prompt-panel";
import { ExtensionPromptQueue, parseExtensionPrompt, type ExtensionPrompt, type ExtensionPromptAnswer } from "./core/extension-prompts";
import { HoverMarqueeText } from "./components/hover-marquee-text";
import {
  FORCED_SCROLL_SETTLE_FRAMES,
  MANUAL_SCROLL_INPUT_MS,
  PROGRAMMATIC_SCROLL_GUARD_MS,
  STICKY_SCROLL_SETTLE_FRAMES,
  TOUCH_SCROLL_INPUT_MS,
  chatDistanceFromBottom,
  chatHasScrollableContent,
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
  targetAfterComposerResize,
} from "./core/chat-autoscroll";
import {
  THINKING_PREVIEW_INTERVAL_MS,
  displayedThinkingPreview,
  leadingThinkingPreview,
  lastThinkingPreviewLine,
  nextSampledThinkingLine,
  rollingThinkingPreview,
} from "./core/thinking-preview";
import {
  leadingActivityPreview,
  rollingActivityPreview,
} from "./core/activity-preview";
import backgroundMountainsDark from "./assets/background-mountains-dark.jpg";
import {
  backgroundImageAcceptValue,
  backgroundMediaKind,
  backgroundMediaBlob,
  readBackgroundPlaybackSettings,
  DEFAULT_BACKGROUND_PLAYBACK_SETTINGS,
  writeBackgroundPlaybackSettings,
  backgroundSizing,
  backgroundPosition,
  type BackgroundHorizontalAlignment,
  type BackgroundVerticalAlignment,
  type BackgroundFit,
  type BackgroundMediaKind,
  type BackgroundPlaybackSpeed,
  isSupportedBackgroundImage,
  readAppearanceSettings,
  readWallpaperOverlayPercent,
  readSurfaceBlur,
  writeSurfaceBlur,
  WALLPAPER_OVERLAY_STORAGE_KEY,
  DEFAULT_WALLPAPER_OVERLAY_PERCENT,
  resolveThemePreference,
  selectActiveBackgroundUrl,
  writeBackgroundImagesEnabled,
  writeThemePreference,
  type BackgroundTheme,
  type ThemePreference,
} from "./core/appearance";
import { clearStoredBackground, loadStoredBackground, saveStoredBackground, type StoredBackgroundImage } from "./core/background-store";
import {
  createSetModelRecord,
  findModelMatch,
  type ModelOption,
} from "./core/model-switcher";
import {
  INTERRUPT_ABORT_TIMEOUT_MS,
  INTERRUPT_CLEAR_QUEUE_TIMEOUT_MS,
  INTERRUPT_COMPACTION_RESTART_TIMEOUT_MS,
  INTERRUPT_IDLE_POLL_INTERVAL_MS,
  INTERRUPT_IDLE_SETTLE_TIMEOUT_MS,
  INTERRUPT_SYNC_TIMEOUT_MS,
  latestForkCandidate,
  mergeRecoveredPrompt,
  mergeRestoredQueuedText,
  queuedTextFromClearQueue,
  runtimeStateAfterInterrupt,
  unmatchedToolCallIds,
} from "./core/interruption-lifecycle";
import { applyExtensionStatus, applyExtensionWidget, extensionUiPlainText, normalizeExtensionWidget, piRuntimeSnapshot, visibleExtensionMessage, type ExtensionWidget } from "./core/pi-rpc-lifecycle";
import { deleteIdleSession } from "./core/session-deletion";
import { contextEstimateAfterCompaction, resolveContextUsage } from "./core/context-usage";
import { compactionSummaryText } from "./core/compaction-summary";
import { validSessionCost } from "./core/session-cost";
import { chatContentGeometry, chatResizeMarkerY } from "./core/chat-content-geometry";
import {
  readAppFontFamily,
  writeAppFontFamily,
  readAppLetterSpacing,
  writeAppLetterSpacing,
  DEFAULT_APP_LETTER_SPACING,
  normalizeLetterSpacing,
  type AppLetterSpacing,
  readAppFontSizes,
  writeAppFontSizes,
  DEFAULT_APP_FONT_SIZES,
  normalizeFontSize,
  type AppFontSizes,
  DEFAULT_UI_SCALE,
  readUiScale,
  writeUiScale,
  normalizeUiScale,
  type AppFontFamily,
} from "./core/ui-preferences";
import { diffSummary, previewEditDiff, toolDiffFromResult, writeContentFromArgs } from "./core/tool-diff";
import { assistantForkEntryId, historyRecordsFromSessionEntries, historyTranscriptItemId, piUserForkIdentity, userForkEntryId } from "./core/session-history";
import { assistantTokensPerSecond, averageConversationTps, formatAssistantTps } from "./core/message-throughput";
import { extractToolResultText } from "./core/tool-text";
import { displayedToolDescription, preserveToolDescriptionArgs } from "./core/tool-description";
import {
  compactionResultSummary,
  fileMutationToolSummary,
  mergeStreamingToolOutput,
  readToolSummary,
  readToolSummaryParts,
  terminalInputPreview,
} from "./core/tool-presentation";
import {
  assistantErrorMessage,
  historyAssistantErrorMessage,
  isAssistantAbortTerminal,
  isProviderAbortMessage,
  shouldSurfacePendingAssistantError,
} from "./core/pi-assistant-errors";
import { formatSessionDate } from "./core/session-display";
import {
  readRecentProjects,
  rememberRecentProject,
  writeRecentProjects,
} from "./core/recent-projects";
import {
  BUILT_INS,
  COMMAND_SOURCE_ORDER,
  TUI_ONLY,
  buildTranscriptTurns,
  isRenderableTranscriptItem,
  finalRequestMetadata,
  earlierSegmentRequestMetadata,
  directShellRequestId,
  turnResponseDurationMs,
  validPiModelDurationMs,
  formatResponseDuration,
  withFinalAssistantDuration,
  withAgentRunDuration,
  preserveAgentRunStart,
  commandSourceLabel,
  commandSourceRank,
  estimateTranscriptTurnHeight,
  findBlockIndexForOffset,
  groupTranscriptItems,
  segmentRuntimeGroupItems,
  resolveActivityExpanded,
  shouldFinalizeThinkingForAssistantEvent,
  shouldShowToolOutput,
  shouldShowToolPreview,
  interruptRunningRuntimeItems,
  normalizeThinkingContent,
  recoverFencedMarkdownTables,
  transcriptItemsShallowEqual,
  type CommandInfo,
  type TranscriptGroup,
  type TranscriptItem,
  type TranscriptTurn,
} from "./core/chat-logic";

type Json = Record<string, any>;

type PendingRpcResponse = {
  resolve: (record: Json) => void;
  reject: (error: Error) => void;
  timeoutId: number;
};

type PiModel = ModelOption;

type SessionInfo = {
  path: string;
  parentSessionPath?: string | null;
  id: string;
  name?: string | null;
  firstMessage?: string | null;
  timestamp?: string | null;
  activityTimestamp?: string | null;
  modifiedAt: number;
};

type BrowsedConversation = { cwd: string; session: SessionInfo | null; sessions: SessionInfo[] | null; loading: boolean; error: string | null };

type SessionStats = {
  sessionFile?: string;
  cost?: number;
  userMessages?: number;
  assistantMessages?: number;
  toolCalls?: number;
  toolResults?: number;
  totalMessages?: number;
  tokens?: {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
    total: number;
  };
  contextUsage?: {
    tokens: number | null;
    contextWindow: number;
    percent: number | null;
  };
};

type ContextBreakdown = {
  systemPromptTokens: number;
  toolDefinitionTokens: number;
  approximate: boolean;
};

type GenerationStatus = string | RetryCountdown;

type ExtensionNotice = {
  id: string;
  message: string;
  kind: "info" | "warning" | "error";
};

function rpcResponseText(data: unknown) {
  if (data == null) return "Completed successfully.";
  if (typeof data === "string") return data || "Completed successfully.";
  if (typeof data === "number" || typeof data === "boolean") return String(data);
  return `\`\`\`json\n${pretty(data)}\n\`\`\``;
}

const CHAT_WIDTH_STORAGE_KEY = "molten-forge-pi-chat-width";
const SIDEBAR_WIDTH_STORAGE_KEY = "molten-forge-pi-sidebar-width";
const SIDEBAR_COLLAPSED_STORAGE_KEY = "molten-forge-pi-sidebar-collapsed";
const LAST_WORKING_DIRECTORY_STORAGE_KEY = "molten-forge-pi-last-working-directory";
const AUTO_EXPAND_THINKING_STORAGE_KEY = "molten-forge-pi-auto-expand-thinking";
const TOOL_DESCRIPTIONS_STORAGE_KEY = "molten-forge-pi-tool-descriptions";
const AUTO_EXPAND_TOOLS_STORAGE_KEY = "molten-forge-pi-auto-expand-tools";
const TIMELINE_MODE_STORAGE_KEY = "molten-forge-pi-timeline-mode";
const BACKGROUND_COMPLETION_NOTIFICATION_KEY = "molten-forge-pi-notify-when-response-completes";
const BACKGROUND_COMPLETION_SOUND_KEY = "molten-forge-pi-sound-when-response-completes";
/* MF appearance surfaces: phase 2 */
function getInitialWallpaperOverlayPercent() {
  try {
    return readWallpaperOverlayPercent(window.localStorage);
  } catch {
    return DEFAULT_WALLPAPER_OVERLAY_PERCENT;
  }
}
const PREFERRED_MODEL_STORAGE_KEY = "molten-forge-pi-preferred-model";
const HISTORY_SYNC_TIMEOUT_MS = 60_000;
const READER_LAYOUT_INTERACTION_SELECTOR = '[data-reader-layout-interaction="true"]';
const DEFAULT_CHAT_WIDTH = 900;
const MIN_CHAT_WIDTH = 560;
const CHAT_SIDE_GUTTER = 48;
const DEFAULT_SIDEBAR_WIDTH = 260;
const MIN_SIDEBAR_WIDTH = 190;
const MAX_SIDEBAR_WIDTH = 520;
const DEFAULT_BACKGROUND_IMAGE_URLS: Record<BackgroundTheme, string> = {
  light: backgroundMountainsDark,
  dark: backgroundMountainsDark,
};

type CustomBackgroundView = { name: string; url: string; kind: BackgroundMediaKind };
type CustomBackgroundViews = Partial<Record<BackgroundTheme, CustomBackgroundView>>;

function getInitialAppearanceSettings() {
  try {
    return readAppearanceSettings(window.localStorage);
  } catch {
    return { theme: "system" as ThemePreference, backgroundImagesEnabled: true };
  }
}

function getInitialBackgroundPlaybackSettings() {
  try { return readBackgroundPlaybackSettings(window.localStorage); }
  catch { return { ...DEFAULT_BACKGROUND_PLAYBACK_SETTINGS }; }
}

function getSystemPrefersDark() {
  if (typeof window === "undefined" || !window.matchMedia) return true;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function getInitialAppFontFamily(): AppFontFamily {
  try {
    return readAppFontFamily(window.localStorage);
  } catch {
    return "mono";
  }
}

function getStoredWidth(key: string, fallback: number, min: number, max = Number.POSITIVE_INFINITY) {
  try {
    const stored = Number.parseInt(window.localStorage.getItem(key) ?? "", 10);
    if (Number.isFinite(stored) && stored >= min && stored <= max) return stored;
  } catch {
    // localStorage can be unavailable in unusual webview configurations.
  }
  return fallback;
}

function getInitialChatWidth() {
  return getStoredWidth(CHAT_WIDTH_STORAGE_KEY, DEFAULT_CHAT_WIDTH, MIN_CHAT_WIDTH);
}

function getInitialSidebarWidth() {
  return getStoredWidth(SIDEBAR_WIDTH_STORAGE_KEY, DEFAULT_SIDEBAR_WIDTH, MIN_SIDEBAR_WIDTH, MAX_SIDEBAR_WIDTH);
}

function getStoredWorkingDirectory() {
  try {
    return window.localStorage.getItem(LAST_WORKING_DIRECTORY_STORAGE_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

function getInitialRecentProjects() {
  try {
    return readRecentProjects(window.localStorage);
  } catch {
    return [];
  }
}

function persistWorkingDirectory(workingDirectory: string) {
  const value = workingDirectory.trim();
  if (!value) return;
  try {
    window.localStorage.setItem(LAST_WORKING_DIRECTORY_STORAGE_KEY, value);
  } catch {
    // Persistence is optional; the current session still works without localStorage.
  }
}

function getStoredBoolean(key: string, fallback: boolean) {
  try {
    const value = window.localStorage.getItem(key);
    if (value === "true") return true;
    if (value === "false") return false;
  } catch {
    // localStorage is optional.
  }
  return fallback;
}

function getStoredPreferredModel(): { provider: string; id: string } | null {
  try {
    const raw = window.localStorage.getItem(PREFERRED_MODEL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.provider === "string" && typeof parsed?.id === "string") return parsed;
  } catch {
    // Ignore malformed persisted UI state.
  }
  return null;
}

function persistPreferredModel(model: PiModel) {
  if (!model.provider || !model.id) return;
  try {
    window.localStorage.setItem(PREFERRED_MODEL_STORAGE_KEY, JSON.stringify({ provider: model.provider, id: model.id }));
  } catch {
    // Pi settings persistence still works if localStorage is unavailable.
  }
}

type ActivityDisplaySettings = {
  timelineMode: TimelineMode;
  autoExpandThinking: boolean;
  autoExpandTools: boolean;
  preferToolDescriptions: boolean;
};

const ActivityDisplaySettingsContext = createContext<ActivityDisplaySettings>({
  timelineMode: "compact",
  autoExpandThinking: true,
  autoExpandTools: true,
  preferToolDescriptions: false,
});

const WorkingDirectoryContext = createContext("");
const SearchTargetContext = createContext<string | null>(null);
const RegenerateTargetContext = createContext<string | null>(null);
const ASSISTANT_FORK_COMMAND = "mf-fork-at";
const TREE_NAVIGATION_COMMAND = "mf-tree-at";
const MessageActionsContext = createContext<{
  canFork: boolean;
  incognito?: boolean;
  canForkAssistant: boolean;
  onFork: (item: TranscriptItem) => void;
  canRegenerate: boolean;
  onRegenerate: () => void;
  branchNavigation: SessionBranchNavigation | null;
  onNavigateBranch: (entryId: string) => void;
} | null>(null);


function uid(prefix = "item") {
  return `${prefix}-${crypto.randomUUID()}`;
}

function extractText(message: any): string {
  if (!message) return "";
  if (typeof message.content === "string") return message.content;
  if (!Array.isArray(message.content)) return "";
  return message.content
    .filter((part: any) => part?.type === "text" && typeof part.text === "string")
    .map((part: any) => part.text)
    .join("");
}

function extractVisibleContent(content: any): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((part: any) => part?.type === "text" && typeof part.text === "string")
    .map((part: any) => part.text)
    .join("\n");
}

function pretty(value: unknown) {
  return JSON.stringify(value, null, 2);
}

function formatToolArgs(toolName: string, args: unknown): string {
  if (toolName === "bash" && args && typeof args === "object" && "command" in args) {
    const command = String((args as Record<string, unknown>).command ?? "");
    return command ? `$ ${command}` : pretty(args);
  }
  return pretty(args);
}

function formatToolExecution(toolName: string, args: unknown, output: string): string {
  const invocation = formatToolArgs(toolName, args);
  if (!output) return invocation;
  return `${invocation}\n\n${output}`;
}

function truncate(value: string, max = 58) {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function sessionTitle(session: SessionInfo) {
  return session.name?.trim() || truncate(session.firstMessage ?? "") || "New session";
}

function historyToTranscript(messages: any[]): TranscriptItem[] {
  let result: TranscriptItem[] = [];
  const toolsByCallId = new Map<string, number>();
  let runId: string | null | undefined;
  let runStartedAt: number | undefined;
  const push = (item: TranscriptItem) => result.push(item.kind === "user" || item.runId !== undefined || runId === undefined ? item : { ...item, runId });

  for (let messageIndex = 0; messageIndex < messages.length; messageIndex += 1) {
    const message = messages[messageIndex];
    if (!message || typeof message !== "object") continue;

    if (message.role === "__moltenForgeAgentRun") {
      if (message.phase === "start") {
        runId = message.id;
        runStartedAt = message.timestamp;
      } else if (message.phase === "settled" && runId === message.id) {
        if (typeof runId === "string" && runStartedAt !== undefined) {
          result = withAgentRunDuration(result, runId, Math.max(0, message.timestamp - runStartedAt));
        }
        runId = null;
        runStartedAt = undefined;
      }
      continue;
    }
    if (message.role === "user") {
      const text = extractVisibleContent(message.content);
      if (text) {
        const parsed = parseAttachmentPrompt(text);
        push({
          id: historyTranscriptItemId("history-user", message.__mfEntryId) ?? uid("history-user"), kind: "user", ...parsed,
          entryId: typeof message.__mfEntryId === "string" ? message.__mfEntryId : undefined,
          timestamp: message.timestamp ?? message.__mfEntryTimestamp,
        });
      }
      continue;
    }

    if (message.role === "assistant") {
      const abortTerminal = isAssistantAbortTerminal(message);
      const assistantFailure = assistantErrorMessage(message);
      const historyFailure = assistantFailure
        ? historyAssistantErrorMessage(messages, messageIndex)
        : null;
      // Pi keeps failed retry attempts in raw session history. Do not restore
      // those superseded attempts as terminal errors; live retry UI already
      // represents them, and only the final unsuperseded failure belongs in
      // the restored conversation.
      if (assistantFailure && !historyFailure) continue;

      const text = extractText(message);
      const modelRequestId = `history-request-${messageIndex}`;
      const runtimeMetadata = !text && !abortTerminal ? {
        modelRequestId,
        model: typeof message.model === "string" ? message.model : undefined,
        provider: typeof message.provider === "string" ? message.provider : undefined,
        modelOutputTokens: message.usage?.output,
        modelStopReason: message.stopReason,
      } : {};
      const content = Array.isArray(message.content) ? message.content : [];
      const toolCalls = content.filter((part: any) => part?.type === "toolCall");
      const batchId = toolCalls.length ? `history-batch-${messageIndex}` : undefined;
      const thinking = content
        .filter((part: any) => part?.type === "thinking" && typeof part.thinking === "string")
        .map((part: any) => part.thinking)
        .join("\n\n");
      if (thinking) {
        push({
          id: historyTranscriptItemId("history-thinking", message.__mfEntryId) ?? uid("history-thinking"),
          kind: "thinking",
          ...runtimeMetadata,
          title: "Thinking",
          text: thinking,
          timestamp: message.timestamp,
          modelDurationMs: validPiModelDurationMs(message.durationMs),
          state: "done",
        });
      }

      for (const part of toolCalls) {
        const callId = String(part.id ?? uid("tool"));
        const item: TranscriptItem = {
          id: `history-tool-${callId}`,
          kind: "tool",
          ...runtimeMetadata,
          title: String(part.name ?? "tool"),
          text: "",
          toolInput: formatToolArgs(String(part.name ?? "tool"), part.arguments ?? {}),
          toolOutput: "",
          toolArgs: part.arguments ?? {},
          toolDiff: /^edit$/i.test(String(part.name ?? "tool")) ? previewEditDiff(part.arguments ?? {}) : undefined,
          toolCallId: callId,
          toolBatchId: batchId,
          timestamp: message.timestamp,
          modelDurationMs: validPiModelDurationMs(message.durationMs),
          state: abortTerminal ? "interrupted" : "done",
        };
        toolsByCallId.set(callId, result.length);
        push(item);
      }

      if (text || abortTerminal) push({
        id: historyTranscriptItemId("history-assistant", message.__mfEntryId) ?? uid("history-assistant"), kind: "assistant", text,
        state: abortTerminal ? "interrupted" : undefined,
        entryId: typeof message.__mfEntryId === "string" ? message.__mfEntryId : undefined,
        timestamp: message.timestamp ?? message.__mfEntryTimestamp,
        modelRequestId,
        modelDurationMs: validPiModelDurationMs(message.durationMs),
        model: typeof message.model === "string" ? message.model : undefined,
        provider: typeof message.provider === "string" ? message.provider : undefined,
        modelOutputTokens: message.usage?.output,
        modelStopReason: message.stopReason,
      });
      if (historyFailure) {
        push({
          id: historyTranscriptItemId("history-error", message.__mfEntryId) ?? uid("history-error"),
          kind: "error",
          title: "Error",
          text: historyFailure,
        });
      }
      continue;
    }

    if (message.role === "toolResult") {
      const callId = String(message.toolCallId ?? message.id ?? "");
      const output = extractToolResultText(message);
      const existingIndex = callId ? toolsByCallId.get(callId) : undefined;
      if (existingIndex !== undefined) {
        const existing = result[existingIndex];
        const resultDiff = toolDiffFromResult(existing.title ?? "tool", existing.toolArgs, message.details, Boolean(message.isError));
        result[existingIndex] = {
          ...existing,
          toolOutput: output,
          toolResultDetails: message.details,
          toolDiff: message.isError ? resultDiff : (resultDiff ?? existing.toolDiff),
          toolExecutionStarted: true,
          completedAt: message.timestamp ?? message.__mfEntryTimestamp,
          state: existing.state === "interrupted"
            ? "interrupted"
            : message.isError
              ? "error"
              : "done",
        };
      } else {
        push({
          id: historyTranscriptItemId("history-tool-result", message.__mfEntryId) ?? uid("history-tool-result"),
          kind: "tool",
          title: String(message.toolName ?? "tool"),
          text: "",
          toolInput: "",
          toolOutput: output,
          toolArgs: undefined,
          toolResultDetails: message.details,
          toolDiff: toolDiffFromResult(String(message.toolName ?? "tool"), undefined, message.details, Boolean(message.isError)),
          toolCallId: callId || undefined,
          toolExecutionStarted: true,
          completedAt: message.timestamp ?? message.__mfEntryTimestamp,
          state: message.isError ? "error" : "done",
        });
      }
      continue;
    }

    if (message.role === "bashExecution") {
      push({
        id: historyTranscriptItemId("history-shell", message.__mfEntryId) ?? uid("history-shell"),
        kind: "tool",
        title: "shell", runtimeRole: "user-shell", runId: null,
        text: "",
        toolInput: String(message.command ?? ""),
        toolExecutionStarted: true,
        toolOutput: String(message.output ?? ""),
        state: message.cancelled
          ? "interrupted"
          : (typeof message.exitCode === "number" && message.exitCode !== 0)
            ? "error"
            : "done",
      });
      continue;
    }

    if (message.role === "__moltenForgeCompactionEntry") {
      const details = message.details && typeof message.details === "object" ? message.details : {};
      const after = message.estimatedTokensAfter ?? details.estimatedTokensAfter;
      push({
        id: typeof message.id === "string" ? `history-compaction-${message.id}` : uid("history-compaction"),
        kind: "tool",
        title: "compact",
        text: "",
        toolInput: "Context compaction",
        toolOutput: compactionResultSummary(message.tokensBefore, after),
        compactionSummary: compactionSummaryText(message.summary),
        state: "done",
        runtimeRole: "session-maintenance",
      });
      continue;
    }

    // A compactionSummary message is replacement context for the model, not a
    // historical chat row. Full-history restoration uses top-level compaction
    // entries from get_entries and renders those as normal compact tool blocks.
    if (message.role === "compactionSummary") continue;

    if (message.role === "branchSummary") {
      push({
        id: historyTranscriptItemId("history-summary", message.__mfEntryId) ?? uid("history-summary"),
        kind: "system",
        title: "Branch summary",
        text: String(message.summary ?? ""),
      });
      continue;
    }

    const customMessage = visibleExtensionMessage(message);
    if (customMessage) push({ id: historyTranscriptItemId("history-custom", message.__mfEntryId) ?? uid("history-custom"), ...customMessage });
  }

  return result;
}


function PlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 11a8 8 0 1 0-2.34 5.66" /><path d="M20 4v7h-7" />
    </svg>
  );
}

function BrainIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9.5 4.5A3.5 3.5 0 0 0 6 8v.3A3.5 3.5 0 0 0 4.5 15H5a3.5 3.5 0 0 0 4.5 3.35V4.5Z" />
      <path d="M14.5 4.5A3.5 3.5 0 0 1 18 8v.3A3.5 3.5 0 0 1 19.5 15H19a3.5 3.5 0 0 1-4.5 3.35V4.5Z" />
      <path d="M9.5 9H7.75M14.5 9h1.75M9.5 14H7.75M14.5 14h1.75" />
    </svg>
  );
}

function TerminalIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 7 4 4-4 4" /><path d="M11 17h8" />
    </svg>
  );
}

function WrenchIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14.7 6.3a4 4 0 0 0-5 5L4 17l3 3 5.7-5.7a4 4 0 0 0 5-5l-2.2 2.2-3-3Z" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="8" y="8" width="11" height="11" rx="2" />
      <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
    </svg>
  );
}

function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={expanded ? "m6 9 6 6 6-6" : "m9 18 6-6-6-6"} />
    </svg>
  );
}

function HoverSwapActivityIcon({
  icon: Icon,
  hoverIcon: HoverIcon,
  spinning = false,
}: {
  icon: typeof Brain;
  hoverIcon: typeof Brain;
  spinning?: boolean;
}) {
  return (
    <span className="activity-icon activity-hover-icon" aria-hidden="true">
      <Icon className={spinning ? "activity-base-icon activity-spinner-icon" : "activity-base-icon"} size={14} />
      <HoverIcon className="activity-expand-icon" size={14} />
    </span>
  );
}


type ComposerProps = {
  commands: CommandInfo[];
  connected: boolean;
  isStreaming: boolean;
  isBashRunning: boolean;
  inputBlocked: boolean;
  waitingForExtensionInput?: boolean;
  typographyKey: string;
  modelSelection?: ReactNode;
  thinkingSelection?: ReactNode;
  contextControl?: ReactNode;
  draftSetterRef: { current: Dispatch<SetStateAction<string>> };
  workingDirectory: string;
  sessionPath: string | null;
  incognito?: boolean;
  readerOnly?: boolean;
  onSubmitRaw: (value: string, attachments: ManagedAttachment[], deliveryMode: QueueDelivery) => void | boolean | Promise<void | boolean>;
  onAbort: () => void | Promise<void>;
  onAbortBash: () => void | Promise<void>;
  onComposerResize: (resize: () => void) => void;
};

const Composer = memo(function Composer({
  commands,
  connected,
  isStreaming,
  isBashRunning,
  inputBlocked,
  waitingForExtensionInput = false,
  typographyKey,
  modelSelection,
  thinkingSelection,
  contextControl,
  draftSetterRef,
  workingDirectory,
  sessionPath,
  incognito = false,
  readerOnly = false,
  onSubmitRaw,
  onAbort,
  onAbortBash,
  onComposerResize,
}: ComposerProps) {
  const [deliveryMode, setDeliveryMode] = useState<QueueDelivery>(() => {
    try { return window.localStorage.getItem("mf-pi-queue-delivery") === "followUp" ? "followUp" : "steer"; }
    catch { return "steer"; }
  });
  useEffect(() => {
    try { window.localStorage.setItem("mf-pi-queue-delivery", deliveryMode); } catch {}
  }, [deliveryMode]);
  const [input, setInput] = useState(() => {
    if (incognito) return "";
    try { return takeReloadDraft(window.sessionStorage, workingDirectory, sessionPath); }
    catch { return ""; }
  });
  const inputRef = useRef(input);
  inputRef.current = input;
  useEffect(() => {
    if (incognito) return;
    const persistDraftBeforeReload = () => {
      try { persistReloadDraft(window.sessionStorage, { cwd: workingDirectory, session: sessionPath, value: inputRef.current }); } catch {}
    };
    window.addEventListener("beforeunload", persistDraftBeforeReload);
    return () => window.removeEventListener("beforeunload", persistDraftBeforeReload);
  }, [workingDirectory, sessionPath, incognito]);
  const [attachments, setAttachments] = useState<ManagedAttachment[]>([]);
  const [attachmentPending, setAttachmentPending] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);
  const attachmentCountRef = useRef(0);
  const stagingRef = useRef(false);
  const lastNativeDropRef = useRef<{ paths: string; time: number } | null>(null);
  const attachmentMenuRef = useRef<HTMLDivElement | null>(null);
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const textareaMeasureRef = useRef<HTMLTextAreaElement | null>(null);
  const commandMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    draftSetterRef.current = setInput;
    return () => { draftSetterRef.current = () => {}; };
  }, [draftSetterRef]);

  const suggestions = useMemo(() => {
    if (waitingForExtensionInput || !input.startsWith("/") || input.includes(" ")) return [];
    const prefix = input.slice(1).toLowerCase();
    return commands.filter((command) => command.name.toLowerCase().startsWith(prefix));
  }, [commands, input, waitingForExtensionInput]);

  const groupedSuggestions = useMemo(() => {
    return COMMAND_SOURCE_ORDER
      .map((source) => ({
        source,
        commands: suggestions
          .map((command, index) => ({ command, index }))
          .filter((entry) => entry.command.source === source),
      }))
      .filter((group) => group.commands.length > 0);
  }, [suggestions]);

  useEffect(() => {
    setSuggestionIndex(0);
  }, [input, suggestions.length]);

  useEffect(() => {
    if (!suggestions.length) return;
    requestAnimationFrame(() => {
      const menu = commandMenuRef.current;
      const selected = menu?.querySelector<HTMLElement>(`[data-command-index="${suggestionIndex}"]`);
      if (!menu || !selected) return;
      const menuRect = menu.getBoundingClientRect();
      const selectedRect = selected.getBoundingClientRect();
      const stickyHeadingClearance = 34;
      if (selectedRect.top < menuRect.top + stickyHeadingClearance) {
        menu.scrollTop -= (menuRect.top + stickyHeadingClearance) - selectedRect.top;
      } else if (selectedRect.bottom > menuRect.bottom) {
        menu.scrollTop += selectedRect.bottom - menuRect.bottom;
      }
    });
  }, [suggestionIndex, suggestions.length]);

  const syncTextareaHeight = useCallback(() => {
    const textarea = textareaRef.current;
    const measure = textareaMeasureRef.current;
    if (textarea && measure && !waitingForExtensionInput) resizeComposerTextarea(textarea, onComposerResize, measure);
  }, [onComposerResize, waitingForExtensionInput]);

  useLayoutEffect(() => {
    syncTextareaHeight();
  }, [input, syncTextareaHeight]);

  // Font and tracking changes can rewrap a draft without changing its width.
  useEffect(() => {
    const frame = window.requestAnimationFrame(syncTextareaHeight);
    return () => window.cancelAnimationFrame(frame);
  }, [typographyKey, syncTextareaHeight]);

  // Rewrap on real width changes (including chat-width controls) and update
  // the cap on pane resize. A textarea height-only notification is not a
  // reason to measure again or to scroll the transcript.
  useEffect(() => {
    const textarea = textareaRef.current;
    const pane = textarea?.closest<HTMLElement>(".chat-pane");
    if (!textarea || !pane) return;
    let width = textarea.getBoundingClientRect().width;
    let paneHeight = pane.clientHeight;
    const sync = () => {
      const nextWidth = textarea.getBoundingClientRect().width;
      const nextPaneHeight = pane.clientHeight;
      if (nextWidth === width && nextPaneHeight === paneHeight) return;
      width = nextWidth;
      paneHeight = nextPaneHeight;
      syncTextareaHeight();
    };
    const observer = new ResizeObserver(sync);
    observer.observe(pane);
    observer.observe(textarea);
    return () => observer.disconnect();
  }, [syncTextareaHeight]);

  // All asynchronous file staging lives in Composer, away from App/TranscriptView.
  const addNativePaths = useCallback(async (paths: string[]) => {
    if (incognito || !paths.length || stagingRef.current) return;
    stagingRef.current = true;
    setAttachmentPending(true);
    setAttachmentError(null);
    try {
      for (const sourcePath of paths) {
        if (attachmentCountRef.current >= MAX_ATTACHMENTS_PER_MESSAGE) {
          throw new Error(`Maximum ${MAX_ATTACHMENTS_PER_MESSAGE} attachments per message`);
        }
        attachmentCountRef.current++;
        try {
          const staged = await invoke<ManagedAttachment>("stage_attachment_path", { sourcePath });
          setAttachments((current) => [...current, staged]);
        } catch (error) {
          attachmentCountRef.current--;
          throw error;
        }
      }
    } catch (error) { setAttachmentError(String(error)); }
    finally { stagingRef.current = false; setAttachmentPending(false); }
  }, [incognito]);

  const addBrowserFiles = useCallback(async (files: File[]) => {
    if (incognito || !files.length || stagingRef.current) return;
    stagingRef.current = true;
    setAttachmentPending(true);
    setAttachmentError(null);
    try {
      for (const file of files) {
        if (attachmentCountRef.current >= MAX_ATTACHMENTS_PER_MESSAGE) {
          throw new Error(`Maximum ${MAX_ATTACHMENTS_PER_MESSAGE} attachments per message`);
        }
        if (file.size > MAX_WEBVIEW_ATTACHMENT_BYTES) throw new Error(`${file.name}: 16 MB clipboard/drop size limit`);
        attachmentCountRef.current++;
        try {
          const bytes = Array.from(new Uint8Array(await file.arrayBuffer()));
          const staged = await invoke<ManagedAttachment>("stage_attachment_bytes", {
            fileName: file.name || `pasted-image-${Date.now()}.png`, mimeType: file.type, bytes,
          });
          setAttachments((current) => [...current, staged]);
        } catch (error) {
          attachmentCountRef.current--;
          throw error;
        }
      }
    } catch (error) { setAttachmentError(String(error)); }
    finally { stagingRef.current = false; setAttachmentPending(false); }
  }, [incognito]);

  const pickAttachments = useCallback(async (imagesOnly: boolean) => {
    setAttachmentMenuOpen(false);
    if (incognito || stagingRef.current) return;
    stagingRef.current = true;
    setAttachmentPending(true);
    setAttachmentError(null);
    try {
      const picked = await invoke<ManagedAttachment[]>("pick_attachments", { imagesOnly });
      const free = Math.max(0, MAX_ATTACHMENTS_PER_MESSAGE - attachmentCountRef.current);
      const kept = picked.slice(0, free);
      attachmentCountRef.current += kept.length;
      setAttachments((current) => [...current, ...kept]);
      for (const unused of picked.slice(free)) {
        void invoke("discard_attachment", { attachmentPath: unused.path });
      }
      if (picked.length > free) setAttachmentError(`Maximum ${MAX_ATTACHMENTS_PER_MESSAGE} attachments per message`);
    } catch (error) { setAttachmentError(String(error)); }
    finally { stagingRef.current = false; setAttachmentPending(false); }
  }, [incognito]);

  const removeAttachment = useCallback((attachment: ManagedAttachment) => {
    setAttachments((current) => current.filter((item) => item.id !== attachment.id));
    attachmentCountRef.current = Math.max(0, attachmentCountRef.current - 1);
    void invoke("discard_attachment", { attachmentPath: attachment.path }).catch((error) => setAttachmentError(String(error)));
  }, []);

  useEffect(() => {
    if (readerOnly || waitingForExtensionInput) return;
    let disposed = false;
    let stop: (() => void) | undefined;
    // Native OS drag/drop does not always generate DOM drop events in a Tauri webview.
    void getCurrentWebview().onDragDropEvent((event) => {
      if (disposed || event.payload.type !== "drop") return;
      // Some Tauri/WebView2 builds emit the same OS drop twice with different
      // event IDs. Dedupe identical paths briefly, without suppressing later drops.
      const paths = JSON.stringify(event.payload.paths);
      const time = Date.now();
      if (lastNativeDropRef.current?.paths === paths && time - lastNativeDropRef.current.time < 1500) return;
      lastNativeDropRef.current = { paths, time };
      void addNativePaths(event.payload.paths);
    }).then((unlisten) => { if (disposed) unlisten(); else stop = unlisten; })
      .catch((error) => console.warn("Native attachment drag/drop unavailable", error));
    return () => { disposed = true; stop?.(); };
  }, [addNativePaths, readerOnly, waitingForExtensionInput]);

  useEffect(() => {
    if (!attachmentMenuOpen) return;
    const onEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setAttachmentMenuOpen(false);
    };
    document.addEventListener("keydown", onEscape);
    const dismiss = (event: PointerEvent) => {
      if (!attachmentMenuRef.current?.contains(event.target as Node)) setAttachmentMenuOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => { document.removeEventListener("pointerdown", dismiss); document.removeEventListener("keydown", onEscape); };
  }, [attachmentMenuOpen]);

  const send = useCallback((rawValue: string) => {
    if (!connected || isBashRunning || inputBlocked || attachmentPending || (!rawValue.trim() && !attachments.length)) return;
    const submitted = [...attachments];
    setInput("");
    setAttachments([]);
    attachmentCountRef.current = 0;
    setSuggestionIndex(0);
    setAttachmentError(null);
    void Promise.resolve(onSubmitRaw(rawValue, submitted, deliveryMode)).then((accepted) => {
      if (accepted === false) {
        // A rejected Pi prompt must not silently lose the staged image/files.
        setInput((current) => current ? `${rawValue}\n${current}` : rawValue);
        setAttachments((current) => [...submitted, ...current]);
        attachmentCountRef.current += submitted.length;
        setAttachmentError("Message was not accepted by Pi. Attachments restored.");
      }
    }).catch((error) => {
      setInput((current) => current ? `${rawValue}\n${current}` : rawValue);
      setAttachments((current) => [...submitted, ...current]);
      attachmentCountRef.current += submitted.length;
      setAttachmentError(String(error));
    });
  }, [attachments, attachmentPending, connected, inputBlocked, isBashRunning, onSubmitRaw, deliveryMode]);

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    send(input);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && (isBashRunning || inputBlocked)) {
      event.preventDefault();
      return;
    }

    if (isStreaming && input.trim() === "/abort" && event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      setInput("");
      setSuggestionIndex(0);
      void onAbort();
      return;
    }

    if (suggestions.length > 0) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSuggestionIndex((current) => (current + 1) % suggestions.length);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setSuggestionIndex((current) => (current - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        const selected = suggestions[Math.min(suggestionIndex, suggestions.length - 1)];
        if (selected) send(`/${selected.name}`);
        return;
      }
    }

    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <>
      {suggestions.length > 0 && (
        <div className="command-menu" ref={commandMenuRef}>
          {groupedSuggestions.map((group) => (
            <section className="command-menu-group" key={group.source}>
              <div className="command-menu-heading">{commandSourceLabel(group.source)}</div>
              {group.commands.map(({ command, index }) => (
                <button
                  key={`${command.source}:${command.name}`}
                  data-command-index={index}
                  className={index === suggestionIndex ? "selected" : ""}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => send(`/${command.name}`)}
                >
                  <code>/{command.name}</code>
                  <span>{command.description ?? command.source}</span>
                </button>
              ))}
            </section>
          ))}
        </div>
      )}
      <form
        className={`composer ${input.trimStart().startsWith("!") ? "composer-bash-mode" : ""}`.trim()}
        hidden={waitingForExtensionInput}
        onSubmit={submit}
        onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); }}
        onDrop={(event) => {
          if (event.dataTransfer.files.length) {
            event.preventDefault();
            void addBrowserFiles(Array.from(event.dataTransfer.files));
          }
        }}
      >
        {(attachments.length > 0 || attachmentPending) && (
          <div className="composer-attachments" aria-label="Attachments">
            {attachments.map((attachment) => <AttachmentChip key={attachment.id} attachment={attachment} onRemove={() => removeAttachment(attachment)} />)}
            {attachmentPending && <div className="attachment-loading"><Loader2 size={16} className="spin" /> Adding…</div>}
          </div>
        )}
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={onKeyDown}
          onPaste={(event) => {
            const files = Array.from(event.clipboardData.files);
            if (files.length) {
              event.preventDefault();
              void addBrowserFiles(files);
            }
          }}
          readOnly={waitingForExtensionInput}
          placeholder={waitingForExtensionInput ? "Answer the extension question above…" : "Message Pi or type /command…"}
          rows={1}
          autoFocus
        />
        <textarea ref={textareaMeasureRef} className="composer-measure" rows={1} readOnly tabIndex={-1} aria-hidden="true" inert />
        <div className="composer-actions">
          <div className="composer-left-actions">
            <div className="attachment-menu-root" ref={attachmentMenuRef}>
              <button type="button" className="attachment-add-button" aria-label="Add attachment" title={incognito ? "Attachments are disabled in incognito to avoid storing file copies" : "Add attachment"} aria-expanded={attachmentMenuOpen} disabled={attachmentPending || incognito} onClick={() => setAttachmentMenuOpen((open) => !open)}><Plus size={19} /></button>
              {attachmentMenuOpen && (
                <div className="attachment-menu">
                  <button type="button" onClick={() => void pickAttachments(true)}><ImageIcon size={17} /> Add image</button>
                  <button type="button" onClick={() => void pickAttachments(false)}><Paperclip size={17} /> Upload file</button>
                </div>
              )}
            </div>
            {attachmentError && <span className="attachment-error" title={attachmentError}>{attachmentError}</span>}
            <QueueModeSelect value={deliveryMode} onChange={setDeliveryMode} />
            {modelSelection}
            {thinkingSelection}
          </div>
          <div className="composer-right-actions">
            {contextControl}
            {isStreaming && !isBashRunning && (
              <button className="primary send-button" type="submit"
                disabled={(!input.trim() && !attachments.length) || inputBlocked || attachmentPending}
                title={deliveryMode === "steer" ? "Queue steering message" : "Queue follow-up message"}
                aria-label={deliveryMode === "steer" ? "Queue steering message" : "Queue follow-up message"}>
                <ArrowUp size={20} strokeWidth={2.2} />
              </button>
            )}
            {isStreaming || isBashRunning ? (
              <button
                className="primary send-button stop-generation-button"
                type="button"
                onClick={() => void (isBashRunning ? onAbortBash() : onAbort())}
                title={isBashRunning ? "Stop shell command" : "Stop generation"}
                aria-label={isBashRunning ? "Stop shell command" : "Stop generation"}
              >
                <Square size={15} strokeWidth={2.2} fill="currentColor" />
              </button>
            ) : (
              <button className="primary send-button" type="submit" disabled={(!input.trim() && !attachments.length) || !connected || inputBlocked || attachmentPending} title="Send message" aria-label="Send message">
                <ArrowUp size={20} strokeWidth={2.2} />
              </button>
            )}
          </div>
        </div>
      </form>
    </>
  );
});

function MoltenForgeGenerationSpinner() {
  return (
    <span className="generating-radix-spinner" role="status" aria-label="Loading">
      {Array.from({ length: 8 }, (_, index) => (
        <span
          key={index}
          className="generating-radix-spinner-leaf"
          style={{ "--spinner-index": index, opacity: 0.28 + index * 0.09 } as CSSProperties}
        />
      ))}
    </span>
  );
}


export default function App() {
  const [cwd, setCwd] = useState(getStoredWorkingDirectory);
  const pendingReloadViewportRef = useRef<ReloadViewport | null>((() => {
    try { return readReloadViewport(window.sessionStorage); } catch { return null; }
  })());
  const [reloadViewport, setReloadViewport] = useState<ReloadViewport | null>(pendingReloadViewportRef.current);
  const [recentProjects, setRecentProjects] = useState(getInitialRecentProjects);
  const [discoveredProjects, setDiscoveredProjects] = useState<ProjectSummary[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState(false);
  const projectSwitchInFlightRef = useRef(false);
  const lastProjectSessionsRef = useRef<Record<string, string>>((() => {
    try { return readLastProjectSessions(window.localStorage); } catch { return {}; }
  })());
  const [piVersion, setPiVersion] = useState<string | null>(null);
  const [piRelease, setPiRelease] = useState<PiRelease | null>(null);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [switchingFolder, setSwitchingFolder] = useState(false);
  const [loadingSessionPath, setLoadingSessionPath] = useState<string | null>(null);
  const [items, setItems] = useState<TranscriptItem[]>([]);
  const [frozenTranscriptItems, setFrozenTranscriptItems] = useState<TranscriptItem[] | null>(null);
  const [autoScrollEnabled, setAutoScrollEnabled] = useState(true);
  const [showScrollToBottomButton, setShowScrollToBottomButton] = useState(false);
  const [visualFlushSettling, setVisualFlushSettling] = useState(false);
  const [foregroundRefreshToken, setForegroundRefreshToken] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const restoreOnNextHistoryRef = useRef(false);
  const [commands, setCommands] = useState<CommandInfo[]>([]);
  const [models, setModels] = useState<PiModel[]>([]);
  const [currentModel, setCurrentModel] = useState<PiModel | null>(null);
  const [currentThinking, setCurrentThinking] = useState<string | null>(null);
  const thinkingModelKey = currentModel ? `${currentModel.provider}/${currentModel.id}` : "";
  const [thinkingOptions, setThinkingOptions] = useState<{ modelKey: string; levels: string[] } | null>(null);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [sessionView, setSessionView] = useState<"threaded" | "flat">(() => {
    try { return window.localStorage.getItem("mf-session-view") === "flat" ? "flat" : "threaded"; } catch { return "threaded"; }
  });
  useEffect(() => { try { window.localStorage.setItem("mf-session-view", sessionView); } catch {} }, [sessionView]);
  const [incognito, setIncognito] = useState(false);
  const incognitoRef = useRef(false);
  const setRuntimeIncognito = (value: boolean) => { incognitoRef.current = value; setIncognito(value); };
  const [branchNavigation, setBranchNavigation] = useState<SessionBranchNavigation | null>(null);
  const branchRefreshNeededRef = useRef(false);
  const [activeSessionPath, setActiveSessionPath] = useState<string | null>(null);
  const activeSessionPathRef = useRef(activeSessionPath);
  activeSessionPathRef.current = activeSessionPath;
  const activeSessionIdRef = useRef<string | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [activeSessionName, setActiveSessionName] = useState<string | null>(null);
  // The reader owns no runtime state. Keep Pi's live transcript and composer
  // mounted even when the user is reading another conversation.
  const [browsedConversation, setBrowsedConversation] = useState<BrowsedConversation | null>(null);
  const browsedConversationRef = useRef<BrowsedConversation | null>(null);
  const browseRequestRef = useRef(0);
  const setConversationBrowser = useCallback((view: BrowsedConversation | null) => {
    browseRequestRef.current += 1;
    // Also guard project-browser auto-selection, not only sidebar clicks.
    const nextView = !incognitoRef.current && view?.session && isRuntimeSession({ path: activeSessionPathRef.current, id: activeSessionIdRef.current }, view.session) ? null : view;
    browsedConversationRef.current = nextView;
    setBrowsedConversation(nextView);
  }, []);
  useEffect(() => { if (!connected) setConversationBrowser(null); }, [connected, setConversationBrowser]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isBashRunning, setIsBashRunning] = useState(false);
  useTaskbarProgress(connected && (isStreaming || isBashRunning));
  const [inputBlocked, setInputBlocked] = useState(false);
  const [generationStatus, setGenerationStatus] = useState<GenerationStatus | null>(null);
  const [extensionDialog, setExtensionDialog] = useState<ExtensionPrompt | null>(null);
  const extensionPrompts = useRef(new ExtensionPromptQueue());
  const [status, setStatus] = useState<Record<string, string>>({});
  const [extensionWidgets, setExtensionWidgets] = useState<Record<string, ExtensionWidget>>({});
  const [extensionNotice, setExtensionNotice] = useState<ExtensionNotice | null>(null);
  const [startupError, setStartupError] = useState<string | null>(null);
  const [missingProjectPath, setMissingProjectPath] = useState<string | null>(null);
  const [sessionStats, setSessionStats] = useState<SessionStats | null>(null);
  const [postCompactionContextEstimate, setPostCompactionContextEstimate] = useState<number | null>(null);
  const [contextBreakdown, setContextBreakdown] = useState<ContextBreakdown | null>(null);
  const [chatWidth, setChatWidth] = useState(getInitialChatWidth);
  const [sidebarWidth, setSidebarWidth] = useState(getInitialSidebarWidth);
  const [sidebarVisible, setSidebarVisible] = useState(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) !== "true";
    } catch {
      return true;
    }
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const finalSpeechRef = useRef<SpeechCandidate | null>(null);
  // Background/read-only chat navigation never interrupts manual playback.
  useEffect(() => { speechPlayer.stopAutomatic(); }, [activeSessionId ?? activeSessionPath, browsedConversation?.session?.id, Boolean(browsedConversation), settingsOpen, connected, incognito]);
  useEffect(() => {
    const stopHiddenSpeech = () => { if (document.hidden || !document.hasFocus()) speechPlayer.stopAutomatic(); };
    window.addEventListener("blur", stopHiddenSpeech);
    document.addEventListener("visibilitychange", stopHiddenSpeech);
    return () => { window.removeEventListener("blur", stopHiddenSpeech); document.removeEventListener("visibilitychange", stopHiddenSpeech); speechPlayer.stop(); };
  }, []);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>("general");
  const [appFontFamily, setAppFontFamily] = useState<AppFontFamily>(getInitialAppFontFamily);
  const [appLetterSpacing, setAppLetterSpacing] = useState<AppLetterSpacing>(() => {
    try { return readAppLetterSpacing(window.localStorage); } catch { return { ...DEFAULT_APP_LETTER_SPACING }; }
  });
  const [appFontSizes, setAppFontSizes] = useState<AppFontSizes>(() => {
    try { return readAppFontSizes(window.localStorage); } catch { return { ...DEFAULT_APP_FONT_SIZES }; }
  });
  const [uiScale, setUiScale] = useState(() => {
    try { return readUiScale(window.localStorage); } catch { return DEFAULT_UI_SCALE; }
  });
  const [uiScaleError, setUiScaleError] = useState<string | null>(null);
  const [themePreference, setThemePreference] = useState<ThemePreference>(() => getInitialAppearanceSettings().theme);
  const [systemPrefersDark, setSystemPrefersDark] = useState(getSystemPrefersDark);
  const [backgroundImagesEnabled, setBackgroundImagesEnabled] = useState(() => getInitialAppearanceSettings().backgroundImagesEnabled);
  const [wallpaperOverlayPercent, setWallpaperOverlayPercent] = useState(getInitialWallpaperOverlayPercent);
  const [surfaceBlur, setSurfaceBlur] = useState(() => {
    try { return readSurfaceBlur(window.localStorage); } catch { return 0; }
  });
  const [backgroundPlaybackSpeed, setBackgroundPlaybackSpeed] = useState<BackgroundPlaybackSpeed>(() => getInitialBackgroundPlaybackSettings().speed);
  const [backgroundPauseInactive, setBackgroundPauseInactive] = useState(() => getInitialBackgroundPlaybackSettings().pauseInactive);
  const [backgroundAudioEnabled, setBackgroundAudioEnabled] = useState(() => getInitialBackgroundPlaybackSettings().audioEnabled);
  const [backgroundVolume, setBackgroundVolume] = useState(() => getInitialBackgroundPlaybackSettings().volume);
  const [backgroundFit, setBackgroundFit] = useState<BackgroundFit>(() => getInitialBackgroundPlaybackSettings().fit);
  const [backgroundHorizontalAlignment, setBackgroundHorizontalAlignment] = useState<BackgroundHorizontalAlignment>(() => getInitialBackgroundPlaybackSettings().horizontalAlignment);
  const [backgroundVerticalAlignment, setBackgroundVerticalAlignment] = useState<BackgroundVerticalAlignment>(() => getInitialBackgroundPlaybackSettings().verticalAlignment);
  const [customBackgrounds, setCustomBackgrounds] = useState<CustomBackgroundViews>({});
  const [backgroundPickerTheme, setBackgroundPickerTheme] = useState<BackgroundTheme | null>(null);
  const [backgroundError, setBackgroundError] = useState<string | null>(null);
  const [backgroundsHydrated, setBackgroundsHydrated] = useState(false);
  const [appInitializing, setAppInitializing] = useState(true);
  const [loadingVisualReadyUrl, setLoadingVisualReadyUrl] = useState<string | null | undefined>(undefined);
  const [startupVisualComplete, setStartupVisualComplete] = useState(false);
  const [autoExpandThinking, setAutoExpandThinking] = useState(() => getStoredBoolean(AUTO_EXPAND_THINKING_STORAGE_KEY, true));
  const [preferToolDescriptions, setPreferToolDescriptions] = useState(() => getStoredBoolean(TOOL_DESCRIPTIONS_STORAGE_KEY, false));
  const [autoExpandTools, setAutoExpandTools] = useState(() => getStoredBoolean(AUTO_EXPAND_TOOLS_STORAGE_KEY, true));
  const [timelineMode, setTimelineMode] = useState<TimelineMode>(() => {
    try { return readTimelineMode(window.localStorage, TIMELINE_MODE_STORAGE_KEY); } catch { return "compact"; }
  });
  const [notifyWhenBackground, setNotifyWhenBackground] = useState(() => getStoredBoolean(BACKGROUND_COMPLETION_NOTIFICATION_KEY, false));
  const [soundWhenBackground, setSoundWhenBackground] = useState(() => getStoredBoolean(BACKGROUND_COMPLETION_SOUND_KEY, true));
  const [notificationError, setNotificationError] = useState<string | null>(null);
  const backgroundRunStartedRef = useRef(false);
  const agentRunStartedAtRef = useRef<number | null>(null);
  // A Pi run can receive several Steer messages, producing multiple visual
  // user turns before settlement. Keep *all* of those turns unfolded until
  // agent_settled, not just the last turn in the transcript.
  const [activeRunFirstUserId, setActiveRunFirstUserId] = useState<string | null>(null);
  const activeRunIdRef = useRef<string | null>(null);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [chatResizeMarker, setChatResizeMarker] = useState({ y: 120, visible: false });
  const [sidebarResizeMarker, setSidebarResizeMarker] = useState({ y: 120, visible: false });
  const rememberProject = useCallback((workingDirectory: string) => {
    persistWorkingDirectory(workingDirectory);
    setRecentProjects((current) => {
      const next = rememberRecentProject(current, workingDirectory);
      try { writeRecentProjects(window.localStorage, next); } catch {}
      return next;
    });
  }, []);

  const saveProjectSelection = useCallback((directory: string, session: string | null) => {
    if (!directory || !session) return;
    const next = rememberLastProjectSession(lastProjectSessionsRef.current, directory, session);
    lastProjectSessionsRef.current = next;
    try { writeLastProjectSessions(window.localStorage, next); } catch {}
  }, []);

  useEffect(() => {
    if (connected && !switchingFolder && activeSessionPath &&
      sessions.some((session) => session.path === activeSessionPath &&
        Boolean(session.firstMessage?.trim() || session.activityTimestamp))) {
      saveProjectSelection(cwd, activeSessionPath);
    }
  }, [connected, switchingFolder, cwd, activeSessionPath, sessions, saveProjectSelection]);

  const discoverProjects = useCallback(async () => {
    try {
      const summaries = await invoke<ProjectSummary[]>("list_projects");
      setDiscoveredProjects(summaries);
      const savedKeys = new Set(summaries.map((project) => projectKeyForSidebar(project.cwd)));
      setRecentProjects((current) => {
        const next = current.filter((project) => savedKeys.has(projectKeyForSidebar(project)));
        if (next.length !== current.length) {
          try { writeRecentProjects(window.localStorage, next); } catch {}
        }
        return next.length === current.length ? current : next;
      });
    } catch (error) {
      console.warn("Could not discover Pi project history", error);
    }
  }, []);
  useEffect(() => { void discoverProjects(); }, [discoverProjects]);

  const assistantId = useRef<string | null>(null);
  const thinkingId = useRef<string | null>(null);
  const toolCallByContentIndex = useRef(new Map<number, string>());
  const toolArgsById = useRef(new Map<string, { toolName: string; args: unknown }>());
  const activeToolBatchId = useRef<string | null>(null);
  const lastCwd = useRef("");
  const copyRequestIds = useRef(new Set<string>());
  const silentRequestIds = useRef(new Set<string>());
  const historyRequestIds = useRef(new Set<string>());
  const pendingRpcResponses = useRef(new Map<string, PendingRpcResponse>());
  const systemPromptRequests = useRef(new SystemPromptRequests());
  const liveStatsRequestIds = useRef(new Set<string>());
  const liveStatsRefreshTimerRef = useRef<number | null>(null);
  const liveStatsRefreshInFlightRef = useRef(false);
  const liveStatsRefreshQueuedRef = useRef(false);
  const liveStatsRefreshLastAtRef = useRef(0);
  const interruptInFlightRef = useRef<Promise<boolean> | null>(null);
  const interruptCompactionAbortReassertedRef = useRef(false);
  const handleRecordRef = useRef<(record: Json) => void>(() => {});
  const recentPiStderrRef = useRef<string[]>([]);
  const activePiPidRef = useRef<number | null>(null);
  const pendingSessionSwitch = useRef(new Map<string, string>());
  const pendingThinkingSet = useRef(new Map<string, string>());
  const managedSessionMutationIds = useRef(new Set<string>());
  const [piQueue, setPiQueue] = useState<PiQueue>({ steering: [], followUp: [] });
  const directBashCommands = useRef(new Map<string, string>());
  const directBashRunningRef = useRef(false);
  const inputBlockCountRef = useRef(0);
  const activeRetryId = useRef<string | null>(null);
  // An idle model-request snapshot during retry backoff is not agent settlement.
  const retryRunPendingRef = useRef(false);
  const retryNoticeIdsRef = useRef(new Set<string>());
  const pendingAssistantErrorRef = useRef<string | null>(null);
  const providerAbortPendingRef = useRef(false);
  const activeSummarizationRetryId = useRef<string | null>(null);
  const activeCompactionId = useRef<string | null>(null);
  const pendingManualCompactionInstructions = useRef<string | null>(null);
  const compactionBeforeTokensRef = useRef<number | null>(null);
  const authoritativeContextTokensRef = useRef<number | null>(null);
  const transcriptRef = useRef<HTMLElement | null>(null);
  const transcriptContentRef = useRef<HTMLDivElement | null>(null);
  const composerDraftSetterRef = useRef<Dispatch<SetStateAction<string>>>(() => {});
  const userMessageDeliveryRef = useRef(createPiUserMessageDelivery());
  const optimisticUserIdRef = useRef<string | null>(null);
  const composerWrapRef = useRef<HTMLElement | null>(null);
  const chatPaneRef = useRef<HTMLElement | null>(null);
  const chatWidthGuidesRef = useRef<HTMLDivElement | null>(null);
  const sessionSidebarRef = useRef<HTMLElement | null>(null);
  const activeChatResizeSideRef = useRef<"left" | "right" | null>(null);
  const sidebarResizingRef = useRef(false);
  const shouldAutoScroll = useRef(true);
  const isStreamingRef = useRef(isStreaming);
  const itemsRef = useRef(items);
  const committedVisibleTranscriptItemsRef = useRef(items);
  const frozenTranscriptItemsRef = useRef<TranscriptItem[] | null>(null);
  const lastTranscriptScrollTopRef = useRef(0);
  const manualScrollInputUntilRef = useRef(0);
  const programmaticScrollUntilRef = useRef(0);
  const stickyScrollFrameRef = useRef<number | null>(null);
  const stickyScrollForceRef = useRef(false);
  const stickyScrollSettleFramesRef = useRef(0);
  const transcriptScrollFrameRef = useRef<number | null>(null);
  const readerScrollRestoreFrameRef = useRef<number | null>(null);
  const readerScrollReleaseTimerRef = useRef<number | null>(null);
  const readerScrollLockRef = useRef<{
    messageId: string;
    elementPath: number[];
    viewportOffset: number;
  } | null>(null);
  const preferredModelRef = useRef(getStoredPreferredModel());
  const preferredThinkingRef = useRef<string | null | undefined>(undefined);
  if (preferredThinkingRef.current === undefined) {
    try { preferredThinkingRef.current = readPreferredThinking(window.localStorage); }
    catch { preferredThinkingRef.current = null; }
  }
  const backgroundInputRef = useRef<HTMLInputElement | null>(null);
  const backgroundPickerThemeRef = useRef<BackgroundTheme | null>(null);
  const backgroundObjectUrlsRef = useRef<Partial<Record<BackgroundTheme, string>>>({});

  const resolvedTheme = resolveThemePreference(themePreference, systemPrefersDark);
  isStreamingRef.current = isStreaming;
  itemsRef.current = items;
  frozenTranscriptItemsRef.current = frozenTranscriptItems;

  const setAutoScrollMode = useCallback((enabled: boolean) => {
    shouldAutoScroll.current = enabled;
    setAutoScrollEnabled((current) => current === enabled ? current : enabled);
  }, []);

  const visibleTranscriptItems = frozenTranscriptItems ?? items;

  useLayoutEffect(() => {
    // Freeze from the last committed visual tree, not from authoritative state
    // that may already contain a Pi delta React has not painted yet.
    committedVisibleTranscriptItemsRef.current = visibleTranscriptItems;
  }, [visibleTranscriptItems]);

  const setStreamingState = useCallback((value: boolean) => {
    isStreamingRef.current = value;
    setIsStreaming(value);
  }, []);

  const setBashRunningState = useCallback((value: boolean) => {
    directBashRunningRef.current = value;
    setIsBashRunning(value);
  }, []);

  const signalBackgroundCompletion = useCallback((eligible: boolean) => {
    void requestBackgroundCompletionAttention(
      eligible,
      () => isCompletionForeground(() => getCurrentWindow().isFocused(), () => !document.hidden && document.hasFocus()),
      () => !isStreamingRef.current && !directBashRunningRef.current,
      () => getCurrentWindow().requestUserAttention(UserAttentionType.Informational),
    ).catch(error => console.warn("Taskbar attention unavailable", error));
  }, []);

  const beginInputBlock = useCallback(() => {
    inputBlockCountRef.current += 1;
    setInputBlocked(true);
  }, []);

  const endInputBlock = useCallback(() => {
    inputBlockCountRef.current = Math.max(0, inputBlockCountRef.current - 1);
    if (inputBlockCountRef.current === 0) setInputBlocked(false);
  }, []);

  const resetTransientRuntime = useCallback(() => {
    finalSpeechRef.current = null;
    retryRunPendingRef.current = false;
    agentRunStartedAtRef.current = null;
    setActiveRunFirstUserId(null);
    activeRunIdRef.current = null;
    setActiveRunId(null);
    assistantId.current = null;
    thinkingId.current = null;
    toolCallByContentIndex.current.clear();
    toolArgsById.current.clear();
    activeToolBatchId.current = null;
    activeRetryId.current = null;
    retryNoticeIdsRef.current.clear();
    pendingAssistantErrorRef.current = null;
    providerAbortPendingRef.current = false;
    activeSummarizationRetryId.current = null;
    activeCompactionId.current = null;
    pendingManualCompactionInstructions.current = null;
    userMessageDeliveryRef.current.reset();
    optimisticUserIdRef.current = null;
  }, []);

  // Keep the stdio/event subscription stable while dispatching each Pi record
  // through the latest render's state and callbacks.
  handleRecordRef.current = handleRecord;

  useEffect(() => {
    const input = backgroundInputRef.current;
    if (!input) return;

    const handleCancel = () => {
      backgroundPickerThemeRef.current = null;
      setBackgroundPickerTheme(null);
    };

    input.addEventListener("cancel", handleCancel);
    return () => input.removeEventListener("cancel", handleCancel);
  }, [startupVisualComplete]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setSystemPrefersDark(media.matches);
    onChange();
    media.addEventListener?.("change", onChange);
    return () => media.removeEventListener?.("change", onChange);
  }, []);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.dataset.themeVariant = themePreference === "chatgpt" || themePreference === "chatgpt-dark" ? "chatgpt" : "default";
    document.documentElement.classList.toggle("dark", resolvedTheme === "dark");
    document.documentElement.style.colorScheme = resolvedTheme;
    try { writeThemePreference(window.localStorage, themePreference); } catch {}
  }, [resolvedTheme, themePreference]);

  useEffect(() => {
    try { writeBackgroundImagesEnabled(window.localStorage, backgroundImagesEnabled); } catch {}
  }, [backgroundImagesEnabled]);
  useEffect(() => {
    try { window.localStorage.setItem(WALLPAPER_OVERLAY_STORAGE_KEY, String(wallpaperOverlayPercent)); } catch {}
  }, [wallpaperOverlayPercent]);
  useEffect(() => {
    try { writeSurfaceBlur(window.localStorage, surfaceBlur); } catch {}
  }, [surfaceBlur]);
  useEffect(() => {
    try {
      writeBackgroundPlaybackSettings(window.localStorage, {
        speed: backgroundPlaybackSpeed, pauseInactive: backgroundPauseInactive,
        audioEnabled: backgroundAudioEnabled, volume: backgroundVolume, fit: backgroundFit,
        horizontalAlignment: backgroundHorizontalAlignment, verticalAlignment: backgroundVerticalAlignment,
      });
    } catch {}
  }, [backgroundPlaybackSpeed, backgroundPauseInactive, backgroundAudioEnabled, backgroundVolume, backgroundFit, backgroundHorizontalAlignment, backgroundVerticalAlignment]);

  useEffect(() => {
    let cancelled = false;
    void Promise.all((["light", "dark"] as const).map(async (theme) => [theme, await loadStoredBackground(theme)] as const))
      .then((records) => {
        if (cancelled) return;
        const next: CustomBackgroundViews = {};
        const nextUrls: Partial<Record<BackgroundTheme, string>> = {};
        for (const [theme, record] of records) {
          if (!record) continue;
          const kind = backgroundMediaKind(record);
          if (!kind) continue;
          const url = URL.createObjectURL(backgroundMediaBlob(record, record.blob));
          next[theme] = { name: record.name, url, kind };
          nextUrls[theme] = url;
        }
        for (const theme of ["light", "dark"] as const) { const url = backgroundObjectUrlsRef.current[theme]; if (url) URL.revokeObjectURL(url); }
        backgroundObjectUrlsRef.current = nextUrls;
        setCustomBackgrounds(next);
        setBackgroundsHydrated(true);
      })
      .catch((error) => {
        if (!cancelled) {
          console.warn("Could not load custom backgrounds", error);
          setBackgroundsHydrated(true);
        }
      });
    return () => {
      cancelled = true;
      for (const theme of ["light", "dark"] as const) { const url = backgroundObjectUrlsRef.current[theme]; if (url) URL.revokeObjectURL(url); }
      backgroundObjectUrlsRef.current = {};
    };
  }, []);

  useEffect(() => {
    if (!extensionNotice) return;
    const timeout = window.setTimeout(() => setExtensionNotice((current) => current?.id === extensionNotice.id ? null : current), 4500);
    return () => window.clearTimeout(timeout);
  }, [extensionNotice]);

  const applyStoredBackground = useCallback((theme: BackgroundTheme, record: StoredBackgroundImage | null) => {
    const previous = backgroundObjectUrlsRef.current[theme];
    if (previous) URL.revokeObjectURL(previous);

    if (!record) {
      delete backgroundObjectUrlsRef.current[theme];
      setCustomBackgrounds((current) => {
        const next = { ...current };
        delete next[theme];
        return next;
      });
      return;
    }

    const kind = backgroundMediaKind(record);
    if (!kind) return;
    const url = URL.createObjectURL(backgroundMediaBlob(record, record.blob));
    backgroundObjectUrlsRef.current[theme] = url;
    setCustomBackgrounds((current) => ({ ...current, [theme]: { name: record.name, url, kind } }));
  }, []);

  const chooseBackgroundImage = useCallback((theme: BackgroundTheme) => {
    setBackgroundError(null);
    backgroundPickerThemeRef.current = theme;
    setBackgroundPickerTheme(theme);
    backgroundInputRef.current?.click();
  }, []);

  const handleBackgroundFileChange = useCallback(async (event: ChangeEvent<HTMLInputElement>) => {
    const theme = backgroundPickerThemeRef.current;
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!theme) return;
    if (!file) {
      backgroundPickerThemeRef.current = null;
      setBackgroundPickerTheme(null);
      return;
    }
    if (!isSupportedBackgroundImage(file)) {
      setBackgroundError("Choose a JPEG, PNG, WebP, AVIF, GIF, MP4, or WebM file.");
      backgroundPickerThemeRef.current = null;
      setBackgroundPickerTheme(null);
      return;
    }
    try {
      await validateBackgroundMedia(file);
      const record = await saveStoredBackground(theme, file);
      applyStoredBackground(theme, record);
      setBackgroundError(null);
    } catch (error) {
      setBackgroundError(`Could not save background: ${String(error)}`);
    } finally {
      backgroundPickerThemeRef.current = null;
      setBackgroundPickerTheme(null);
    }
  }, [applyStoredBackground]);

  const clearBackgroundImage = useCallback(async (theme: BackgroundTheme) => {
    setBackgroundError(null);
    try {
      await clearStoredBackground(theme);
      applyStoredBackground(theme, null);
    } catch (error) {
      setBackgroundError(`Could not clear background: ${String(error)}`);
    }
  }, [applyStoredBackground]);

  const cancelAutoFollowMotion = useCallback(() => {
    stickyScrollForceRef.current = false;
    stickyScrollSettleFramesRef.current = 0;
    if (stickyScrollFrameRef.current !== null) {
      window.cancelAnimationFrame(stickyScrollFrameRef.current);
      stickyScrollFrameRef.current = null;
    }
  }, []);

  const markManualScrollInput = useCallback((durationMs = MANUAL_SCROLL_INPUT_MS) => {
    manualScrollInputUntilRef.current = Date.now() + durationMs;
  }, []);

  const markProgrammaticScroll = useCallback((durationMs = PROGRAMMATIC_SCROLL_GUARD_MS) => {
    programmaticScrollUntilRef.current = Date.now() + durationMs;
  }, []);

  const getElementByPath = useCallback((root: HTMLElement, path: number[]) => {
    let current: Element = root;
    for (const index of path) {
      const child = current.children.item(index);
      if (!(child instanceof HTMLElement)) return null;
      current = child;
    }
    return current instanceof HTMLElement ? current : null;
  }, []);

  const captureReaderScrollAnchor = useCallback(() => captureTranscriptViewportAnchor(transcriptRef.current), []);

  // One snapshot captures both numeric position and the actual visible message.
  // Numeric offsets alone drift as virtualized Markdown/CodeMirror rows settle.
  const saveVisibleViewport = useCallback((workingDirectory: string, sessionPath: string | null, forReload = false) => {
    const transcript = transcriptRef.current;
    if (incognitoRef.current || !transcript || !connected || !workingDirectory.trim() || historyLoading || itemsRef.current.length === 0) return;
    const snapshot = {
      cwd: workingDirectory,
      session: sessionPath,
      scrollTop: Math.max(0, transcript.scrollTop),
      atBottom: shouldAutoScroll.current,
      anchor: shouldAutoScroll.current ? null : captureReaderScrollAnchor(),
    };
    try {
      persistSessionViewport(window.sessionStorage, snapshot);
      if (forReload) persistReloadViewport(window.sessionStorage, snapshot);
    } catch {}
  }, [captureReaderScrollAnchor, connected, historyLoading]);

  // A WebView reload is not guaranteed to dispatch a final scroll event.
  // Keep the last visible state while navigating and take a synchronous final
  // snapshot on reload. Store it per session so switching does not teleport.
  const lastViewportSnapshotAtRef = useRef(0);
  useEffect(() => {
    const snapshot = () => saveVisibleViewport(lastCwd.current || cwd, activeSessionPathRef.current, true);
    window.addEventListener("beforeunload", snapshot);
    return () => window.removeEventListener("beforeunload", snapshot);
  }, [cwd, saveVisibleViewport]);

  const clearReaderScrollLock = useCallback(() => {
    readerScrollLockRef.current = null;
    setVisualFlushSettling(false);
    if (readerScrollRestoreFrameRef.current !== null) {
      window.cancelAnimationFrame(readerScrollRestoreFrameRef.current);
      readerScrollRestoreFrameRef.current = null;
    }
    if (readerScrollReleaseTimerRef.current !== null) {
      window.clearTimeout(readerScrollReleaseTimerRef.current);
      readerScrollReleaseTimerRef.current = null;
    }
  }, []);

  const restoreReaderScrollLockPosition = useCallback(() => {
    const transcript = transcriptRef.current;
    const lock = readerScrollLockRef.current;
    if (!transcript || !lock) return false;

    const escapedMessageId = typeof CSS !== "undefined" && CSS.escape
      ? CSS.escape(lock.messageId)
      : lock.messageId.replace(/["\\]/g, "\\$&");
    const messageElement = transcript.querySelector<HTMLElement>(
      `[data-message-id="${escapedMessageId}"]`,
    );
    const anchorElement = messageElement
      ? (getElementByPath(messageElement, lock.elementPath) ?? messageElement)
      : null;
    if (!anchorElement) return false;

    const scrollRect = transcript.getBoundingClientRect();
    const nextScrollTop = readerScrollTopForAnchor({
      scrollTop: transcript.scrollTop,
      maxScrollTop: transcript.scrollHeight - transcript.clientHeight,
      currentViewportOffset: anchorElement.getBoundingClientRect().top - scrollRect.top,
      desiredViewportOffset: lock.viewportOffset,
    });
    if (Math.abs(nextScrollTop - transcript.scrollTop) <= 0.01) return true;

    markProgrammaticScroll(80);
    transcript.scrollTop = nextScrollTop;
    lastTranscriptScrollTopRef.current = transcript.scrollTop;
    return true;
  }, [getElementByPath, markProgrammaticScroll]);

  const scheduleReaderScrollLockRestore = useCallback(() => {
    if (!readerScrollLockRef.current || readerScrollRestoreFrameRef.current !== null) return;
    readerScrollRestoreFrameRef.current = window.requestAnimationFrame(() => {
      readerScrollRestoreFrameRef.current = null;
      restoreReaderScrollLockPosition();
    });
  }, [restoreReaderScrollLockPosition]);

  const holdReaderAnchorThroughLayoutChange = useCallback((settleMs = 180) => {
    readerScrollLockRef.current = captureReaderScrollAnchor();
    if (!readerScrollLockRef.current) return;
    setVisualFlushSettling(true);

    if (readerScrollReleaseTimerRef.current !== null) {
      window.clearTimeout(readerScrollReleaseTimerRef.current);
    }
    readerScrollReleaseTimerRef.current = window.setTimeout(() => {
      restoreReaderScrollLockPosition();
      clearReaderScrollLock();
    }, settleMs);
  }, [captureReaderScrollAnchor, clearReaderScrollLock, restoreReaderScrollLockPosition]);

  const holdReaderAnchorThroughFinalFlush = useCallback(() => {
    holdReaderAnchorThroughLayoutChange(320);
  }, [holdReaderAnchorThroughLayoutChange]);

  const freezeTranscriptVisuals = useCallback(() => {
    if (!isStreamingRef.current || frozenTranscriptItemsRef.current) return;
    const snapshot = committedVisibleTranscriptItemsRef.current;
    frozenTranscriptItemsRef.current = snapshot;
    setFrozenTranscriptItems(snapshot);
  }, []);

  const disableAutoFollow = useCallback((freezeVisuals = true) => {
    // There is no reader position to freeze while every turn fits on screen.
    // This also covers disclosure clicks and keyboard activation, not only wheel input.
    const transcript = transcriptRef.current;
    if (freezeVisuals && transcript && !chatHasScrollableContent(transcript)) return;
    clearReaderScrollLock();
    if (!shouldAutoScroll.current && (!freezeVisuals || frozenTranscriptItemsRef.current)) return;
    setAutoScrollMode(false);
    cancelAutoFollowMotion();
    if (freezeVisuals) freezeTranscriptVisuals();
  }, [cancelAutoFollowMotion, clearReaderScrollLock, freezeTranscriptVisuals, setAutoScrollMode]);

  const beginSearchNavigation = useCallback(() => {
    disableAutoFollow(true);
    markProgrammaticScroll(1000);
  }, [disableAutoFollow, markProgrammaticScroll]);

  const scheduleScrollToBottom = useCallback((force = false, settleFrames?: number) => {
    if (readerScrollLockRef.current) return;
    if (!force && !shouldAutoScroll.current) return;

    stickyScrollForceRef.current = stickyScrollForceRef.current || force;
    stickyScrollSettleFramesRef.current = Math.max(
      stickyScrollSettleFramesRef.current,
      Math.max(1, settleFrames ?? (force ? FORCED_SCROLL_SETTLE_FRAMES : STICKY_SCROLL_SETTLE_FRAMES)),
    );

    if (stickyScrollFrameRef.current !== null) return;

    const runFrame = () => {
      stickyScrollFrameRef.current = null;
      const transcript = transcriptRef.current;
      const shouldForce = stickyScrollForceRef.current;
      if (!transcript || readerScrollLockRef.current || (!shouldForce && !shouldAutoScroll.current)) {
        stickyScrollForceRef.current = false;
        stickyScrollSettleFramesRef.current = 0;
        return;
      }

      const target = stickyScrollTarget({
        scrollHeight: transcript.scrollHeight,
        scrollTop: transcript.scrollTop,
        clientHeight: transcript.clientHeight,
      });

      if (shouldForce) {
        if (target > transcript.scrollTop) {
          markProgrammaticScroll(500);
          transcript.scrollTop = target;
          lastTranscriptScrollTopRef.current = transcript.scrollTop;
        }
        stickyScrollSettleFramesRef.current = Math.max(0, stickyScrollSettleFramesRef.current - 1);
        if (stickyScrollSettleFramesRef.current > 0) {
          stickyScrollFrameRef.current = window.requestAnimationFrame(runFrame);
        } else {
          stickyScrollForceRef.current = false;
        }
        return;
      }

      const reachedBefore = stickyScrollReachedTarget(transcript.scrollTop, target);
      const next = nextStickyScrollTop(transcript.scrollTop, target);

      if (next > transcript.scrollTop) {
        markProgrammaticScroll();
        transcript.scrollTop = next;
        lastTranscriptScrollTopRef.current = transcript.scrollTop;
      }

      if (reachedBefore || stickyScrollReachedTarget(transcript.scrollTop, target)) {
        if (target > transcript.scrollTop) {
          markProgrammaticScroll();
          transcript.scrollTop = target;
          lastTranscriptScrollTopRef.current = transcript.scrollTop;
        }
        stickyScrollSettleFramesRef.current = Math.max(0, stickyScrollSettleFramesRef.current - 1);
      } else {
        stickyScrollSettleFramesRef.current = Math.max(
          stickyScrollSettleFramesRef.current,
          STICKY_SCROLL_SETTLE_FRAMES,
        );
      }

      if (stickyScrollSettleFramesRef.current > 0 && shouldAutoScroll.current && !readerScrollLockRef.current) {
        stickyScrollFrameRef.current = window.requestAnimationFrame(runFrame);
      }
    };

    stickyScrollFrameRef.current = window.requestAnimationFrame(runFrame);
  }, [markProgrammaticScroll]);

  // Typing can grow the normal-flow composer and shorten the transcript grid
  // row. Keep the bottom pinned if the reader was physically there, even when
  // manual scroll ownership has not re-armed auto-follow. No per-keystroke
  // App state update and no upward programmatic scroll writes.
  const preserveViewportOnComposerResize = useCallback((resize: () => void) => {
    const transcript = transcriptRef.current;
    const geometry = () => transcript ? ({
      scrollHeight: transcript.scrollHeight,
      scrollTop: transcript.scrollTop,
      clientHeight: transcript.clientHeight,
    }) : null;
    // The moving-bottom loop is the sole writer when follow is armed. The
    // dock observer re-arms it on real resize; do not compete on keystrokes.
    if (shouldAutoScroll.current) {
      const before = geometry();
      resize();
      const after = geometry();
      // Composer measures outside the grid and calls this only when its
      // requested height changes. Re-arm follow only for real geometry changes.
      if (before && after && (
        before.clientHeight !== after.clientHeight ||
        before.scrollHeight !== after.scrollHeight ||
        before.scrollTop !== after.scrollTop
      )) scheduleScrollToBottom();
      return;
    }
    const target = targetAfterComposerResize(geometry, resize);
    if (target === null || !transcript || readerScrollLockRef.current) return;
    markProgrammaticScroll(80);
    transcript.scrollTop = target;
    lastTranscriptScrollTopRef.current = transcript.scrollTop;
  }, [markProgrammaticScroll, scheduleScrollToBottom]);

  const resumeAutoFollow = useCallback(() => {
    clearReaderScrollLock();
    frozenTranscriptItemsRef.current = null;
    setFrozenTranscriptItems(null);
    setAutoScrollMode(true);
    setShowScrollToBottomButton(false);
    window.requestAnimationFrame(() => scheduleScrollToBottom(false));
  }, [clearReaderScrollLock, scheduleScrollToBottom, setAutoScrollMode]);

  // Only recover a stale frozen snapshot or a short non-scrollable chat.
  // Plain window focus must not remeasure the list or force a scroll: active
  // follow/ResizeObserver already handles new tool rows, and focus-driven
  // forced jumps cause the text to visibly shift even at the bottom.
  const recoverLiveTranscriptOnReturn = useCallback(() => {
    if (settingsOpen || document.visibilityState === "hidden") return;
    const transcript = transcriptRef.current;
    if (!transcript) return;
    const action = liveTranscriptForegroundAction({
      isStreaming: isStreamingRef.current,
      isFollowing: shouldAutoScroll.current,
      hasFrozenSnapshot: frozenTranscriptItemsRef.current !== null,
      isScrollable: chatHasScrollableContent(transcript),
      distanceFromBottom: chatDistanceFromBottom({
        scrollHeight: transcript.scrollHeight,
        scrollTop: transcript.scrollTop,
        clientHeight: transcript.clientHeight,
      }),
    });
    if (action !== "resume") return;
    resumeAutoFollow();
    // Re-measure only when genuinely releasing a stale snapshot. Never force
    // an immediate bottom jump merely because the window regained focus.
    setForegroundRefreshToken((value) => value + 1);
  }, [resumeAutoFollow, settingsOpen]);

  useEffect(() => {
    const onWindowReturn = () => {
      if (document.hasFocus()) recoverLiveTranscriptOnReturn();
    };
    window.addEventListener("focus", onWindowReturn);
    document.addEventListener("visibilitychange", onWindowReturn);
    return () => {
      window.removeEventListener("focus", onWindowReturn);
      document.removeEventListener("visibilitychange", onWindowReturn);
    };
  }, [recoverLiveTranscriptOnReturn]);

  const settingsWasOpenRef = useRef(settingsOpen);
  useEffect(() => {
    if (settingsWasOpenRef.current && !settingsOpen) recoverLiveTranscriptOnReturn();
    settingsWasOpenRef.current = settingsOpen;
  }, [recoverLiveTranscriptOnReturn, settingsOpen]);

  const flushFrozenTranscriptAtSettle = useCallback(() => {
    if (!frozenTranscriptItemsRef.current) return;

    if (!shouldAutoScroll.current) {
      holdReaderAnchorThroughFinalFlush();
    }
    frozenTranscriptItemsRef.current = null;
    setFrozenTranscriptItems(null);
  }, [holdReaderAnchorThroughFinalFlush]);

  const armExplicitBottomFollow = useCallback(() => {
    frozenTranscriptItemsRef.current = null;
    setFrozenTranscriptItems(null);
    clearReaderScrollLock();
    setAutoScrollMode(true);
    setShowScrollToBottomButton(false);
    scheduleScrollToBottom(true);
  }, [clearReaderScrollLock, scheduleScrollToBottom, setAutoScrollMode]);

  const syncScrollToBottomAffordance = useCallback(() => {
    const transcript = transcriptRef.current;
    if (!transcript) {
      setShowScrollToBottomButton(false);
      return;
    }

    const distanceFromBottom = chatDistanceFromBottom({
      scrollHeight: transcript.scrollHeight,
      scrollTop: transcript.scrollTop,
      clientHeight: transcript.clientHeight,
    });
    const nextVisible = shouldShowScrollToBottomButton(distanceFromBottom);
    setShowScrollToBottomButton((current) => (
      current === nextVisible ? current : nextVisible
    ));
  }, []);

  const jumpToChatBottom = useCallback(() => {
    frozenTranscriptItemsRef.current = null;
    setFrozenTranscriptItems(null);
    clearReaderScrollLock();
    cancelAutoFollowMotion();
    setAutoScrollMode(true);
    setShowScrollToBottomButton(false);

    const transcript = transcriptRef.current;
    if (transcript) {
      const target = stickyScrollTarget({
        scrollHeight: transcript.scrollHeight,
        scrollTop: transcript.scrollTop,
        clientHeight: transcript.clientHeight,
      });
      markProgrammaticScroll(500);
      transcript.scrollTop = target;
      lastTranscriptScrollTopRef.current = transcript.scrollTop;
    }

    // Re-run after frozen streaming content and late virtualizer/Markdown
    // measurements are released so the explicit jump always lands at the real
    // current bottom.
    scheduleScrollToBottom(true, FORCED_SCROLL_SETTLE_FRAMES);
  }, [
    cancelAutoFollowMotion,
    clearReaderScrollLock,
    markProgrammaticScroll,
    scheduleScrollToBottom,
    setAutoScrollMode,
  ]);

  const finishReloadViewportRestore = useCallback(() => {
    pendingReloadViewportRef.current = null;
    setReloadViewport(null);
    try { clearReloadViewport(window.sessionStorage); } catch {}
    syncScrollToBottomAffordance();
  }, [syncScrollToBottomAffordance]);

  const preserveChatViewportThroughSettingsChange = useCallback((mutate: () => void) => {
    if (shouldAutoScroll.current) {
      mutate();
      window.requestAnimationFrame(() => {
        scheduleScrollToBottom(true, FORCED_SCROLL_SETTLE_FRAMES);
      });
      return;
    }

    holdReaderAnchorThroughLayoutChange(420);
    mutate();
  }, [holdReaderAnchorThroughLayoutChange, scheduleScrollToBottom]);

  const updateItems = useCallback((updater: (current: TranscriptItem[]) => TranscriptItem[]) => {
    const runId = activeRunIdRef.current;
    setItems((current) => {
      let next = updater(current);
      // Runtime append paths include direct tool creation as well as append().
      // Existing rows retain their original run, even if updated much later.
      if (next.length > current.length) {
        const previousIds = new Set(current.map(item => item.id));
        next = next.map(item => item.kind !== "user" && item.runId === undefined && !previousIds.has(item.id)
          ? { ...item, runId } : item);
      }
      itemsRef.current = next;
      return next;
    });
  }, []);

  const append = useCallback((item: Omit<TranscriptItem, "id"> & { id?: string }) => {
    const id = item.id ?? uid(item.kind);
    updateItems((current) => [...current, {
      ...(item.kind === "user" || item.kind === "assistant" ? { timestamp: Date.now() } : {}),
      ...item, id,
    }]);
    return id;
  }, [updateItems]);

  const patchItem = useCallback((id: string, patch: Partial<TranscriptItem> | ((item: TranscriptItem) => Partial<TranscriptItem>)) => {
    updateItems((current) => {
      const index = current.findIndex((item) => item.id === id);
      if (index === -1) return current;
      const existing = current[index];
      const next = current.slice();
      next[index] = { ...existing, ...(typeof patch === "function" ? patch(existing) : patch) };
      return next;
    });
  }, [updateItems]);

  const dismissRetryNotices = useCallback(() => {
    const ids = retryNoticeIdsRef.current;
    if (ids.size === 0) return;
    const wasProviderRetry = activeRetryId.current !== null;
    const removed = new Set(ids);
    ids.clear();
    updateItems((current) => current.filter((item) => !removed.has(item.id)));
    activeRetryId.current = null;
    // A frozen retry snapshot can otherwise keep showing the expired notice
    // and hide resumed tools while the separate generation status advances.
    // Reuse the existing physical-bottom recovery rule, never an unconditional
    // jump. A reader above bottom or currently scrolling retains ownership.
    if (wasProviderRetry && frozenTranscriptItemsRef.current &&
        !readerScrollLockRef.current && Date.now() >= manualScrollInputUntilRef.current) {
      recoverLiveTranscriptOnReturn();
    }
  }, [updateItems, recoverLiveTranscriptOnReturn]);

  const markRunningRuntimeInterrupted = useCallback(() => {
    updateItems((current) => interruptRunningRuntimeItems(current));
    thinkingId.current = null;
  }, [updateItems]);

  const surfacePendingAssistantError = useCallback((options: {
    retryActivityActive: boolean;
    interruptInFlight: boolean;
  }) => {
    const errorMessage = pendingAssistantErrorRef.current;
    if (!errorMessage || !shouldSurfacePendingAssistantError(options)) return false;

    pendingAssistantErrorRef.current = null;
    append({ kind: "error", title: "Error", text: errorMessage });
    scheduleScrollToBottom();
    return true;
  }, [append, scheduleScrollToBottom]);

  const sendRecord = useCallback(async (record: Json, options?: { silent?: boolean; history?: boolean }) => {
    const withId = record.id ? record : { ...record, id: `mf-${crypto.randomUUID()}` };
    const id = withId.id as string;
    if (options?.silent) silentRequestIds.current.add(id);
    if (options?.history) historyRequestIds.current.add(id);
    try {
      await invoke("send_rpc", { record: JSON.stringify(withId) });
      return id;
    } catch (error) {
      silentRequestIds.current.delete(id);
      historyRequestIds.current.delete(id);
      throw error;
    }
  }, []);

  const syncExtensionPrompt = useCallback(() => {
    extensionPrompts.current.expire();
    const current = extensionPrompts.current.current;
    setExtensionDialog(current);
    setGenerationStatus(status => interruptInFlightRef.current ? status : current ? "Waiting for input"
      : status === "Waiting for input" ? (isStreamingRef.current ? "Composing" : null) : status);
  }, []);

  const replyToExtensionPrompt = useCallback(async (id: string, payload: ExtensionPromptAnswer) => {
    const dialog = extensionPrompts.current.beginReply(id);
    if (!dialog) return;
    syncExtensionPrompt();
    try {
      // One-way sub-protocol: no correlated command acknowledgement exists.
      await sendRecord({ type: "extension_ui_response", id: dialog.id, ...payload });
      extensionPrompts.current.finishReply(dialog, true);
    } catch (error) {
      extensionPrompts.current.finishReply(dialog, false);
      setExtensionNotice({ id: crypto.randomUUID(), kind: "error", message: `Could not answer Pi extension prompt: ${String(error)}` });
    }
    syncExtensionPrompt();
  }, [sendRecord, syncExtensionPrompt]);

  useEffect(() => {
    if (extensionDialog?.expiresAt === undefined) return;
    const timer = window.setTimeout(() => {
      extensionPrompts.current.expire();
      syncExtensionPrompt();
    }, Math.max(0, Math.min(2_147_483_647, extensionDialog.expiresAt - Date.now())));
    return () => window.clearTimeout(timer);
  }, [extensionDialog, syncExtensionPrompt]);

  const rejectPendingRpcResponses = useCallback((reason: string) => {
    const error = new Error(reason);
    for (const [id, pending] of pendingRpcResponses.current) {
      window.clearTimeout(pending.timeoutId);
      pending.reject(error);
      silentRequestIds.current.delete(id);
      historyRequestIds.current.delete(id);
    }
    pendingRpcResponses.current.clear();
    systemPromptRequests.current.cancelAll();
  }, []);

  const sendRecordAndWait = useCallback((
    record: Json,
    options?: { silent?: boolean; history?: boolean },
    timeoutMs = INTERRUPT_SYNC_TIMEOUT_MS,
  ): Promise<Json> => {
    const withId = record.id ? record : { ...record, id: `mf-${crypto.randomUUID()}` };
    const id = withId.id as string;
    if (pendingRpcResponses.current.has(id)) {
      return Promise.reject(new Error(`Duplicate in-flight Pi RPC id: ${id}`));
    }

    return new Promise<Json>((resolve, reject) => {
      const timeoutId = window.setTimeout(() => {
        pendingRpcResponses.current.delete(id);
        silentRequestIds.current.delete(id);
        historyRequestIds.current.delete(id);
        reject(new Error(`Timed out waiting for Pi response to ${String(withId.type ?? "RPC command")}.`));
      }, timeoutMs);
      pendingRpcResponses.current.set(id, { resolve, reject, timeoutId });
      if (options?.silent) silentRequestIds.current.add(id);
      if (options?.history) historyRequestIds.current.add(id);

      void invoke("send_rpc", { record: JSON.stringify(withId) }).catch((error) => {
        const pending = pendingRpcResponses.current.get(id);
        if (!pending) return;
        pendingRpcResponses.current.delete(id);
        window.clearTimeout(pending.timeoutId);
        silentRequestIds.current.delete(id);
        historyRequestIds.current.delete(id);
        pending.reject(error instanceof Error ? error : new Error(String(error)));
      });
    });
  }, []);

  const requestHistorySnapshot = useCallback(async (timeoutMs = HISTORY_SYNC_TIMEOUT_MS): Promise<Json> => {
    return requestFullHistory(sendRecordAndWait, timeoutMs, (reason) =>
      console.warn("Pi get_entries is unavailable; falling back to compacted get_messages history.", reason),
    );
  }, [sendRecordAndWait]);

  const applyPiStateSnapshot = useCallback((data: unknown) => {
    const state = data && typeof data === "object" ? data as Json : {};
    const model = state.model as PiModel | undefined;
    setCurrentModel(model ?? null);
    setCurrentThinking(typeof state.thinkingLevel === "string" ? state.thinkingLevel : null);
    const nextSessionPath = typeof state.sessionFile === "string" ? state.sessionFile : null;
    if (activeSessionPathRef.current !== nextSessionPath) { setBranchNavigation(null); branchRefreshNeededRef.current = false; }
    activeSessionPathRef.current = nextSessionPath;
    setActiveSessionPath(activeSessionPathRef.current);
    activeSessionIdRef.current = typeof state.sessionId === "string" ? state.sessionId : null;
    setActiveSessionId(activeSessionIdRef.current);
    if (!incognitoRef.current && browsedConversationRef.current?.session && isRuntimeSession({ path: nextSessionPath, id: activeSessionIdRef.current }, browsedConversationRef.current.session)) {
      setConversationBrowser(null);
    }
    setActiveSessionName(typeof state.sessionName === "string" ? state.sessionName : null);
    const runtime = piRuntimeSnapshot(state);
    const retryPending = (retryRunPendingRef.current || activeSummarizationRetryId.current !== null) && !interruptInFlightRef.current;
    setStreamingState(runtime.busy || retryPending);
    setGenerationStatus((current) => {
      if (retryPending) return current ?? "Retrying";
      if (!runtime.busy) return null;
      if (runtime.isCompacting) return "Compacting context";
      if (!runtime.isStreaming && runtime.pendingMessageCount > 0) return current ?? "Queued";
      return current ?? "Composing";
    });
  }, [setStreamingState, setConversationBrowser]);

  const refreshSessions = useCallback(async (workingDirectory = cwd): Promise<SessionInfo[]> => {
    if (!workingDirectory.trim()) return [];
    try {
      const result = await invoke<SessionInfo[]>("list_sessions", { cwd: workingDirectory });
      // Header-only Pi sessions are not conversations. Keep a just-opened
      // folder out of persistent recents until it contains real activity.
      if (result.some((session) => Boolean(session.firstMessage?.trim() || session.activityTimestamp))) {
        rememberProject(workingDirectory);
      }
      if (projectKeyForSidebar(lastCwd.current || cwd) === projectKeyForSidebar(workingDirectory)) {
        setSessions(result);
        setSessionsError(false);
      }
      return result;
    } catch (error) {
      console.warn("Failed to list Pi sessions", error);
      if (projectKeyForSidebar(lastCwd.current || cwd) === projectKeyForSidebar(workingDirectory)) {
        setSessionsError(true);
      }
      return [];
    } finally {
      if (!projectSwitchInFlightRef.current && projectKeyForSidebar(lastCwd.current || cwd) === projectKeyForSidebar(workingDirectory)) {
        setSessionsLoading(false);
      }
    }
  }, [cwd, rememberProject]);

  const refreshCommands = useCallback(async (): Promise<CommandInfo[]> => {
    if (!connected) return [];
    const response = await sendRecordAndWait({ type: "get_commands" }, { silent: true });
    if (!response.success) throw new Error(String(response.error ?? "Pi rejected get_commands."));
    return (response.data?.commands ?? []).map((command: any) => ({
      name: command.name,
      description: command.description,
      source: command.source,
      sourceInfo: command.sourceInfo,
    }));
  }, [connected, sendRecordAndWait]);

  const refreshAvailableModels = useCallback(async () => {
    if (!connected) return;
    const response = await sendRecordAndWait({ type: "get_available_models" }, { silent: true });
    if (!response.success) throw new Error(String(response.error ?? "Pi rejected get_available_models."));
  }, [connected, sendRecordAndWait]);

  const loadSettingsModels = useCallback(async (): Promise<PiModel[]> => {
    if (!connected) throw new Error("Open a project to inspect available models.");
    const response = await sendRecordAndWait({ type: "get_available_models" }, { silent: true });
    if (!response.success || !Array.isArray(response.data?.models)) throw new Error(String(response.error ?? "Pi did not return its model catalog."));
    return (response.data.models as PiModel[])
      .filter(model => typeof model?.provider === "string" && typeof model?.id === "string")
      .map(model => ({ provider: model.provider, id: model.id,
        name: typeof model.name === "string" ? model.name : undefined,
        contextWindow: typeof model.contextWindow === "number" ? model.contextWindow : undefined,
        reasoning: model.reasoning === true,
        input: Array.isArray(model.input) ? model.input.filter(value => typeof value === "string") : undefined,
      }));
  }, [connected, sendRecordAndWait]);

  const loadSystemPrompt = useCallback(async (): Promise<string> => {
    if (!connected) throw new Error("Open a project to inspect its system prompt.");
    const session = activeSessionIdRef.current;
    // Recheck discovery before sending a slash command; a missing extension
    // must not accidentally turn the inspection into a model prompt.
    const discovered = await refreshCommands();
    if (!hasSystemPromptCommand(discovered)) throw new Error("System prompt inspection is unavailable. Reload Pi to load the bundled extension.");
    if (session !== activeSessionIdRef.current || isStreamingRef.current || directBashRunningRef.current || inputBlockCountRef.current > 0 || projectSwitchInFlightRef.current) throw new Error("Pi is busy or the session changed. Refresh when idle.");
    return systemPromptRequests.current.request(crypto.randomUUID(), message => sendRecordAndWait({ type: "prompt", message }, { silent: true }));
  }, [connected, refreshCommands, sendRecordAndWait]);

  const rememberPreferredThinking = useCallback((level: string) => {
    preferredThinkingRef.current = level;
    try { writePreferredThinking(window.localStorage, level); } catch {}
  }, []);

  const restorePreferredThinking = useCallback(async (current?: unknown) => {
    try {
      await restoreThinkingPreference(preferredThinkingRef.current ?? null,
        (record) => sendRecordAndWait(record, { silent: true }), current);
    } catch (error) {
      console.warn("Could not restore preferred thinking level", error);
    }
  }, [sendRecordAndWait]);

  const selectModelFromPicker = useCallback(async (model: PiModel) => {
    if (inputBlockCountRef.current > 0) throw new Error("Wait for the current Pi operation to finish.");
    beginInputBlock();
    try {
      const response = await sendRecordAndWait(createSetModelRecord(model), { silent: true });
      if (!response.success) throw new Error(String(response.error ?? "Pi rejected set_model."));
      await restorePreferredThinking();
      if (!isStreamingRef.current && !directBashRunningRef.current) {
        const state = await sendRecordAndWait({ type: "get_state" }, { silent: true });
        if (!state.success) throw new Error(String(state.error ?? "Pi state sync failed."));
      }
    } finally { endInputBlock(); }
  }, [beginInputBlock, endInputBlock, restorePreferredThinking, sendRecordAndWait]);

  // Query capability from Pi when the selected model or runtime changes, not on
  // streaming updates. Ignore stale replies if the user switches models again.
  useEffect(() => {
    setThinkingOptions(null);
    if (!connected || !thinkingModelKey) return;
    let cancelled = false;
    void sendRecordAndWait({ type: "get_available_thinking_levels" }, { silent: true })
      .then((response) => {
        if (!cancelled && response.success) setThinkingOptions({ modelKey: thinkingModelKey, levels: parseThinkingLevels(response.data?.levels) });
      })
      .catch((error) => { if (!cancelled) console.warn("Could not get Pi thinking levels", error); });
    return () => { cancelled = true; };
  }, [connected, thinkingModelKey, sendRecordAndWait]);

  const selectThinkingFromPicker = useCallback(async (level: string) => {
    if (!connected || isStreamingRef.current || directBashRunningRef.current || inputBlockCountRef.current > 0) return;
    if (thinkingOptions?.modelKey !== thinkingModelKey || !thinkingOptions.levels.includes(level) || level === currentThinking) return;
    beginInputBlock();
    try {
      const response = await sendRecordAndWait({ type: "set_thinking_level", level }, { silent: true });
      if (!response.success) throw new Error(String(response.error ?? "Pi rejected thinking level."));
      rememberPreferredThinking(level);
      // Pi can clamp the requested level. Read the effective value, not the request.
      const state = await sendRecordAndWait({ type: "get_state" }, { silent: true });
      if (!state.success) throw new Error(String(state.error ?? "Pi state sync failed."));
    } catch (error) {
      setExtensionNotice({ id: crypto.randomUUID(), kind: "error", message: `Could not change thinking level: ${String(error)}` });
    } finally { endInputBlock(); }
  }, [connected, thinkingOptions, thinkingModelKey, currentThinking, beginInputBlock, endInputBlock, rememberPreferredThinking, sendRecordAndWait]);

  const requestHistorySnapshotRaw = useCallback(async (timeoutMs = HISTORY_SYNC_TIMEOUT_MS): Promise<{
    response: Json;
    records: unknown[];
  }> => {
    const entriesResponse = await sendRecordAndWait(
      { type: "get_entries" },
      { silent: true },
      timeoutMs,
    );
    if (entriesResponse.success) {
      return {
        response: entriesResponse,
        records: historyRecordsFromSessionEntries(
          entriesResponse.data?.entries ?? [],
          entriesResponse.data?.leafId ?? null,
        ),
      };
    }

    const messagesResponse = await sendRecordAndWait(
      { type: "get_messages" },
      { silent: true },
      timeoutMs,
    );
    return {
      response: messagesResponse,
      records: messagesResponse.data?.messages ?? [],
    };
  }, [sendRecordAndWait]);

  const requestState = useCallback(async (silent = true) => {
    if (!connected) return;
    const response = await sendRecordAndWait({ type: "get_state" }, { silent });
    if (!response.success) throw new Error(String(response.error ?? "Pi rejected get_state."));
  }, [connected, sendRecordAndWait]);

  const refreshContextUsage = useCallback(async (silent = true) => {
    if (!connected) return;
    const response = await sendRecordAndWait({ type: "get_session_stats" }, { silent });
    if (!response.success) throw new Error(String(response.error ?? "Pi rejected get_session_stats."));
  }, [connected, sendRecordAndWait]);

  const scheduleLiveContextRefresh = useCallback((immediate = false) => {
    if (!connected) return;
    liveStatsRefreshQueuedRef.current = true;

    const schedule = () => {
      if (liveStatsRefreshInFlightRef.current || liveStatsRefreshTimerRef.current !== null) return;
      const elapsed = Date.now() - liveStatsRefreshLastAtRef.current;
      const delay = immediate ? 0 : Math.max(0, 350 - elapsed);
      liveStatsRefreshTimerRef.current = window.setTimeout(() => {
        liveStatsRefreshTimerRef.current = null;
        if (liveStatsRefreshInFlightRef.current || !liveStatsRefreshQueuedRef.current) return;
        liveStatsRefreshQueuedRef.current = false;
        liveStatsRefreshInFlightRef.current = true;
        const id = `mf-live-stats-${crypto.randomUUID()}`;
        liveStatsRequestIds.current.add(id);
        void sendRecordAndWait({ id, type: "get_session_stats" }, { silent: true })
          .then((response) => {
            if (!response.success) console.warn("Pi rejected live get_session_stats", response.error);
          })
          .catch((error) => console.warn("Could not refresh live Pi context usage", error))
          .finally(() => {
            liveStatsRequestIds.current.delete(id);
            liveStatsRefreshInFlightRef.current = false;
            liveStatsRefreshLastAtRef.current = Date.now();
            if (liveStatsRefreshQueuedRef.current) schedule();
          });
      }, delay);
    };

    schedule();
  }, [connected, sendRecordAndWait]);

  const cancelScheduledLiveContextRefresh = useCallback(() => {
    if (liveStatsRefreshTimerRef.current !== null) {
      window.clearTimeout(liveStatsRefreshTimerRef.current);
      liveStatsRefreshTimerRef.current = null;
    }
    liveStatsRefreshQueuedRef.current = false;
  }, []);

  const loadCurrentHistory = useCallback(async () => {
    if (!connected) return;
    const response = await requestHistorySnapshot();
    if (!response.success) throw new Error(String(response.error ?? "Pi rejected the history request."));
  }, [connected, requestHistorySnapshot]);

  const resyncActiveSession = useCallback(async (clearTranscript = false) => {
    if (clearTranscript) {
      restoreOnNextHistoryRef.current = true;
      cancelScheduledLiveContextRefresh();
      setHistoryLoading(true);
      // Session restoration changes the transcript, not the project list.
      // Keep its rows mounted so switching chats never flashes Loading sessions.
      setSessionsError(false);
      itemsRef.current = [];
      setItems([]);
      setPostCompactionContextEstimate(null);
      resetTransientRuntime();
      frozenTranscriptItemsRef.current = null;
      setFrozenTranscriptItems(null);
      setAutoScrollMode(true);
      cancelAutoFollowMotion();
      clearReaderScrollLock();
    }
    try {
      // Resolve the destination session before applying history. Pi replies to
      // parallel RPC requests in any order; a history-first reply used the
      // previous session key and could restore the wrong scroll position.
      const stateResponse = await sendRecordAndWait({ type: "get_state" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
      if (!stateResponse.success) throw new Error(String(stateResponse.error ?? "Pi state sync failed."));
      const [historyResponse, statsResponse] = await Promise.all([
        requestHistorySnapshot(HISTORY_SYNC_TIMEOUT_MS),
        sendRecordAndWait({ type: "get_session_stats" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS),
      ]);
      for (const response of [stateResponse, historyResponse, statsResponse]) {
        if (!response.success) throw new Error(String(response.error ?? `${response.command ?? "Pi sync"} failed.`));
      }
      await refreshSessions(lastCwd.current || cwd);
      return { stateResponse, historyResponse, statsResponse };
    } finally {
      if (clearTranscript) setHistoryLoading(false);
    }
  }, [cancelAutoFollowMotion, cancelScheduledLiveContextRefresh, clearReaderScrollLock, cwd, refreshSessions, requestHistorySnapshot, resetTransientRuntime, sendRecordAndWait, setAutoScrollMode]);

  const restorePreferredModel = useCallback(async () => {
    const preferred = preferredModelRef.current;
    if (preferred) {
      const response = await sendRecordAndWait(
        { type: "set_model", provider: preferred.provider, modelId: preferred.id },
        { silent: true },
        INTERRUPT_SYNC_TIMEOUT_MS,
      );
      if (!response.success) console.warn("Could not restore preferred model after session mutation", response.error);
    }
    if (preferredThinkingRef.current) {
      await restorePreferredThinking();
      const state = await sendRecordAndWait({ type: "get_state" }, { silent: true });
      if (!state.success) console.warn("Could not synchronize restored thinking level", state.error);
    }
  }, [restorePreferredThinking, sendRecordAndWait]);

  const switchSessionAndResync = useCallback(async (sessionPath: string): Promise<boolean> => {
    const path = sessionPath.trim();
    if (!path) return false;
    saveVisibleViewport(lastCwd.current || cwd, activeSessionPathRef.current);
    beginInputBlock();
    const id = `mf-switch-${crypto.randomUUID()}`;
    pendingSessionSwitch.current.set(id, path);
    managedSessionMutationIds.current.add(id);
    try {
      const response = await sendRecordAndWait({ id, type: "switch_session", sessionPath: path }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
      if (!response.success) throw new Error(String(response.error ?? "Pi rejected switch_session."));
      if (response.data?.cancelled) return false;
      await resyncActiveSession(true);
      await restorePreferredModel();
      return true;
    } finally {
      pendingSessionSwitch.current.delete(id);
      managedSessionMutationIds.current.delete(id);
      endInputBlock();
    }
  }, [beginInputBlock, cwd, endInputBlock, restorePreferredModel, resyncActiveSession, saveVisibleViewport, sendRecordAndWait]);

  const reconcileProviderAbortAfterSettlement = useCallback(async () => {
    beginInputBlock();
    setStreamingState(true);
    setGenerationStatus("Synchronizing interrupted turn");
    try {
      const [messagesResponse, historySnapshot, statsResponse] = await Promise.all([
        // get_messages remains the interruption-safety source because dangling
        // tool calls must match Pi's current model-visible context.
        sendRecordAndWait({ type: "get_messages" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS),
        // Fetch the authoritative full display branch without applying the usual
        // history landing behavior. A provider-abort reconciliation must not drag
        // a reader who intentionally scrolled up back to the bottom.
        requestHistorySnapshotRaw(HISTORY_SYNC_TIMEOUT_MS),
        sendRecordAndWait({ type: "get_session_stats" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS),
      ]);
      for (const response of [messagesResponse, historySnapshot.response, statsResponse]) {
        if (!response.success) {
          throw new Error(String(response.error ?? `${response.command ?? "Pi sync"} failed after provider abort.`));
        }
      }

      // Parse the full branch as part of reconciliation so provider-aborted
      // history is validated with the same interrupted-state rules used on
      // session restore, without replacing the live reader viewport.
      void historyToTranscript(historySnapshot.records);

      const unmatchedCalls = unmatchedToolCallIds(messagesResponse.data?.messages);
      if (unmatchedCalls.length > 0 && incognitoRef.current) {
        append({ kind: "error", title: "Interrupted tool state", text: "Pi has incomplete tool calls. Automatic fork recovery is disabled in incognito mode. Start a new session if the provider rejects the next prompt." });
      } else if (unmatchedCalls.length > 0) {
        let recovered = false;
        try {
          const candidatesResponse = await sendRecordAndWait(
            { type: "get_fork_messages" },
            { silent: true },
            INTERRUPT_SYNC_TIMEOUT_MS,
          );
          const candidate = candidatesResponse.success
            ? latestForkCandidate(candidatesResponse.data)
            : null;
          if (candidate) {
            const forkId = `mf-recover-${crypto.randomUUID()}`;
            managedSessionMutationIds.current.add(forkId);
            try {
              const forkResponse = await sendRecordAndWait(
                { id: forkId, type: "fork", entryId: candidate.entryId },
                { silent: true },
                INTERRUPT_SYNC_TIMEOUT_MS,
              );
              if (forkResponse.success && !forkResponse.data?.cancelled) {
                const recoveredPrompt = typeof forkResponse.data?.text === "string"
                  ? forkResponse.data.text
                  : candidate.text;
                composerDraftSetterRef.current((current) =>
                  mergeRecoveredPrompt(current, recoveredPrompt),
                );
                await resyncActiveSession(true);
                await restorePreferredModel();
                append({
                  kind: "system",
                  title: "Interrupted turn recovered",
                  text: `Pi persisted ${unmatchedCalls.length} dangling tool call${unmatchedCalls.length === 1 ? "" : "s"} after the provider abort. Molten Forge moved the active session to a clean fork before the interrupted turn and restored that prompt to the composer. The original interrupted branch remains in Pi history for inspection.`,
                });
                recovered = true;
              }
            } finally {
              managedSessionMutationIds.current.delete(forkId);
            }
          }
        } catch (error) {
          console.warn("Could not create a clean fork after provider-abort dangling tool calls", error);
        }

        if (!recovered) {
          append({
            kind: "error",
            title: "Interrupted tool state",
            text: `Pi persisted ${unmatchedCalls.length} tool call${unmatchedCalls.length === 1 ? "" : "s"} without a matching tool result after the provider abort. Automatic clean-fork recovery was unavailable, so this session tail may be rejected by another provider or harness.`,
          });
        }
      }

      const stateResponse = await sendRecordAndWait(
        { type: "get_state" },
        { silent: true },
        INTERRUPT_SYNC_TIMEOUT_MS,
      );
      if (!stateResponse.success) {
        throw new Error(String(stateResponse.error ?? "Pi state sync failed after provider abort."));
      }
      const runtime = runtimeStateAfterInterrupt(stateResponse.data);
      if (runtime.busy) {
        throw new Error("Pi remained busy after provider abort settlement.");
      }
      await refreshSessions(lastCwd.current || cwd);
    } catch (error) {
      console.warn("Could not fully reconcile provider-aborted turn", error);
      append({
        kind: "error",
        title: "Interrupted turn sync",
        text: `Could not fully resynchronize the provider-aborted turn: ${String(error)}`,
      });
    } finally {
      resetTransientRuntime();
      setGenerationStatus(null);
      setStreamingState(false);
      endInputBlock();
    }
  }, [
    append,
    beginInputBlock,
    cwd,
    endInputBlock,
    refreshSessions,
    requestHistorySnapshotRaw,
    resetTransientRuntime,
    resyncActiveSession,
    restorePreferredModel,
    sendRecordAndWait,
    setStreamingState,
  ]);

  const interruptGeneration = useCallback((): Promise<boolean> => {
    if (interruptInFlightRef.current) return interruptInFlightRef.current;
    if (!connected || !isStreamingRef.current) return Promise.resolve(true);

    speechPlayer.stopAutomatic();
    interruptCompactionAbortReassertedRef.current = false;
    const operation = (async (): Promise<boolean> => {
      setGenerationStatus("Stopping");
      try {
        const clearQueueResponse = await sendRecordAndWait({ type: "clear_queue" }, { silent: true }, INTERRUPT_CLEAR_QUEUE_TIMEOUT_MS);
        if (clearQueueResponse.success) {
          const restored = queuedTextFromClearQueue(clearQueueResponse.data);
          if (restored.length > 0) composerDraftSetterRef.current((current) => mergeRestoredQueuedText(current, restored));
        } else {
          console.warn("Pi rejected clear_queue before abort", clearQueueResponse.error);
        }
      } catch (error) {
        console.warn("Could not clear Pi queued messages before abort", error);
      }

      // Some extensions do not pass the run's abort signal to their UI dialog.
      // Release outstanding requests before waiting for Pi to settle the abort.
      await Promise.all(extensionPrompts.current.ids.map(id => replyToExtensionPrompt(id, { cancelled: true })));
      const abortResponse = await sendRecordAndWait({ type: "abort" }, { silent: true }, INTERRUPT_ABORT_TIMEOUT_MS);
      if (!abortResponse.success) throw new Error(String(abortResponse.error ?? "Pi rejected the abort request."));
      markRunningRuntimeInterrupted();

      const interruptStartedAt = Date.now();
      let ordinaryIdleDeadline = interruptStartedAt + INTERRUPT_IDLE_SETTLE_TIMEOUT_MS;
      let stateResponse = await sendRecordAndWait({ type: "get_state" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
      if (!stateResponse.success) throw new Error(String(stateResponse.error ?? "Pi state sync failed after abort."));
      let runtime = runtimeStateAfterInterrupt(stateResponse.data);
      let wasCompacting = runtime.isCompacting;

      while (runtime.busy) {
        if (runtime.isCompacting) {
          // Pi's current RPC abort can acknowledge success while an automatic
          // compaction summary is still running. Treat Stop as a persistent user
          // intention instead of surfacing a false terminal error after 60s.
          setStreamingState(true);
          setGenerationStatus("Stopping compaction…");

          if (Date.now() - interruptStartedAt >= INTERRUPT_COMPACTION_RESTART_TIMEOUT_MS) {
            const sessionToRestore = typeof stateResponse.data?.sessionFile === "string"
              ? stateResponse.data.sessionFile
              : activeSessionPath;
            const preserveAutoFollow = shouldAutoScroll.current;

            setGenerationStatus("Restarting Pi to stop compaction…");
            cancelScheduledLiveContextRefresh();
            resetTransientRuntime();
            await invoke("stop_pi").catch(() => {});
            rejectPendingRpcResponses("Pi restarted to stop stalled compaction.");
            extensionPrompts.current.clear();
            setExtensionDialog(null);
            await new Promise<void>((resolve) => window.setTimeout(resolve, 150));

            const connectedAgain = await connect(lastCwd.current || cwd, undefined, incognitoRef.current);
            if (!connectedAgain) throw new Error("Could not restart Pi after stalled compaction.");
            if (sessionToRestore) {
              const restored = await switchSessionAndResync(sessionToRestore);
              if (!restored) throw new Error("Could not restore the active session after stopping stalled compaction.");
            }
            setAutoScrollMode(preserveAutoFollow);

            stateResponse = await sendRecordAndWait({ type: "get_state" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
            if (!stateResponse.success) throw new Error(String(stateResponse.error ?? "Pi state sync failed after compaction restart."));
            runtime = runtimeStateAfterInterrupt(stateResponse.data);
            if (runtime.busy) throw new Error("Pi remained busy after the compaction restart fallback.");
            break;
          }
        } else {
          setGenerationStatus("Stopping");

          // A compaction can swallow the first abort and then resume the agent.
          // Reassert the same Stop request as soon as Pi leaves compaction.
          if (wasCompacting) {
            if (!interruptCompactionAbortReassertedRef.current) {
              interruptCompactionAbortReassertedRef.current = true;
              const followUpAbort = await sendRecordAndWait({ type: "abort" }, { silent: true }, INTERRUPT_ABORT_TIMEOUT_MS);
              if (!followUpAbort.success) throw new Error(String(followUpAbort.error ?? "Pi rejected the post-compaction abort request."));
            }
            ordinaryIdleDeadline = Date.now() + INTERRUPT_IDLE_SETTLE_TIMEOUT_MS;
          } else if (Date.now() >= ordinaryIdleDeadline) {
            setStreamingState(true);
            setGenerationStatus(runtime.status);
            throw new Error("Pi remained busy after abort; refusing to treat the session as safely settled.");
          }
        }

        wasCompacting = runtime.isCompacting;
        await new Promise<void>((resolve) => window.setTimeout(resolve, INTERRUPT_IDLE_POLL_INTERVAL_MS));
        stateResponse = await sendRecordAndWait({ type: "get_state" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
        if (!stateResponse.success) throw new Error(String(stateResponse.error ?? "Pi state sync failed while waiting for idle."));
        runtime = runtimeStateAfterInterrupt(stateResponse.data);
      }

      const [statsResponse, messagesResponse, historyResponse] = await Promise.all([
        sendRecordAndWait({ type: "get_session_stats" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS),
        // get_messages is still the right source for interruption safety because
        // unmatched tool calls are checked against Pi's current model-visible context.
        sendRecordAndWait({ type: "get_messages" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS),
        requestHistorySnapshot(HISTORY_SYNC_TIMEOUT_MS),
      ]);
      for (const response of [statsResponse, messagesResponse, historyResponse]) {
        if (!response.success) throw new Error(String(response.error ?? `${response.command ?? "Pi sync"} failed after abort.`));
      }

      const unmatchedCalls = unmatchedToolCallIds(messagesResponse.data?.messages);
      if (unmatchedCalls.length > 0 && incognitoRef.current) {
        append({ kind: "error", title: "Interrupted tool state", text: "Pi has incomplete tool calls. Automatic fork recovery is disabled in incognito mode. Start a new session if the provider rejects the next prompt." });
      } else if (unmatchedCalls.length > 0) {
        let recovered = false;
        try {
          const candidatesResponse = await sendRecordAndWait({ type: "get_fork_messages" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
          const candidate = candidatesResponse.success ? latestForkCandidate(candidatesResponse.data) : null;
          if (candidate) {
            const forkId = `mf-recover-${crypto.randomUUID()}`;
            managedSessionMutationIds.current.add(forkId);
            try {
              const forkResponse = await sendRecordAndWait({ id: forkId, type: "fork", entryId: candidate.entryId }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
              if (forkResponse.success && !forkResponse.data?.cancelled) {
                const recoveredPrompt = typeof forkResponse.data?.text === "string" ? forkResponse.data.text : candidate.text;
                composerDraftSetterRef.current((current) => mergeRecoveredPrompt(current, recoveredPrompt));
                await resyncActiveSession(true);
                await restorePreferredModel();
                append({
                  kind: "system",
                  title: "Interrupted turn recovered",
                  text: `Pi persisted ${unmatchedCalls.length} dangling tool call${unmatchedCalls.length === 1 ? "" : "s"}. Molten Forge moved the active session to a clean fork before the interrupted turn and restored that prompt to the composer. The original interrupted branch remains in Pi history for inspection.`,
                });
                recovered = true;
              }
            } finally {
              managedSessionMutationIds.current.delete(forkId);
            }
          }
        } catch (error) {
          console.warn("Could not create a clean fork after interrupted dangling tool calls", error);
        }
        if (!recovered) {
          append({
            kind: "error",
            title: "Interrupted tool state",
            text: `Pi persisted ${unmatchedCalls.length} tool call${unmatchedCalls.length === 1 ? "" : "s"} without a matching tool result after the abort. Automatic clean-fork recovery was unavailable, so this session tail may be rejected by another provider or harness.`,
          });
        }
      }

      flushFrozenTranscriptAtSettle();
      setStreamingState(false);
      setGenerationStatus(null);
      extensionPrompts.current.clear();
      setExtensionDialog(null);
      resetTransientRuntime();
      await refreshSessions(lastCwd.current || cwd);
      return true;
    })().catch((error) => {
      append({ kind: "error", text: `Could not stop generation cleanly: ${String(error)}` });
      void sendRecord({ type: "get_state" }, { silent: true }).catch(() => {});
      return false;
    });

    interruptInFlightRef.current = operation;
    operation.finally(() => {
      if (interruptInFlightRef.current === operation) interruptInFlightRef.current = null;
      interruptCompactionAbortReassertedRef.current = false;
    });
    return operation;
  }, [activeSessionPath, append, cancelScheduledLiveContextRefresh, connected, cwd, flushFrozenTranscriptAtSettle, refreshSessions, rejectPendingRpcResponses, requestHistorySnapshot, markRunningRuntimeInterrupted, resetTransientRuntime, resyncActiveSession, restorePreferredModel, replyToExtensionPrompt, sendRecord, sendRecordAndWait, setAutoScrollMode, setStreamingState, switchSessionAndResync]);

  useEffect(() => {
    let active = true;
    let bridgeInitialized = false;
    let piChecked = false;
    const cleanups: Array<() => void> = [];
    const piDeltas = createPiDeltaCoalescer((record) => handleRecordRef.current(record));
    const finishInitialLoad = () => {
      if (active && bridgeInitialized && piChecked) setAppInitializing(false);
    };

    void (async () => {
      try {
        const unlisten = await Promise.all([
          listen<string>("pi-record", (event) => {
            if (!active) return;
            try {
              piDeltas.push(JSON.parse(event.payload));
            } catch (error) {
              append({ kind: "error", text: `Invalid Pi record: ${String(error)}\n${event.payload}` });
            }
          }),
          listen<string>("pi-stderr", (event) => {
            if (!active || !event.payload.trim()) return;
            const line = event.payload.trim();
            recentPiStderrRef.current = [...recentPiStderrRef.current.slice(-11), line];
            console.warn("[Pi stderr]", line);
          }),
          listen<Json>("pi-process", (event) => {
            if (!active) return;
            // Drain any last text before acting on process stop/restart.
            piDeltas.flush();
            const state = event.payload?.state;
            const eventPid = typeof event.payload?.pid === "number" ? event.payload.pid : null;
            if (state === "started") {
              if (eventPid !== null) activePiPidRef.current = eventPid;
              // Process existence is not RPC readiness. connect()/runtime recovery
              // marks the UI connected only after a correlated readiness sync.
            }
            if (state === "stopped" || state === "exited") {
              // A stopped Pi can finish draining stdout after a replacement Pi has
              // already started. Never let that stale reader tear down the new RPC
              // handshake or reject its pending requests.
              if (
                eventPid !== null
                && activePiPidRef.current !== null
                && eventPid !== activePiPidRef.current
              ) {
                return;
              }
              activePiPidRef.current = null;
              rejectPendingRpcResponses(`Pi process ${state}.`);
              silentRequestIds.current.clear();
              historyRequestIds.current.clear();
              pendingSessionSwitch.current.clear();
              pendingThinkingSet.current.clear();
              managedSessionMutationIds.current.clear();
              copyRequestIds.current.clear();
              setPiQueue({ steering: [], followUp: [] });
              if (liveStatsRefreshTimerRef.current !== null) {
                window.clearTimeout(liveStatsRefreshTimerRef.current);
                liveStatsRefreshTimerRef.current = null;
              }
              liveStatsRefreshQueuedRef.current = false;
              directBashCommands.current.clear();
              inputBlockCountRef.current = 0;
              resetTransientRuntime();
              setConnected(false);
              if (incognitoRef.current) {
                itemsRef.current = []; setItems([]); setActiveSessionName(null);
                composerDraftSetterRef.current("");
              }
              setHistoryLoading(false);
              frozenTranscriptItemsRef.current = null;
              setFrozenTranscriptItems(null);
              setStreamingState(false);
              setBashRunningState(false);
              setInputBlocked(false);
              setGenerationStatus(null);
              extensionPrompts.current.clear();
              setExtensionDialog(null);
              setStatus({});
              setPiRelease(null);
              setExtensionWidgets({});
              setExtensionNotice(null);
            }
          }),
        ]);
        if (!active) {
          unlisten.forEach((fn) => fn());
          return;
        }
        cleanups.push(...unlisten);

        const runtime = await invoke<{ cwd: string; approved: boolean; incognito?: boolean } | null>("get_pi_runtime_status").catch(() => null);
        if (!active) return;
        if (runtime?.cwd) {
          setRuntimeIncognito(runtime.incognito === true);
          lastCwd.current = runtime.cwd;
          setCwd(runtime.cwd);
          frozenTranscriptItemsRef.current = null;
          setFrozenTranscriptItems(null);
          setAutoScrollMode(true);
          clearReaderScrollLock();
          const ready = await sendRecordAndWait({ type: "get_state" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
          if (!ready.success) throw new Error(String(ready.error ?? "Pi readiness handshake failed."));
          setHistoryLoading(true);
          const responses = await Promise.all([
            sendRecordAndWait({ type: "get_commands" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS),
            sendRecordAndWait({ type: "get_available_models" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS),
            sendRecordAndWait({ type: "get_session_stats" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS),
            requestHistorySnapshot(HISTORY_SYNC_TIMEOUT_MS),
          ]);
          for (const response of responses) {
            if (!response.success) throw new Error(String(response.error ?? `${response.command ?? "Pi initialization"} failed.`));
          }
          setHistoryLoading(false);
          setConnected(true);
          await refreshSessions(runtime.cwd);
        } else {
          const storedCwd = getStoredWorkingDirectory();
          if (storedCwd) {
            setCwd(storedCwd);
          } else {
            const defaultCwd = await invoke<string>("get_default_cwd").catch(() => "");
            if (active && defaultCwd) setCwd(defaultCwd);
          }
        }
      } catch (error) {
        setHistoryLoading(false);
        console.error("Failed to initialize Pi bridge", error);
      } finally {
        bridgeInitialized = true;
        finishInitialLoad();
      }
    })();

    invoke<string>("check_pi")
      .then((value) => active && setPiVersion(value))
      .catch((error) => active && setPiVersion(`Not found: ${String(error)}`))
      .finally(() => {
        piChecked = true;
        finishInitialLoad();
      });

    return () => {
      active = false;
      piDeltas.dispose();
      rejectPendingRpcResponses("Pi event bridge was disposed.");
      cleanups.forEach((fn) => fn());
    };
    // Event listeners intentionally live for the whole app lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    if (readerScrollLockRef.current) {
      scheduleReaderScrollLockRestore();
      return;
    }
    if (shouldAutoScroll.current) {
      scheduleScrollToBottom();
    }
  }, [visibleTranscriptItems, isStreaming, extensionDialog, scheduleReaderScrollLockRestore, scheduleScrollToBottom]);

  useEffect(() => {
    const content = transcriptContentRef.current;
    if (!content) return;
    const observer = new ResizeObserver(() => {
      syncScrollToBottomAffordance();
      if (readerScrollLockRef.current) {
        scheduleReaderScrollLockRestore();
        return;
      }
      // CodeMirror and wrapped Markdown can finish measuring after the React
      // commit. Re-arm the same old-Molten-Forge lerp when that real geometry
      // changes instead of introducing a second scroll-correction strategy.
      if (shouldAutoScroll.current) {
        scheduleScrollToBottom();
      }
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, [
    connected,
    activeSessionPath,
    scheduleReaderScrollLockRestore,
    scheduleScrollToBottom,
    syncScrollToBottomAffordance,
  ]);

  useEffect(() => {
    const handleDocumentKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || browsedConversationRef.current) return;
      const target = event.target instanceof HTMLElement ? event.target : null;

      if (
        keyboardActivatesReaderLayoutInteraction(event.key)
        && target?.closest(READER_LAYOUT_INTERACTION_SELECTOR)
      ) {
        // Expanding an activity control at the live bottom is not a request to
        // stop receiving Pi events. Preserve reader ownership only if the
        // user had actually left the auto-following live frontier.
        if (shouldKeepLiveFollowOnActivityInteraction(isStreamingRef.current, shouldAutoScroll.current)) return;
        if (!transcriptRef.current || !chatHasScrollableContent(transcriptRef.current)) return;
        markManualScrollInput(TOUCH_SCROLL_INPUT_MS);
        disableAutoFollow(true);
        holdReaderAnchorThroughLayoutChange();
        return;
      }

      if (!keyboardMarksManualScroll(event.key)) return;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target?.isContentEditable) return;
      // No scrolling is possible in a new/short chat. Do not freeze its
      // first Pi tool events due to an Up key or while Settings is visible.
      if (settingsOpen || !transcriptRef.current || !chatHasScrollableContent(transcriptRef.current)) return;
      clearReaderScrollLock();
      markManualScrollInput(TOUCH_SCROLL_INPUT_MS);
      if (keyboardStopsAutoFollow(event.key)) disableAutoFollow(true);
    };
    document.addEventListener("keydown", handleDocumentKeyDown, { capture: true });
    return () => document.removeEventListener("keydown", handleDocumentKeyDown, { capture: true });
  }, [clearReaderScrollLock, disableAutoFollow, holdReaderAnchorThroughLayoutChange, markManualScrollInput, settingsOpen]);

  useEffect(() => {
    if (isStreaming && autoScrollEnabled) scheduleScrollToBottom();
  }, [autoScrollEnabled, isStreaming, scheduleScrollToBottom]);

  useEffect(() => () => {
    cancelAutoFollowMotion();
    clearReaderScrollLock();
    if (liveStatsRefreshTimerRef.current !== null) {
      window.clearTimeout(liveStatsRefreshTimerRef.current);
      liveStatsRefreshTimerRef.current = null;
    }
    if (transcriptScrollFrameRef.current !== null) {
      window.cancelAnimationFrame(transcriptScrollFrameRef.current);
      transcriptScrollFrameRef.current = null;
    }
  }, [cancelAutoFollowMotion, clearReaderScrollLock]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHAT_WIDTH_STORAGE_KEY, String(Math.round(chatWidth)));
    } catch {
      // Ignore persistence failures; resizing still works for the current run.
    }
  }, [chatWidth]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(Math.round(sidebarWidth)));
    } catch {
      // Ignore persistence failures; resizing still works for the current run.
    }
  }, [sidebarWidth]);

  useEffect(() => {
    try { window.localStorage.setItem(AUTO_EXPAND_THINKING_STORAGE_KEY, String(autoExpandThinking)); } catch {}
  }, [autoExpandThinking]);

  useEffect(() => {
    try { window.localStorage.setItem(AUTO_EXPAND_TOOLS_STORAGE_KEY, String(autoExpandTools)); } catch {}
  }, [autoExpandTools]);

  useEffect(() => {
    try { window.localStorage.setItem(TOOL_DESCRIPTIONS_STORAGE_KEY, String(preferToolDescriptions)); } catch {}
  }, [preferToolDescriptions]);

  useEffect(() => {
    try { window.localStorage.setItem(TIMELINE_MODE_STORAGE_KEY, timelineMode); } catch {}
  }, [timelineMode]);

  useEffect(() => {
    try { window.localStorage.setItem(BACKGROUND_COMPLETION_NOTIFICATION_KEY, String(notifyWhenBackground)); } catch {}
  }, [notifyWhenBackground]);

  useEffect(() => {
    try { window.localStorage.setItem(BACKGROUND_COMPLETION_SOUND_KEY, String(soundWhenBackground)); } catch {}
  }, [soundWhenBackground]);

  const changeBackgroundNotificationSetting = useCallback(async (enabled: boolean) => {
    setNotificationError(null);
    if (!enabled) { setNotifyWhenBackground(false); return; }
    try {
      // Ask only as a direct consequence of the user's Settings interaction,
      // never unexpectedly at agent_settled.
      const granted = await isPermissionGranted() || (await requestPermission()) === "granted";
      if (granted) setNotifyWhenBackground(true);
      else setNotificationError("System notification permission was not granted.");
    } catch (error) {
      setNotificationError(`Could not enable system notifications: ${String(error)}`);
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset.appFont = appFontFamily;
    writeAppFontFamily(window.localStorage, appFontFamily);
  }, [appFontFamily]);

  useEffect(() => {
    document.documentElement.style.setProperty("--app-letter-spacing", `${appLetterSpacing[appFontFamily]}px`);
    try { writeAppLetterSpacing(window.localStorage, appLetterSpacing); } catch {}
  }, [appFontFamily, appLetterSpacing]);

  useEffect(() => {
    document.documentElement.style.setProperty("--app-chat-font-size", `${appFontSizes[appFontFamily]}px`);
    try { writeAppFontSizes(window.localStorage, appFontSizes); } catch {}
  }, [appFontFamily, appFontSizes]);

  useEffect(() => {
    try { writeUiScale(window.localStorage, uiScale); } catch {}
    // Native page zoom keeps DOM coordinates and scroll measurements in CSS px.
    // Debounce dragging so the range control does not constantly move under the pointer.
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        await getCurrentWebview().setZoom(uiScale / 100);
        if (!cancelled) setUiScaleError(null);
      } catch (error) {
        if (!cancelled) setUiScaleError(`Could not apply UI size: ${String(error)}`);
      }
    }, 120);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [uiScale]);

  useEffect(() => {
    try { window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(!sidebarVisible)); } catch {}
  }, [sidebarVisible]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setSettingsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [settingsOpen]);

  // The composer lives in the chat grid's second row. Browser layout owns the
  // entire dock/mask alignment; no overlap offsets are written to CSS. Keep
  // only scroll ownership synchronized when its height or viewport changes.
  useLayoutEffect(() => {
    const composerWrap = composerWrapRef.current;
    const transcript = transcriptRef.current;
    if (!composerWrap || !transcript || (!connected && !switchingFolder)) return;

    let frame = 0;
    let previousGeometry = [transcript.clientWidth, transcript.clientHeight, composerWrap.clientHeight];
    const sync = () => {
      const geometry = [transcript.clientWidth, transcript.clientHeight, composerWrap.clientHeight];
      if (transcript.clientHeight <= 0 || transcript.clientWidth <= 0) return;
      const changed = geometry.some((value, index) => value !== previousGeometry[index]);
      previousGeometry = geometry;
      // ResizeObserver fires on observation/resume as well as actual resize.
      // Explicit landings already own forced scroll; real resize uses the normal lerp.
      if (shouldAutoScroll.current && changed && transcript.clientHeight > 0) {
        scheduleScrollToBottom(false);
      } else if (readerScrollLockRef.current) {
        scheduleReaderScrollLockRestore();
      }
      syncScrollToBottomAffordance();
    };
    const scheduleSync = () => {
      if (frame) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(sync);
    };
    const observer = new ResizeObserver(scheduleSync);
    observer.observe(composerWrap);
    observer.observe(transcript);
    window.addEventListener("resize", scheduleSync);
    return () => {
      window.removeEventListener("resize", scheduleSync);
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [
    activeSessionPath,
    connected,
    scheduleReaderScrollLockRestore,
    scheduleScrollToBottom,
    switchingFolder,
    syncScrollToBottomAffordance,
  ]);

  useLayoutEffect(() => {
    const pane = chatPaneRef.current;
    const transcript = transcriptRef.current;
    const content = transcriptContentRef.current;
    if (!pane || !transcript || !content || (!connected && !switchingFolder)) return;

    let frame = 0;
    const sync = () => {
      const paneRect = pane.getBoundingClientRect();
      const contentRect = content.getBoundingClientRect();
      const geometry = chatContentGeometry(
        paneRect.left,
        paneRect.width,
        contentRect.left,
        contentRect.width,
      );
      pane.style.setProperty("--chat-content-physical-width", `${geometry.width}px`);
      pane.style.setProperty("--chat-content-center-offset", `${geometry.centerOffset}px`);
    };
    const scheduleSync = () => {
      if (frame) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(sync);
    };

    sync();
    const observer = new ResizeObserver(scheduleSync);
    observer.observe(pane);
    observer.observe(transcript);
    observer.observe(content);
    return () => {
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [activeSessionPath, chatWidth, connected, settingsOpen, sidebarVisible, switchingFolder]);

  function updateChatResizeHandle(_side: "left" | "right", clientY: number) {
    const guides = chatWidthGuidesRef.current;
    if (!guides) return;
    const rect = guides.getBoundingClientRect();
    const y = chatResizeMarkerY(clientY, rect.top, rect.height);
    setChatResizeMarker({ y, visible: true });
  }

  function resizeChatToPointer(side: "left" | "right", clientX: number, clientY: number) {
    const pane = chatPaneRef.current;
    if (!pane) return;
    const rect = pane.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const halfWidth = side === "right" ? clientX - centerX : centerX - clientX;
    const maxWidth = Math.max(320, rect.width - CHAT_SIDE_GUTTER);
    const minWidth = Math.min(MIN_CHAT_WIDTH, maxWidth);
    const nextWidth = Math.round(Math.max(minWidth, Math.min(maxWidth, halfWidth * 2)));
    setChatWidth(nextWidth);
    updateChatResizeHandle(side, clientY);
  }

  function beginChatWidthResize(side: "left" | "right", event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault();
    activeChatResizeSideRef.current = side;
    document.body.classList.add("chat-width-resizing");
    resizeChatToPointer(side, event.clientX, event.clientY);

    const handlePointerMove = (moveEvent: PointerEvent) => {
      resizeChatToPointer(side, moveEvent.clientX, moveEvent.clientY);
    };
    const handlePointerUp = () => {
      activeChatResizeSideRef.current = null;
      document.body.classList.remove("chat-width-resizing");
      document.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerup", handlePointerUp);
    };

    document.addEventListener("pointermove", handlePointerMove);
    document.addEventListener("pointerup", handlePointerUp);
  }

  function handleChatResizeHover(side: "left" | "right", event: ReactPointerEvent<HTMLDivElement>) {
    updateChatResizeHandle(side, event.clientY);
  }

  function handleChatResizeLeave(side: "left" | "right") {
    if (activeChatResizeSideRef.current === side) return;
    setChatResizeMarker((current) => ({ ...current, visible: false }));
  }

  function updateSidebarResizeMarker(clientY: number) {
    const sidebar = sessionSidebarRef.current;
    if (!sidebar) return;
    const rect = sidebar.getBoundingClientRect();
    const y = Math.max(18, Math.min(rect.height - 18, clientY - rect.top));
    setSidebarResizeMarker({ y, visible: true });
  }

  function beginSidebarResize(event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault();
    sidebarResizingRef.current = true;
    document.body.classList.add("sidebar-width-resizing");
    updateSidebarResizeMarker(event.clientY);

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const sidebar = sessionSidebarRef.current;
      if (!sidebar) return;
      const workspaceWidth = sidebar.parentElement?.getBoundingClientRect().width ?? window.innerWidth;
      const maxWidth = Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, workspaceWidth - 440));
      const nextWidth = Math.round(Math.max(MIN_SIDEBAR_WIDTH, Math.min(maxWidth, moveEvent.clientX)));
      setSidebarWidth(nextWidth);
      updateSidebarResizeMarker(moveEvent.clientY);
    };
    const handlePointerUp = () => {
      sidebarResizingRef.current = false;
      document.body.classList.remove("sidebar-width-resizing");
      document.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerup", handlePointerUp);
    };

    document.addEventListener("pointermove", handlePointerMove);
    document.addEventListener("pointerup", handlePointerUp);
  }

  const handleTranscriptScroll = useCallback(() => {
    if (transcriptScrollFrameRef.current !== null) return;
    transcriptScrollFrameRef.current = window.requestAnimationFrame(() => {
      transcriptScrollFrameRef.current = null;
      const transcript = transcriptRef.current;
      if (!transcript) return;

      const previousScrollTop = lastTranscriptScrollTopRef.current;
      const currentScrollTop = transcript.scrollTop;
      lastTranscriptScrollTopRef.current = currentScrollTop;
      syncScrollToBottomAffordance();
      if (!historyLoading && !reloadViewport && Date.now() - lastViewportSnapshotAtRef.current >= 250) {
        lastViewportSnapshotAtRef.current = Date.now();
        saveVisibleViewport(lastCwd.current || cwd, activeSessionPathRef.current);
      }
      if (shouldAutoScroll.current) return;

      const now = Date.now();
      if (now < programmaticScrollUntilRef.current) return;
      if (now >= manualScrollInputUntilRef.current) return;

      const distanceFromBottom = chatDistanceFromBottom({
        scrollHeight: transcript.scrollHeight,
        scrollTop: currentScrollTop,
        clientHeight: transcript.clientHeight,
      });
      if (shouldResumeAutoFollowFromManualScroll({
        previousScrollTop,
        currentScrollTop,
        distanceFromBottom,
      })) {
        resumeAutoFollow();
      }
    });
  }, [cwd, historyLoading, reloadViewport, resumeAutoFollow, saveVisibleViewport, syncScrollToBottomAffordance]);

  const handleTranscriptWheel = useCallback((event: ReactWheelEvent<HTMLElement>) => {
    // React receives bubbled wheel events from Thinking, tool output and
    // CodeMirror. If an inner viewport can scroll in this direction, it owns
    // the wheel: freezing the outer transcript would hide subsequent Pi
    // activity despite the reader still being at the live chat bottom.
    const transcript = transcriptRef.current;
    let element = event.target instanceof Element ? event.target : null;
    while (element && element !== transcript) {
      if (element instanceof HTMLElement) {
        const overflowY = window.getComputedStyle(element).overflowY;
        if ((overflowY === "auto" || overflowY === "scroll") &&
          nestedScrollerCanConsumeWheel(element.scrollTop, element.scrollHeight, element.clientHeight, event.deltaY)) {
          return;
        }
      }
      element = element.parentElement;
    }
    // A short transcript may have hundreds of empty pixels below the first
    // user message yet no scroll range. Wheel gestures there cannot mean
    // that the reader deliberately left the live conversation.
    if (!transcript || !chatHasScrollableContent(transcript)) return;
    clearReaderScrollLock();
    markManualScrollInput();
    if (event.deltaY < 0) disableAutoFollow(true);
  }, [clearReaderScrollLock, disableAutoFollow, markManualScrollInput]);

  const handleChatResizeWheel = useCallback((event: ReactWheelEvent<HTMLDivElement>) => {
    const transcript = transcriptRef.current;
    if (!transcript || event.deltaY === 0) return;

    // The resize affordance sits above the transcript so pointer input can drag
    // it. Forward wheel movement to the real transcript instead of creating a
    // narrow dead strip where the chat cannot scroll.
    event.preventDefault();
    if (!chatHasScrollableContent(transcript)) return;
    clearReaderScrollLock();
    markManualScrollInput();
    if (event.deltaY < 0) disableAutoFollow(true);

    const multiplier = event.deltaMode === 1
      ? 32
      : event.deltaMode === 2
        ? transcript.clientHeight
        : 1;
    transcript.scrollTop += event.deltaY * multiplier;
  }, [clearReaderScrollLock, disableAutoFollow, markManualScrollInput]);

  const handleTranscriptPointerDown = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const transcript = transcriptRef.current;
    if (!transcript) return;

    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest(READER_LAYOUT_INTERACTION_SELECTOR)) {
      // Clicking a live Thinking/tool disclosure while following the bottom
      // must not freeze the visible transcript until agent_settled.
      if (shouldKeepLiveFollowOnActivityInteraction(isStreamingRef.current, shouldAutoScroll.current)) return;
      if (!chatHasScrollableContent(transcript)) return;
      markManualScrollInput(TOUCH_SCROLL_INPUT_MS);
      disableAutoFollow(true);
      holdReaderAnchorThroughLayoutChange();
      return;
    }

    // scrollbar-gutter: stable reserves a gutter even when no scrollbar can
    // move. Clicking that empty space is not manual-reader intent.
    if (!chatHasScrollableContent(transcript)) return;
    const rect = transcript.getBoundingClientRect();
    if (pointerMarksManualScroll(
      event.pointerType,
      event.clientX,
      rect.right,
      transcript.offsetWidth,
      transcript.clientWidth,
    )) {
      clearReaderScrollLock();
      markManualScrollInput(TOUCH_SCROLL_INPUT_MS);
      disableAutoFollow(true);
    }
  }, [clearReaderScrollLock, disableAutoFollow, holdReaderAnchorThroughLayoutChange, markManualScrollInput]);

  const applyLoadedHistory = useCallback((records: unknown[]) => {
    const loaded = historyToTranscript(Array.isArray(records) ? records : []);
    const landing = historyLandingPosition(loaded.length);
    // Pi's get_state is authoritative for the session path, not the old
    // React render or the loose project-only reload match.
    const sessionPath = activeSessionPathRef.current;
    const project = lastCwd.current || cwd;
    const pending = pendingReloadViewportRef.current;
    const openingHistory = restoreOnNextHistoryRef.current || itemsRef.current.length === 0;
    restoreOnNextHistoryRef.current = false;
    const reloadMatch = !incognitoRef.current && openingHistory && reloadViewportApplies(pending, project, sessionPath) ? pending : null;
    let saved: ReloadViewport | null = null;
    if (openingHistory && !incognitoRef.current) {
      try { saved = readSessionViewport(window.sessionStorage, project, sessionPath); } catch {}
    }
    const target = openingHistory && loaded.length > 0 ? (reloadMatch ?? saved) : null;
    const restoring = Boolean(target && !target.atBottom);
    const restoreBottom = Boolean(target && target.atBottom);
    setReloadViewport(restoring ? target : null);
    frozenTranscriptItemsRef.current = null;
    setFrozenTranscriptItems(null);
    cancelAutoFollowMotion();
    clearReaderScrollLock();
    setAutoScrollMode(restoreBottom || (!restoring && landing === "bottom"));
    itemsRef.current = loaded;
    setItems(loaded);
    setShowScrollToBottomButton(false);
    setHistoryLoading(false);
    if (restoring) return;
    if (restoreBottom || landing === "bottom") {
      window.requestAnimationFrame(() => scheduleScrollToBottom(true));
      if (restoreBottom || (pending && !reloadMatch)) {
        pendingReloadViewportRef.current = null;
        setReloadViewport(null);
        try { clearReloadViewport(window.sessionStorage); } catch {}
      }
      return;
    }

    const transcript = transcriptRef.current;
    if (transcript) {
      markProgrammaticScroll();
      transcript.scrollTop = 0;
      lastTranscriptScrollTopRef.current = 0;
    }
  }, [activeSessionPath, cancelAutoFollowMotion, clearReaderScrollLock, cwd, markProgrammaticScroll, scheduleScrollToBottom, setAutoScrollMode]);

  function handleRecord(record: Json) {
    switch (record.type) {
      case "response": {
        const responseId = typeof record.id === "string" ? record.id : "";
        const pendingResponse = responseId ? pendingRpcResponses.current.get(responseId) : undefined;
        if (responseId && pendingResponse) {
          pendingRpcResponses.current.delete(responseId);
          window.clearTimeout(pendingResponse.timeoutId);
          pendingResponse.resolve(record);
        }
        const wasSilent = responseId ? silentRequestIds.current.delete(responseId) : false;

        if (!record.success) {
          if (responseId) {
            historyRequestIds.current.delete(responseId);
            pendingSessionSwitch.current.delete(responseId);
            pendingThinkingSet.current.delete(responseId);
            managedSessionMutationIds.current.delete(responseId);
            copyRequestIds.current.delete(responseId);
          }
          if (record.command === "compact" && activeCompactionId.current) {
            patchItem(activeCompactionId.current, {
              toolOutput: String(record.error ?? "Compaction failed."),
              state: "error",
            });
            activeCompactionId.current = null;
            pendingManualCompactionInstructions.current = null;
            setGenerationStatus("Synchronizing");
            void sendRecord({ type: "get_state" }, { silent: true }).catch(() => {});
          } else if (!wasSilent) {
            append({ kind: "error", text: `${record.command ?? "RPC command"} failed: ${record.error ?? pretty(record)}` });
          }
          if (!wasSilent) scheduleScrollToBottom();
          return;
        }

        if (record.command === "get_commands") {
          const discovered = (record.data?.commands ?? []).map((command: any) => ({
            name: command.name,
            description: command.description,
            source: command.source,
            sourceInfo: command.sourceInfo,
          }));
          setCommands(discovered);
          return;
        }

        if (record.command === "get_state") {
          applyPiStateSnapshot(record.data);
          if (!wasSilent) append({ kind: "system", title: "Pi state", text: `\`\`\`json\n${pretty(record.data)}\n\`\`\`` });
          void refreshSessions(lastCwd.current || cwd);
          return;
        }

        if (record.command === "get_entries") {
          if (responseId && historyRequestIds.current.delete(responseId)) {
            setBranchNavigation(sessionBranchNavigation(record.data?.entries, record.data?.leafId));
            const records = historyRecordsFromSessionEntries(
              record.data?.entries ?? [],
              record.data?.leafId ?? null,
            );
            applyLoadedHistory(records);
            return;
          }
          if (!wasSilent) append({ kind: "system", title: "Session entries", text: `\`\`\`json\n${pretty(record.data)}\n\`\`\`` });
          return;
        }

        if (record.command === "get_messages") {
          if (responseId && historyRequestIds.current.delete(responseId)) {
            setBranchNavigation(null);
            applyLoadedHistory(record.data?.messages ?? []);
            return;
          }
          if (!wasSilent) append({ kind: "system", title: "Messages", text: `\`\`\`json\n${pretty(record.data)}\n\`\`\`` });
          return;
        }

        if (record.command === "get_available_models") {
          const available = (record.data?.models ?? []) as PiModel[];
          setModels(available);
          if (!wasSilent) {
            append({
              kind: "system",
              title: "Available models",
              text: available.length
                ? available.map((model) => `- \`${model.provider}/${model.id}\`${model.name && model.name !== model.id ? ` — ${model.name}` : ""}`).join("\n")
                : "No configured models returned by Pi.",
            });
            scheduleScrollToBottom();
          }
          return;
        }

        if (record.command === "set_model") {
          const model = record.data as PiModel;
          if (model?.provider && model?.id) {
            setCurrentModel(model);
            preferredModelRef.current = { provider: model.provider, id: model.id };
            persistPreferredModel(model);
            void invoke("save_default_model", { provider: model.provider, modelId: model.id }).catch((error) => {
              console.warn("Failed to persist Pi default model", error);
            });
          }
          if (!wasSilent) {
            append({
              kind: "tool",
              title: "model",
              text: "",
              toolInput: model?.provider && model?.id ? `${model.provider}/${model.id}` : "Model change",
              toolOutput: model?.provider && model?.id ? "Switched model and saved it as the Pi default." : "Model changed.",
              toolExecutionStarted: true,
              state: "done",
            });
            scheduleScrollToBottom();
          }
          void sendRecord({ type: "get_session_stats" }, { silent: true }).catch(() => {});
          return;
        }

        if (record.command === "get_available_thinking_levels") {
          if (!wasSilent) append({ kind: "system", title: "Thinking levels", text: (record.data?.levels ?? []).map((level: string) => `\`${level}\``).join(" · ") || "`off`" });
          return;
        }

        if (record.command === "set_thinking_level") {
          const requested = responseId ? pendingThinkingSet.current.get(responseId) : undefined;
          if (responseId) pendingThinkingSet.current.delete(responseId);
          if (!wasSilent) {
            append({ kind: "system", title: "Thinking", text: requested ? `Requested \`${requested}\`.` : "Thinking level changed." });
            if (!requested) void sendRecord({ type: "get_state" }, { silent: true }).catch(() => {});
          }
          return;
        }

        if (record.command === "bash" && record.id) {
          const requestId = String(record.id);
          if (!directBashCommands.current.has(requestId)) return;
          const id = `bash-${requestId}`;
          const outputValue = record.data?.output ?? record.data?.stderr ?? record.data?.error ?? record.error ?? "";
          const output = typeof outputValue === "string" ? outputValue : extractToolResultText(outputValue);
          const command = directBashCommands.current.get(requestId) ?? "";
          directBashCommands.current.delete(requestId);
          setBashRunningState(false);
          signalBackgroundCompletion(record.success === true && record.data?.cancelled !== true);
          updateItems((current) => {
            const existing = current.find((item) => item.id === id);
            if (existing) return current.map((item) => item.id === id ? {
              ...item, text: "", toolInput: item.toolInput || command,
              toolOutput: output || item.toolOutput || item.text,
              state: record.data?.cancelled
                ? "interrupted"
                : record.data?.exitCode === 0
                  ? "done"
                  : "error",
            } : item);
            return [...current, {
              id,
              kind: "tool",
              title: "shell", runtimeRole: "user-shell", runId: null,
              text: "",
              toolInput: command,
              toolOutput: output,
              toolExecutionStarted: true,
              state: record.data?.cancelled
                ? "interrupted"
                : record.data?.exitCode === 0
                  ? "done"
                  : "error",
            }];
          });
          return;
        }

        if (record.command === "new_session") {
          const managed = responseId ? managedSessionMutationIds.current.delete(responseId) : false;
          if (record.data?.cancelled) {
            if (!wasSilent) append({ kind: "system", text: "New session was cancelled by a Pi extension." });
            return;
          }
          if (managed) return;
          void resyncActiveSession(true).catch((error) => append({ kind: "error", text: `Could not synchronize new Pi session: ${String(error)}` }));
          return;
        }

        if (record.command === "set_session_name") {
          if (!wasSilent) {
            append({ kind: "system", text: "Session name updated." });
            void sendRecord({ type: "get_state" }, { silent: true });
            void refreshSessions(lastCwd.current || cwd);
          }
          return;
        }

        if (record.command === "switch_session") {
          const requestedPath = responseId ? pendingSessionSwitch.current.get(responseId) : undefined;
          if (responseId) pendingSessionSwitch.current.delete(responseId);
          const managed = responseId ? managedSessionMutationIds.current.delete(responseId) : false;
          if (record.data?.cancelled) {
            if (!wasSilent) append({ kind: "system", text: "Session switch was cancelled by a Pi extension." });
            return;
          }
          if (requestedPath) {
            activeSessionPathRef.current = requestedPath;
            setActiveSessionPath(requestedPath);
            activeSessionIdRef.current = null;
            setActiveSessionId(null);
          }
          if (managed) return;
          void (async () => {
            try { await resyncActiveSession(true); await restorePreferredModel(); }
            catch (error) { append({ kind: "error", text: `Could not synchronize switched Pi session: ${String(error)}` }); }
          })();
          return;
        }

        if (record.command === "get_session_stats") {
          const stats = (record.data ?? {}) as SessionStats;
          const lightweightLiveRefresh = responseId ? liveStatsRequestIds.current.delete(responseId) : false;
          setSessionStats(stats);
          if (typeof stats.contextUsage?.tokens === "number" && Number.isFinite(stats.contextUsage.tokens)) {
            authoritativeContextTokensRef.current = stats.contextUsage.tokens;
            setPostCompactionContextEstimate(null);
          }

          if (!lightweightLiveRefresh) {
            const sessionFile = stats.sessionFile || activeSessionPath;
            if (sessionFile) {
              void invoke<ContextBreakdown>("analyze_session_context", { sessionPath: sessionFile })
                .then(setContextBreakdown)
                .catch(() => setContextBreakdown(null));
            } else {
              setContextBreakdown(null);
            }
          }

          if (!wasSilent) {
            append({ kind: "system", title: "Session", text: `\`\`\`json\n${pretty(record.data)}\n\`\`\`` });
            scheduleScrollToBottom();
          }
          return;
        }

        if (record.command === "compact") {
          // Normally compaction_start/end own the visual lifecycle. This is a
          // fallback for Pi builds that return a result without emitting events.
          if (activeCompactionId.current && record.data) {
            const eventBefore = typeof record.data?.tokensBefore === "number" && Number.isFinite(record.data.tokensBefore)
              ? record.data.tokensBefore
              : compactionBeforeTokensRef.current;
            const eventAfter = typeof record.data?.estimatedTokensAfter === "number" && Number.isFinite(record.data.estimatedTokensAfter)
              ? record.data.estimatedTokensAfter
              : undefined;
            const estimate = contextEstimateAfterCompaction(record.data);
            if (estimate !== null) setPostCompactionContextEstimate(estimate);
            patchItem(activeCompactionId.current, {
              toolOutput: compactionResultSummary(eventBefore, eventAfter),
              compactionSummary: compactionSummaryText(record.data?.summary),
              state: "done",
            });
          }
          return;
        }

        if (record.command === "fork" || record.command === "clone") {
          const managed = responseId ? managedSessionMutationIds.current.delete(responseId) : false;
          if (record.data?.cancelled || managed) return;
          if (record.command === "fork" && typeof record.data?.text === "string") {
            composerDraftSetterRef.current((current) => mergeRecoveredPrompt(current, record.data.text));
          }
          void resyncActiveSession(true).catch((error) => append({ kind: "error", text: `Could not synchronize ${record.command} session: ${String(error)}` }));
          return;
        }

        if (["get_tree", "get_fork_messages", "export_html"].includes(record.command)) {
          if (!wasSilent) {
            append({ kind: "system", title: record.command, text: rpcResponseText(record.data) });
            scheduleScrollToBottom();
          }
          return;
        }

        if (record.command === "get_last_assistant_text" && record.id && copyRequestIds.current.has(record.id)) {
          copyRequestIds.current.delete(record.id);
          const text = record.data?.text;
          if (typeof text === "string" && text) {
            navigator.clipboard.writeText(text)
              .then(() => append({ kind: "system", text: "Copied the last assistant message." }))
              .catch((error) => append({ kind: "error", text: `Clipboard failed: ${String(error)}` }));
          } else {
            append({ kind: "system", text: "There is no assistant text to copy yet." });
          }
          return;
        }

        // Keep the wrapper future-proof: any successful RPC command that is not
        // handled above still gets a visible result instead of disappearing.
        // Prompt/extension-ui acknowledgements are intentionally silent because
        // their meaningful output arrives through streamed events.
        if (!wasSilent && !["prompt", "extension_ui_response"].includes(record.command)) {
          append({
            kind: "system",
            title: record.command ? `/${record.command}` : "Pi RPC",
            text: rpcResponseText(record.data),
          });
          scheduleScrollToBottom();
        }
        return;
      }

      case "compaction_start": {
        cancelScheduledLiveContextRefresh();
        compactionBeforeTokensRef.current = typeof record.tokensBefore === "number" && Number.isFinite(record.tokensBefore)
          ? record.tokensBefore
          : authoritativeContextTokensRef.current;
        if (interruptInFlightRef.current) interruptCompactionAbortReassertedRef.current = false;
        const reason = String(record.reason ?? "manual") as "manual" | "threshold" | "overflow";
        const instructions = pendingManualCompactionInstructions.current;
        const toolInput = reason === "manual"
          ? instructions
            ? `Manual context compaction\nInstructions: ${instructions}`
            : "Manual context compaction"
          : reason === "overflow"
            ? "Automatic context compaction · overflow recovery"
            : "Automatic context compaction · context threshold reached";

        setStreamingState(true);
        setGenerationStatus(interruptInFlightRef.current ? "Stopping compaction…" : reason === "manual" ? "Compacting context" : "Auto-compacting context");
        if (activeCompactionId.current) {
          patchItem(activeCompactionId.current, {
            title: "compact",
            text: "",
            runtimeRole: "session-maintenance",
            toolInput,
            toolOutput: "Generating conversation summary…",
            state: "running",
          });
        } else {
          activeCompactionId.current = append({
            kind: "tool",
            title: "compact",
            text: "",
            runtimeRole: "session-maintenance",
            toolInput,
            toolOutput: "Generating conversation summary…",
            state: "running",
          });
        }
        scheduleScrollToBottom();
        return;
      }

      case "compaction_end": {
        const result = record.result ?? null;
        const aborted = Boolean(record.aborted);
        const failed = !aborted && !result;
        const id = activeCompactionId.current;
        const eventBefore = typeof result?.tokensBefore === "number" && Number.isFinite(result.tokensBefore)
          ? result.tokensBefore
          : compactionBeforeTokensRef.current;
        const eventAfter = typeof result?.estimatedTokensAfter === "number" && Number.isFinite(result.estimatedTokensAfter)
          ? result.estimatedTokensAfter
          : undefined;
        const estimate = contextEstimateAfterCompaction(result);
        if (!aborted && !failed && estimate !== null) setPostCompactionContextEstimate(estimate);
        const detail = aborted
          ? "Compaction was aborted."
          : failed
            ? String(record.errorMessage ?? "Compaction failed.")
            : compactionResultSummary(eventBefore, eventAfter);

        if (id) {
          patchItem(id, {
            title: "compact",
            runtimeRole: "session-maintenance",
            toolOutput: detail,
            compactionSummary: !aborted && !failed ? compactionSummaryText(result.summary) : undefined,
            state: aborted ? "interrupted" : failed ? "error" : "done",
          });
        } else {
          append({
            kind: "tool",
            title: "compact",
            text: "",
            runtimeRole: "session-maintenance",
            toolInput: record.reason === "manual"
              ? "Manual context compaction"
              : record.reason === "overflow"
                ? "Automatic context compaction · overflow recovery"
                : "Automatic context compaction · context threshold reached",
            toolOutput: detail,
            compactionSummary: !aborted && !failed ? compactionSummaryText(result.summary) : undefined,
            state: aborted ? "interrupted" : failed ? "error" : "done",
          });
        }
        activeCompactionId.current = null;
        pendingManualCompactionInstructions.current = null;
        compactionBeforeTokensRef.current = null;
        if (interruptInFlightRef.current && !interruptCompactionAbortReassertedRef.current) {
          interruptCompactionAbortReassertedRef.current = true;
          setGenerationStatus("Stopping");
          void sendRecordAndWait({ type: "abort" }, { silent: true }, INTERRUPT_ABORT_TIMEOUT_MS)
            .catch((error) => console.warn("Could not reassert Stop after compaction ended", error));
        } else if (record.willRetry) {
          setGenerationStatus("Retrying after compaction");
        }
        // compaction_end is not a universal idle barrier. A threshold/overflow
        // compaction can belong to a larger agent run; get_state/agent_settled
        // decide whether the wrapper is actually idle.
        void sendRecord({ type: "get_state" }, { silent: true }).catch(() => {});
        void sendRecord({ type: "get_session_stats" }, { silent: true }).catch(() => {});
        scheduleScrollToBottom();
        return;
      }

      // Compatibility with older Pi builds that used auto_compaction_* names.
      case "auto_compaction_start": {
        cancelScheduledLiveContextRefresh();
        compactionBeforeTokensRef.current = typeof record.tokensBefore === "number" && Number.isFinite(record.tokensBefore)
          ? record.tokensBefore
          : authoritativeContextTokensRef.current;
        if (interruptInFlightRef.current) interruptCompactionAbortReassertedRef.current = false;
        setStreamingState(true);
        setGenerationStatus(interruptInFlightRef.current ? "Stopping compaction…" : "Auto-compacting context");
        if (!activeCompactionId.current) {
          activeCompactionId.current = append({
            kind: "tool",
            title: "compact",
            text: "",
            runtimeRole: "session-maintenance",
            toolInput: "Automatic context compaction",
            toolOutput: "Generating conversation summary…",
            state: "running",
          });
        }
        scheduleScrollToBottom();
        return;
      }

      case "auto_compaction_end": {
        const id = activeCompactionId.current;
        if (id) patchItem(id, {
          title: "compact",
          runtimeRole: "session-maintenance",
          toolOutput: compactionResultSummary(compactionBeforeTokensRef.current, undefined),
          compactionSummary: compactionSummaryText(record.result?.summary ?? record.summary),
          state: "done",
        });
        activeCompactionId.current = null;
        pendingManualCompactionInstructions.current = null;
        compactionBeforeTokensRef.current = null;
        if (interruptInFlightRef.current && !interruptCompactionAbortReassertedRef.current) {
          interruptCompactionAbortReassertedRef.current = true;
          setGenerationStatus("Stopping");
          void sendRecordAndWait({ type: "abort" }, { silent: true }, INTERRUPT_ABORT_TIMEOUT_MS)
            .catch((error) => console.warn("Could not reassert Stop after legacy compaction ended", error));
        }
        void sendRecord({ type: "get_state" }, { silent: true }).catch(() => {});
        void sendRecord({ type: "get_session_stats" }, { silent: true }).catch(() => {});
        scheduleScrollToBottom();
        return;
      }

      case "turn_end":
        // One Pi turn is an assistant response plus all tool results it requested.
        // Refresh here so the context meter advances between autonomous tool turns
        // without polling on every streaming token delta.
        scheduleLiveContextRefresh();
        return;

      case "agent_start":
        finalSpeechRef.current = null;
        if (activeRunIdRef.current === null) {
          activeRunIdRef.current = uid("agent-run");
          setActiveRunId(activeRunIdRef.current);
        }
        setActiveRunFirstUserId((current) => current ?? [...itemsRef.current].reverse().find((item) => item.kind === "user")?.id ?? null);
        agentRunStartedAtRef.current = preserveAgentRunStart(agentRunStartedAtRef.current, performance.now());
        backgroundRunStartedRef.current = true;
        setStreamingState(true);
        scheduleLiveContextRefresh(true);
        setGenerationStatus("Composing");
        scheduleScrollToBottom();
        return;

      case "agent_end": {
        const willRetry = Boolean(record.willRetry);
        if (willRetry) {
          retryRunPendingRef.current = true;
          // message_end arrives before Pi decides whether this failed provider
          // attempt will enter the ordinary auto-retry path. Once agent_end says
          // yes, the Retry block owns presentation of that attempt.
          pendingAssistantErrorRef.current = null;
          providerAbortPendingRef.current = false;
          setStreamingState(true);
          setGenerationStatus("Retrying");
        }
        // willRetry=false is still not a universal terminal boundary: Pi may
        // recover a context overflow through compaction or continue from a
        // before-settle extension boundary. Keep the error buffered until
        // agent_settled unless a later successful assistant message replaces it.
        return;
      }

      case "auto_retry_start": {
        // The preceding assistant error was a retry attempt, not the terminal
        // result of the user's turn. Keep it represented by the retry block.
        pendingAssistantErrorRef.current = null;
        const attempt = Number(record.attempt ?? 1);
        const maxAttempts = Number(record.maxAttempts ?? attempt);
        const delayMs = Number(record.delayMs ?? 0);
        const deadlineMs = retryDeadlineMs(delayMs, Date.now());
        const errorMessage = String(record.errorMessage ?? "Transient provider error.");
        retryRunPendingRef.current = true;
        setStreamingState(true);
        setGenerationStatus({ label: `Retrying ${attempt}/${maxAttempts}`, deadlineMs, separator: " in " });

        if (activeRetryId.current) {
          patchItem(activeRetryId.current, {
            title: `Retry ${attempt}/${maxAttempts}`,
            retryDeadlineMs: deadlineMs,
            text: errorMessage,
            state: "running",
          });
        } else {
          activeRetryId.current = append({
            kind: "retry",
            title: `Retry ${attempt}/${maxAttempts}`,
            retryDeadlineMs: deadlineMs,
            text: errorMessage,
            state: "running",
          });
          retryNoticeIdsRef.current.add(activeRetryId.current);
        }
        scheduleScrollToBottom();
        return;
      }

      case "auto_retry_end": {
        const attempt = Number(record.attempt ?? 0);
        const success = Boolean(record.success);
        const id = activeRetryId.current;

        if (success) {
          // Retry notices describe a transient connectivity problem. Once Pi
          // recovers, remove the notice rather than retaining a "recovered"
          // event in the conversation (also handles stale async retry ends).
          dismissRetryNotices();
        } else if (id) {
          patchItem(id, (item) => ({
            title: `Retry failed${attempt ? ` after ${attempt} attempt${attempt === 1 ? "" : "s"}` : ""}`,
            text: String(record.finalError ?? item.text ?? "Retry failed."),
            state: "error",
          }));
        } else {
          const failedId = append({
            kind: "retry", title: "Retry failed",
            text: String(record.finalError ?? "Retry failed."), state: "error",
          });
          retryNoticeIdsRef.current.add(failedId);
        }

        activeRetryId.current = null;
        pendingAssistantErrorRef.current = null;
        // A delayed successful retry-end can follow resumed tool/assistant
        // events. Do not overwrite their newer live status.
        if (!success || id) setGenerationStatus(success ? "Composing" : "Retry failed");
        scheduleScrollToBottom();
        return;
      }

      case "summarization_retry_scheduled": {
        const attempt = Number(record.attempt ?? 1);
        const maxAttempts = Number(record.maxAttempts ?? attempt);
        const delayMs = Number(record.delayMs ?? 0);
        const deadlineMs = retryDeadlineMs(delayMs, Date.now());
        const id = append({
          kind: "retry",
          title: `Summary retry ${attempt}/${maxAttempts}`,
          retryDeadlineMs: deadlineMs,
          text: String(record.errorMessage ?? "Summarization request failed temporarily."),
          state: "running",
        });
        activeSummarizationRetryId.current = id;
        retryNoticeIdsRef.current.add(id);
        setStreamingState(true);
        setGenerationStatus({ label: `Retrying summary ${attempt}/${maxAttempts}`, deadlineMs, separator: " in " });
        scheduleScrollToBottom();
        return;
      }

      case "summarization_retry_attempt_start":
        if (activeSummarizationRetryId.current) patchItem(activeSummarizationRetryId.current, { retryDeadlineMs: undefined });
        setStreamingState(true);
        setGenerationStatus(record.source === "branchSummary" ? "Retrying branch summary" : "Retrying compaction summary");
        return;

      case "summarization_retry_finished":
        if (activeSummarizationRetryId.current) {
          const finishedRetryId = activeSummarizationRetryId.current;
          if (record.success === false) {
            patchItem(finishedRetryId, { title: "Summary retry failed", text: String(record.errorMessage ?? "Summary retry failed."), state: "error" });
          } else {
            updateItems((current) => current.filter((item) => item.id !== finishedRetryId));
            retryNoticeIdsRef.current.delete(finishedRetryId);
          }
          activeSummarizationRetryId.current = null;
        }
        setGenerationStatus("Composing");
        return;

      case "agent_settled": {
        extensionPrompts.current.clear();
        setExtensionDialog(null);
        retryRunPendingRef.current = false;
        cancelScheduledLiveContextRefresh();
        const providerAbortNeedsReconcile = providerAbortPendingRef.current;
        const startedAt = agentRunStartedAtRef.current;
        agentRunStartedAtRef.current = null;
        if (startedAt !== null && !providerAbortNeedsReconcile) {
          // Timing is per complete Pi run, including tools and retries, not
          // per intermediate assistant message. Keep it on the final reply.
          const durationMs = Math.max(0, performance.now() - startedAt);
          const runId = activeRunIdRef.current;
          updateItems((current) => runId === null ? withFinalAssistantDuration(current, durationMs) : withAgentRunDuration(current, runId, durationMs));
        }

        if (providerAbortNeedsReconcile) {
          markRunningRuntimeInterrupted();
          setGenerationStatus("Synchronizing interrupted turn");
        } else {
          setGenerationStatus(null);
          if (thinkingId.current) patchItem(thinkingId.current, { state: "done" });
        }

        // Compatibility fallback: modern Pi emits auto_retry_end for exhausted
        // retries. If an older/runtime edge case settles with the retry block
        // still active, finalize that block instead of dropping the provider
        // error. Otherwise surface a pending non-retryable terminal error now.
        if (pendingAssistantErrorRef.current && activeRetryId.current) {
          patchItem(activeRetryId.current, {
            title: "Retry failed",
            text: pendingAssistantErrorRef.current,
            state: "error",
          });
          pendingAssistantErrorRef.current = null;
          activeRetryId.current = null;
        } else {
          surfacePendingAssistantError({
            retryActivityActive: false,
            interruptInFlight: Boolean(interruptInFlightRef.current),
          });
        }
        // On settlement, do not leave an in-progress retry spinner behind.
        // Terminal failures remain visible; successful recoveries have already
        // dismissed their tracked notice IDs on message_start/auto_retry_end.
        if (activeRetryId.current) {
          const staleRetryId = activeRetryId.current;
          updateItems((current) => current.filter((item) => item.id !== staleRetryId || item.state === "error"));
          retryNoticeIdsRef.current.delete(staleRetryId);
          activeRetryId.current = null;
        }
        retryNoticeIdsRef.current.clear();
        activeRunIdRef.current = null;
        setActiveRunId(null);
        const followWasActive = shouldAutoScroll.current;
        flushFrozenTranscriptAtSettle();
        // queue_update owns the queue across turn settlement (follow-ups can remain pending).

        if (providerAbortNeedsReconcile) {
          finalSpeechRef.current = null;
          speechPlayer.stopAutomatic();
          backgroundRunStartedRef.current = false;
          // Keep the run/input blocked until Pi state, full display history and
          // model-visible history have all been reconciled. A provider abort is
          // terminal for the current turn even if normal tool/thinking end events
          // never arrived.
          void reconcileProviderAbortAfterSettlement().finally(() => {
            if (followWasActive) {
              window.requestAnimationFrame(() => scheduleScrollToBottom(false));
            }
          });
          return;
        }

        const hadActiveResponse = backgroundRunStartedRef.current;
        const spokenFinal = finalSpeechRef.current;
        finalSpeechRef.current = null;
        if (spokenFinal && hadActiveResponse && !interruptInFlightRef.current && !browsedConversationRef.current && !settingsOpen && !incognitoRef.current && !document.hidden && document.hasFocus()) {
          speechModule.autoPlay(spokenFinal, activeSessionIdRef.current ?? activeSessionPathRef.current);
        }
        backgroundRunStartedRef.current = false;
        // Sound is enabled by default, independently from optional OS toasts.
        // Pi's agent_settled (not an intermediate turn_end/agent_end) is the
        // one completion boundary. Never signal for Stop or provider aborts.
        if ((soundWhenBackground || notifyWhenBackground) && hadActiveResponse && !interruptInFlightRef.current) {
          const interrupted = Boolean(interruptInFlightRef.current);
          const readForeground = () => isCompletionForeground(
            () => getCurrentWindow().isFocused(),
            () => !document.hidden && document.hasFocus(),
          );
          void (async () => {
            try {
              const focused = await readForeground();
              const completion = {
                started: hadActiveResponse,
                interrupted,
                providerAborted: providerAbortNeedsReconcile,
                focused,
              };
              if (shouldPlayCompletionSound({ ...completion, enabled: soundWhenBackground })) {
                // Don't wait for sound playback before finishing Pi settlement,
                // or before dispatching an independently enabled system toast.
                void playCompletionSound(
                  () => invoke<boolean>("play_completion_sound"),
                  playBrowserCompletionSound,
                ).catch((error) => console.warn("Completion sound unavailable", error));
              }
              if (shouldNotifyForSettledRun({ ...completion, enabled: notifyWhenBackground })
                  && await isPermissionGranted()
                  && !await readForeground()) {
                // The dedicated sound preference controls audio, so disable
                // the toast's own chime to avoid double notifications.
                sendNotification({ title: "Molten Forge", body: "Pi has finished responding.", silent: true });
              }
            } catch (error) { console.warn("Completion notification unavailable", error); }
          })();
        }

        // agent_settled is Pi's real end-of-task boundary. Keep streaming true
        // until all final authoritative item patches above have landed, then
        // let the old Molten Forge lerp settle once more if follow stayed active.
        setStreamingState(false);
        signalBackgroundCompletion(hadActiveResponse && !interruptInFlightRef.current && !providerAbortNeedsReconcile);
        if (followWasActive) {
          window.requestAnimationFrame(() => scheduleScrollToBottom(false));
        }
        resetTransientRuntime();
        void refreshSessions(lastCwd.current || cwd);
        if (branchRefreshNeededRef.current || branchNavigation) {
          const settledPath = activeSessionPathRef.current;
          branchRefreshNeededRef.current = false;
          void sendRecordAndWait({ type: "get_entries" }, { silent: true }, HISTORY_SYNC_TIMEOUT_MS).then(response => {
            if (response.success && activeSessionPathRef.current === settledPath && !isStreamingRef.current) {
              setBranchNavigation(sessionBranchNavigation(response.data?.entries, response.data?.leafId));
            }
          }).catch(error => console.warn("Could not refresh Pi branch navigation", error));
        }
        void sendRecord({ type: "get_state" }, { silent: true }).catch(() => {});
        void sendRecord({ type: "get_session_stats" }, { silent: true }).catch(() => {});
        return;
      }

      case "message_start": {
        if (record.message?.role === "user") {
          // Pi emits this for both the initial prompt and messages delivered
          // from its steer/follow-up queues. The initial prompt was already
          // rendered optimistically; queued prompts were not. The event is
          // authoritative for when a queued message becomes a chat turn.
          const identity = piUserForkIdentity(record.message);
          const optimisticId = optimisticUserIdRef.current;
          optimisticUserIdRef.current = null;
          if (userMessageDeliveryRef.current.shouldAppendDeliveredMessage()) {
            const visible = extractVisibleContent(record.message.content);
            const delivered = parseAttachmentPrompt(visible);
            if (delivered.text || delivered.attachments.length) {
              append({ kind: "user", ...delivered, piUserForkIdentity: identity });
              // A stale frozen snapshot must not hide a delivered steer in a
              // short chat. Preserve intentional reader ownership in long chats.
              const transcript = transcriptRef.current;
              if (transcript && !chatHasScrollableContent(transcript) &&
                  (!shouldAutoScroll.current || frozenTranscriptItemsRef.current)) {
                resumeAutoFollow();
              } else {
                scheduleScrollToBottom();
              }
            }
          } else if (optimisticId && identity) {
            patchItem(optimisticId, { piUserForkIdentity: identity });
          }
          return;
        }
        if (record.message?.role === "assistant") {
          optimisticUserIdRef.current = null;
          // Once Pi starts responding, an initial user echo that never arrived
          // must not consume the next delivered steer/follow-up message.
          userMessageDeliveryRef.current.noteAssistantStarted();
          // A successful reconnect can produce a fresh assistant message before
          // older Pi builds send auto_retry_end. Remove that transient notice;
          // a subsequent failed attempt will create another notice if needed.
          dismissRetryNotices();
          // A later assistant message means Pi recovered/continued the same run
          // after an earlier provider abort (for example through compaction or
          // retry). Do not treat that earlier attempt as the final settlement.
          providerAbortPendingRef.current = false;
          finalSpeechRef.current = null;
          assistantId.current = null;
          thinkingId.current = null;
          toolCallByContentIndex.current.clear();
          activeToolBatchId.current = uid("tool-batch");
          setGenerationStatus("Composing");
        }
        return;
      }

      case "message_update": {
        const update = record.assistantMessageEvent;
        if (update?.type === "text_start") {
          if (thinkingId.current && shouldFinalizeThinkingForAssistantEvent(update.type)) {
            patchItem(thinkingId.current, { state: "done" });
          }
          setGenerationStatus("Writing");
        } else if (update?.type === "text_delta" && typeof update.delta === "string") {
          if (thinkingId.current && shouldFinalizeThinkingForAssistantEvent(update.type)) {
            patchItem(thinkingId.current, { state: "done" });
          }
          setGenerationStatus("Writing");
          if (!assistantId.current) assistantId.current = append({ kind: "assistant", text: "" });
          patchItem(assistantId.current, (item) => ({ text: item.text + update.delta }));
        } else if (update?.type === "text_end") {
          if (thinkingId.current && shouldFinalizeThinkingForAssistantEvent(update.type)) {
            patchItem(thinkingId.current, { state: "done" });
          }
          if (typeof update.content === "string") {
            if (assistantId.current) patchItem(assistantId.current, { text: update.content });
            else if (update.content) assistantId.current = append({ kind: "assistant", text: update.content });
          }
        } else if (update?.type === "thinking_delta" && typeof update.delta === "string") {
          setGenerationStatus("Thinking");
          if (!thinkingId.current) thinkingId.current = append({ kind: "thinking", title: "Thinking", text: "", state: "running" });
          patchItem(thinkingId.current, (item) => ({ text: item.text + update.delta, state: "running" }));
        } else if (update?.type === "thinking_end" && thinkingId.current) {
          setGenerationStatus("Composing");
          patchItem(thinkingId.current, {
            text: typeof update.content === "string" ? update.content : undefined,
            state: "done",
          });
        } else if (update?.type === "toolcall_start" || update?.type === "toolcall_delta") {
          // A resumed tool call proves the provider is no longer waiting to retry.
          if (activeRetryId.current) dismissRetryNotices();
          if (thinkingId.current && shouldFinalizeThinkingForAssistantEvent(update.type)) patchItem(thinkingId.current, { state: "done" });
          setGenerationStatus("Preparing tool");
          const contentIndex = Number(update.contentIndex);
          const previousToolCallId = toolCallByContentIndex.current.get(contentIndex);
          const identity = streamingToolIdentity(record);
          const batchId = activeToolBatchId.current ?? undefined;
          const toolCallId = identity.provisional
            ? previousToolCallId ?? `${identity.id}-${batchId ?? "pending"}` : identity.id;
          toolCallByContentIndex.current.set(contentIndex, toolCallId);
          updateItems((current) => upsertStreamingToolInput(current, record, previousToolCallId, toolCallId, batchId));
        } else if (update?.type === "toolcall_end") {
          // A resumed tool call proves the provider is no longer waiting to retry.
          if (activeRetryId.current) dismissRetryNotices();
          if (thinkingId.current && shouldFinalizeThinkingForAssistantEvent(update.type)) patchItem(thinkingId.current, { state: "done" });
          setGenerationStatus("Preparing tool");
          const toolCall = update.toolCall ?? {};
          const previousToolCallId = toolCallByContentIndex.current.get(Number(update.contentIndex));
          const toolCallId = String(toolCall.id ?? previousToolCallId ?? `stream-${update.contentIndex}`);
          const toolName = String(toolCall.name ?? "tool");
          const args = toolCall.arguments ?? {};
          toolCallByContentIndex.current.set(Number(update.contentIndex), toolCallId);
          toolArgsById.current.set(toolCallId, { toolName, args });
          const id = `tool-${toolCallId}`;
          updateItems((current) => {
            current = reconcileStreamingToolId(current, previousToolCallId, toolCallId);
            const toolInput = formatToolArgs(toolName, args);
            const existing = current.find((item) => item.id === id);
            const toolDiff = /^edit$/i.test(toolName) ? previewEditDiff(args) : undefined;
            if (existing) return current.map((item) => item.id === id ? { ...item, title: toolName, text: "", toolInput, toolArgs: args, toolDescriptionPreview: undefined, toolDiff: toolDiff ?? item.toolDiff, toolCallId, toolBatchId: item.toolBatchId ?? activeToolBatchId.current ?? undefined, toolExecutionStarted: item.toolExecutionStarted ?? false, state: "running" } : item);
            return [...current, { id, kind: "tool", title: toolName, text: "", toolInput, toolOutput: "", toolArgs: args, toolDiff, toolCallId, toolBatchId: activeToolBatchId.current ?? undefined, toolExecutionStarted: false, state: "running" }];
          });
        }
        return;
      }

      case "message_end": {
        // Custom messages also emit message_start. Append only at the finalized
        // boundary, using exactly the same visibility rule as saved history.
        if (record.message?.role === "custom") {
          const customMessage = visibleExtensionMessage(record.message);
          if (customMessage) {
            append(customMessage);
            scheduleScrollToBottom();
          }
          return;
        }
        // Pi may defer creating the JSONL file until the first assistant
        // message. Refresh at message boundaries while it is absent, not
        // on token deltas and not only at final agent settlement.
        if (!incognitoRef.current && (record.message?.role === "user" || record.message?.role === "assistant")
            && !sessions.some(session => isRuntimeSession({ path: activeSessionPathRef.current, id: activeSessionIdRef.current }, session))) {
          void refreshSessions(lastCwd.current || cwd);
        }
        if (record.message?.role === "assistant") {
          const providerAbort = isProviderAbortMessage(record.message);
          const abortTerminal = isAssistantAbortTerminal(record.message);
          setGenerationStatus(abortTerminal ? "Interrupted" : "Composing");
          const text = extractText(record.message);
          const assistantMeta = {
            modelRequestId: activeToolBatchId.current ?? uid("model-request"),
            modelOutputTokens: record.message?.usage?.output,
            modelStopReason: record.message?.stopReason,
            timestamp: record.message?.timestamp,
            state: abortTerminal ? "interrupted" as const : undefined,
            modelDurationMs: validPiModelDurationMs(record.message?.durationMs),
            model: typeof record.message?.model === "string" ? record.message.model : undefined,
            provider: typeof record.message?.provider === "string" ? record.message.provider : undefined,
          };
          if (assistantId.current) patchItem(assistantId.current, { ...(text ? { text } : {}), ...assistantMeta });
          else if (text || abortTerminal) assistantId.current = append({ kind: "assistant", text, ...assistantMeta });
          else {
            // A tool-only request still has native model metadata. Retain it
            // on its existing runtime rows, without introducing fake prose.
            const { state: _state, ...metadata } = assistantMeta;
            const thought = thinkingId.current;
            const batch = activeToolBatchId.current;
            updateItems((current) => current.map((item) =>
              item.id === thought || (batch && item.kind === "tool" && item.toolBatchId === batch)
                ? { ...item, ...metadata } : item));
          }

          if (abortTerminal) {
            // A provider-side abort can terminate the assistant message without
            // emitting thinking_end/tool_execution_end. Stop all live chrome now
            // while preserving whatever partial input/output has already arrived.
            markRunningRuntimeInterrupted();
            providerAbortPendingRef.current = providerAbort;
          } else if (thinkingId.current) {
            patchItem(thinkingId.current, { state: "done" });
          }

          // Pi's prompt RPC acknowledgement only means the prompt was accepted.
          // Provider failures arrive later as finalized assistant messages. Hold
          // the error until agent_end tells us whether Pi will retry it.
          pendingAssistantErrorRef.current = assistantErrorMessage(record.message);
          finalSpeechRef.current = finalSpeechCandidate(record.message, assistantId.current);
          const spokenIntermediate = intermediateSpeechCandidate(record.message, assistantId.current);
          if (spokenIntermediate && !interruptInFlightRef.current && !browsedConversationRef.current && !settingsOpen && !incognitoRef.current && !document.hidden && document.hasFocus()) {
            speechModule.autoPlay(spokenIntermediate, activeSessionIdRef.current ?? activeSessionPathRef.current, true);
          }
        }
        return;
      }

      case "tool_execution_start": {
        // A resumed tool call proves the provider is no longer waiting to retry.
        if (activeRetryId.current) dismissRetryNotices();
        if (thinkingId.current) patchItem(thinkingId.current, { state: "done" });
        setGenerationStatus("Waiting for tool");
        const toolCallId = String(record.toolCallId);
        const toolName = String(record.toolName ?? "tool");
        const args = preserveToolDescriptionArgs(record.args, toolArgsById.current.get(toolCallId)?.args);
        const id = `tool-${toolCallId}`;
        toolArgsById.current.set(toolCallId, { toolName, args });
        updateItems((current) => {
          const toolInput = formatToolArgs(toolName, args);
          const existing = current.find((item) => item.id === id);
          const toolDiff = /^edit$/i.test(toolName) ? previewEditDiff(args) : undefined;
          if (existing) return current.map((item) => item.id === id ? { ...item, title: toolName, text: "", toolInput, toolArgs: args, toolDescriptionPreview: undefined, toolDiff: toolDiff ?? item.toolDiff, toolCallId, toolBatchId: item.toolBatchId ?? activeToolBatchId.current ?? undefined, toolExecutionStarted: true, state: "running" } : item);
          return [...current, { id, kind: "tool", title: toolName, text: "", toolInput, toolOutput: "", toolArgs: args, toolDiff, toolCallId, toolBatchId: activeToolBatchId.current ?? undefined, toolExecutionStarted: true, state: "running" }];
        });
        return;
      }

      case "tool_execution_update": {
        const toolCallId = String(record.toolCallId);
        const id = `tool-${toolCallId}`;
        const meta = toolArgsById.current.get(toolCallId);
        const toolName = String(record.toolName ?? meta?.toolName ?? "tool");
        const args = preserveToolDescriptionArgs(record.args, meta?.args);
        toolArgsById.current.set(toolCallId, { toolName, args });
        const output = extractToolResultText(record.partialResult);
        patchItem(id, (item) => ({
          text: "",
          toolInput: formatToolArgs(toolName, args),
          toolArgs: args,
          toolDiff: (/^edit$/i.test(toolName) ? previewEditDiff(args) : undefined) ?? item.toolDiff,
          toolOutput: mergeStreamingToolOutput(item.toolOutput ?? "", output),
          toolResultDetails: record.partialResult?.details ?? item.toolResultDetails,
          toolExecutionStarted: true,
          state: "running",
        }));
        return;
      }

      case "tool_execution_end": {
        const toolCallId = String(record.toolCallId);
        const id = `tool-${toolCallId}`;
        const meta = toolArgsById.current.get(toolCallId);
        const toolName = String(record.toolName ?? meta?.toolName ?? "tool");
        const args = meta?.args ?? {};
        const output = extractToolResultText(record.result);
        const resultDiff = toolDiffFromResult(toolName, args, record.result?.details, Boolean(record.isError));
        patchItem(id, (item) => ({
          title: toolName,
          text: "",
          toolInput: formatToolArgs(toolName, args),
          toolArgs: args,
          toolDiff: record.isError ? resultDiff : (resultDiff ?? item.toolDiff),
          toolOutput: output || item.toolOutput || "",
          toolResultDetails: record.result?.details ?? item.toolResultDetails,
          toolExecutionStarted: true,
          state: item.state === "interrupted"
            ? "interrupted"
            : record.isError
              ? "error"
              : "done",
        }));
        setGenerationStatus("Composing");
        return;
      }

      case "bash_execution_update": {
        const requestId = directShellRequestId(record.id, directBashCommands.current);
        if (!requestId) return;
        const id = `bash-${requestId}`;
        const command = directBashCommands.current.get(requestId) ?? "";
        updateItems((current) => {
          const existing = current.find((item) => item.id === id);
          if (existing) return current.map((item) => item.id === id ? { ...item, text: "", toolInput: item.toolInput || command, toolOutput: (item.toolOutput ?? item.text) + (record.delta ?? ""), toolExecutionStarted: true } : item);
          return [...current, { id, kind: "tool", title: "shell", runtimeRole: "user-shell", runId: null, text: "", toolInput: command, toolOutput: record.delta ?? "", toolExecutionStarted: true, state: "running" }];
        });
        return;
      }

      case "queue_update":
        setPiQueue(normalizePiQueue(record));
        return;

      case "entry_appended": {
        if (record.entry?.type === "custom" && record.entry?.customType === "molten-forge.agent-run.v1") return;
        // Custom/session metadata changed outside the normal assistant stream.
        // Keep the sidebar current without replacing a transcript the user may be reading.
        void refreshSessions(lastCwd.current || cwd);
        return;
      }

      case "session_info_changed":
        setActiveSessionName(typeof record.name === "string" ? record.name : null);
        void refreshSessions(lastCwd.current || cwd);
        return;

      case "thinking_level_changed":
        if (typeof record.level === "string") setCurrentThinking(record.level);
        return;

      case "ui_prompt_start":
        if (!interruptInFlightRef.current) setGenerationStatus("Waiting for input");
        return;

      case "ui_prompt_end":
        extensionPrompts.current.end(record);
        syncExtensionPrompt();
        return;

      case "extension_ui_request":
        handleExtensionUi(record);
        return;

      case "extension_error":
        append({ kind: "error", title: "Extension error", text: record.error ?? pretty(record) });
        return;

      default:
        console.debug("[Pi RPC] Unhandled record", record);
        return;
    }
  }

  function handleExtensionUi(record: Json) {
    if (systemPromptRequests.current.capture(record)) return;
    if (record.method === "setStatus" && record.statusKey === PI_RELEASE_STATUS_KEY) {
      setPiRelease(parsePiReleaseStatus(record.statusText));
      return;
    }
    const prompt = parseExtensionPrompt(record);
    if (prompt) {
      if (extensionPrompts.current.add(prompt)) {
        syncExtensionPrompt();
        if (interruptInFlightRef.current) void replyToExtensionPrompt(prompt.id, { cancelled: true });
      }
      return;
    }

    if (record.method === "notify") {
      const message = typeof record.message === "string" ? extensionUiPlainText(record.message) : "";
      const kind = record.notifyType === "error" || record.notifyType === "warning" ? record.notifyType : "info";
      if (message) setExtensionNotice({ id: String(record.id ?? crypto.randomUUID()), message, kind });
    } else if (record.method === "setStatus") {
      setStatus((current) => applyExtensionStatus(current, record));
    } else if (record.method === "setTitle" && record.title) {
      document.title = record.title;
    } else if (record.method === "set_editor_text") {
      composerDraftSetterRef.current(record.text ?? "");
    } else if (record.method === "setWidget") {
      const update = normalizeExtensionWidget(record);
      if (!update) return;
      setExtensionWidgets((current) => applyExtensionWidget(current, update));
    }
  }

  function isEarlyPiProcessExit(error: unknown): boolean {
    const message = String(error);
    return (
      message.includes("Pi process exited")
      || message.includes("Pi process stopped")
      || message.includes("Pi is not running")
      || message.includes("Pi readiness handshake failed")
    );
  }

  async function startPiAndSync(workingDirectory: string, useDiffExtension: boolean, privateMode = false, toolDescriptions = preferToolDescriptions): Promise<void> {
    const startResult = await invoke<Json>("start_pi", {
      cwd: workingDirectory,
      approve_project: true,
      use_diff_extension: useDiffExtension,
      use_tool_descriptions: useDiffExtension && toolDescriptions,
      incognito: privateMode,
    });
    if (typeof startResult?.pid === "number") activePiPidRef.current = startResult.pid;

    const ready = await sendRecordAndWait({ type: "get_state" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
    if (!ready.success) throw new Error(String(ready.error ?? "Pi readiness handshake failed."));
    if (privateMode && ready.data?.sessionFile) throw new Error("Pi did not start an in-memory session. Incognito startup cancelled.");
    if (preferredThinkingRef.current && ready.data?.thinkingLevel !== preferredThinkingRef.current) {
      await restorePreferredThinking(ready.data?.thinkingLevel);
      const state = await sendRecordAndWait({ type: "get_state" }, { silent: true });
      if (!state.success) throw new Error(String(state.error ?? "Pi state sync failed."));
    }
    const responses = await Promise.all([
      sendRecordAndWait({ type: "get_commands" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS),
      sendRecordAndWait({ type: "get_available_models" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS),
      sendRecordAndWait({ type: "get_session_stats" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS),
      requestHistorySnapshot(HISTORY_SYNC_TIMEOUT_MS),
    ]);
    for (const response of responses) {
      if (!response.success) throw new Error(String(response.error ?? `${response.command ?? "Pi initialization"} failed.`));
    }
  }

  async function connect(workingDirectory = cwd, initialSessions?: SessionInfo[], privateMode = false, toolDescriptions = preferToolDescriptions): Promise<boolean> {
    setRuntimeIncognito(privateMode);
    setConnecting(true);
    setStartupError(null);
    recentPiStderrRef.current = [];
    let diffExtensionDisabled = false;
    try {
      lastCwd.current = workingDirectory;
      setCwd(workingDirectory);
      restoreOnNextHistoryRef.current = true;
      setHistoryLoading(true);
      setSessionsLoading(true);
      setSessionsError(false);
      itemsRef.current = [];
      setItems([]);
      frozenTranscriptItemsRef.current = null;
      setFrozenTranscriptItems(null);
      setAutoScrollMode(true);
      clearReaderScrollLock();

      try {
        await startPiAndSync(workingDirectory, true, privateMode, toolDescriptions);
      } catch (firstError) {
        if (!isEarlyPiProcessExit(firstError)) throw firstError;

        // Structured file diffs are optional UI metadata. They must never make
        // the entire Pi RPC runtime unavailable. Retry once without the bundled
        // extension if Pi exits during startup/handshake.
        const extensionStderr = [...recentPiStderrRef.current];
        console.warn(
          "Pi exited while loading optional Molten Forge extensions; retrying without them.",
          firstError,
          extensionStderr.join("\n"),
        );
        rejectPendingRpcResponses("Retrying Pi without the optional diff extension.");
        await invoke("stop_pi").catch(() => {});
        recentPiStderrRef.current = [];
        await startPiAndSync(workingDirectory, false, privateMode, toolDescriptions);
        diffExtensionDisabled = true;
      }

      setConnected(true);
      if (diffExtensionDisabled) {
        append({
          kind: "error",
          title: "File diff preview disabled",
          text: "Pi started successfully without the optional Molten Forge extensions. Chat and native tools remain available; file diff previews and generated tool descriptions may be unavailable for this session.",
        });
      }
      if (initialSessions) {
        if (initialSessions.some((session) => Boolean(session.firstMessage?.trim() || session.activityTimestamp))) {
          rememberProject(workingDirectory);
        }
        setSessions(initialSessions);
        setSessionsError(false);
        // A project switch is not complete until its chosen chat is restored.
        // Keep one uninterrupted loading phase across connect + resync.
        if (!projectSwitchInFlightRef.current) setSessionsLoading(false);
      } else {
        await refreshSessions(workingDirectory);
      }
      return true;
    } catch (error) {
      const stderrTail = recentPiStderrRef.current.join("\n");
      const detail = stderrTail ? `${String(error)}\n\nPi stderr:\n${stderrTail}` : String(error);
      const message = `Could not start Pi: ${detail}`;
      setStartupError(message);
      rejectPendingRpcResponses(message);
      await invoke("stop_pi").catch(() => {});
      setConnected(false);
      setStreamingState(false);
      if (!projectSwitchInFlightRef.current) setSessionsLoading(false);
      return false;
    } finally {
      setHistoryLoading(false);
      setConnecting(false);
    }
  }

  async function abortDirectBash() {
    if (!directBashRunningRef.current) return;
    const response = await sendRecordAndWait({ type: "abort_bash" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
    if (!response.success) throw new Error(String(response.error ?? "Pi rejected abort_bash."));
  }

  async function disconnect() {
    if (incognitoRef.current && !window.confirm("Close the incognito session? Its conversation history will be lost.")) return;
    if (isStreamingRef.current && !(await interruptGeneration())) return;
    cancelScheduledLiveContextRefresh();
    if (directBashRunningRef.current) await abortDirectBash().catch((error) => console.warn("Could not abort direct Pi bash before shutdown", error));
    try {
      await invoke("stop_pi");
    } finally {
      rejectPendingRpcResponses("Pi was disconnected.");
      extensionPrompts.current.clear();
      setExtensionDialog(null);
      inputBlockCountRef.current = 0;
      directBashCommands.current.clear();
      setInputBlocked(false);
      setBashRunningState(false);
      setConnected(false);
      setHistoryLoading(false);
      frozenTranscriptItemsRef.current = null;
      setFrozenTranscriptItems(null);
      setStreamingState(false);
      setGenerationStatus(null);
      setCurrentModel(null);
      activeSessionPathRef.current = null;
      setActiveSessionPath(null);
      activeSessionIdRef.current = null;
      setActiveSessionId(null);
      setActiveSessionName(null);
      setSessionStats(null);
      setPostCompactionContextEstimate(null);
      setContextBreakdown(null);
      setStatus({});
      setPiRelease(null);
      setExtensionWidgets({});
      setExtensionNotice(null);
    }
  }

  async function changeToolDescriptions(value: boolean) {
    if (value === preferToolDescriptions || connecting || switchingFolder || runtimeBusyForNavigation()) return;
    if (!connected) {
      preserveChatViewportThroughSettingsChange(() => setPreferToolDescriptions(value));
      return;
    }
    try {
      await restartPi(value);
    } catch (error) {
      setExtensionNotice({ id: crypto.randomUUID(), kind: "error", message: `Could not reload Pi: ${String(error)}` });
    }
  }

  async function restartPi(nextToolDescriptions?: boolean) {
    if (!connected || inputBlockCountRef.current > 0 || connecting || switchingFolder) return;
    if (incognitoRef.current && !window.confirm("Restart Pi and discard the incognito conversation?")) return;
    if (isStreamingRef.current && !(await interruptGeneration())) return;
    beginInputBlock();
    try {
      saveVisibleViewport(lastCwd.current || cwd, activeSessionPathRef.current);
      // Commit only after the restart guards and incognito confirmation pass.
      // Pass the requested value explicitly: React state may still be stale
      // in this async restart's render closure when Pi starts again.
      if (nextToolDescriptions !== undefined) setPreferToolDescriptions(nextToolDescriptions);
      cancelScheduledLiveContextRefresh();
      if (directBashRunningRef.current) await abortDirectBash().catch(() => {});
      let sessionToRestore = activeSessionPath;
      try {
        const stateResponse = await sendRecordAndWait({ type: "get_state" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
        if (stateResponse.success && typeof stateResponse.data?.sessionFile === "string") sessionToRestore = stateResponse.data.sessionFile;
      } catch (error) {
        console.warn("Could not capture active Pi session before reload", error);
      }
      await invoke("stop_pi").catch(() => {});
      rejectPendingRpcResponses("Pi restarted.");
      extensionPrompts.current.clear();
      setExtensionDialog(null);
      setConnected(false);
      frozenTranscriptItemsRef.current = null;
      setFrozenTranscriptItems(null);
      setStreamingState(false);
      setBashRunningState(false);
      setGenerationStatus(null);
      await new Promise((resolve) => setTimeout(resolve, 150));
      const connectedAgain = await connect(lastCwd.current || cwd, undefined, incognitoRef.current, nextToolDescriptions ?? preferToolDescriptions);
      if (connectedAgain && sessionToRestore) await switchSessionAndResync(sessionToRestore);
      if (connectedAgain) void invoke<string>("check_pi").then(setPiVersion).catch(() => {});
    } finally {
      endInputBlock();
    }
  }

  async function switchToProject(selected: string, targetSession?: SessionInfo, fresh = false, privateMode = false) {
    if (!selected.trim() || projectSwitchInFlightRef.current || inputBlockCountRef.current > 0 ||
      (!fresh && !targetSession && !incognitoRef.current && connected && projectKeyForSidebar(selected) === projectKeyForSidebar(cwd))) return;
    if (incognitoRef.current && connected && !window.confirm("Leave the incognito session? Its conversation history will be discarded.")) return;
    projectSwitchInFlightRef.current = true;
    await executeProjectSwitch(
      {
        project: selected,
        connected,
        busy: connected && (isStreamingRef.current || directBashRunningRef.current),
        fresh,
        targetSession,
        lastSelected: lastProjectSessionsRef.current,
      },
      {
        preflight: {
          directoryExists: (path) => invoke<boolean>("project_directory_exists", { path }),
          confirmStop: () => window.confirm("Pi is still working. Stop the current operation and switch projects?"),
          listSessions: (project) => invoke<SessionInfo[]>("list_sessions", { cwd: project }),
          beginSwitch: () => {
            setConversationBrowser(null);
            saveVisibleViewport(lastCwd.current || cwd, activeSessionPathRef.current);
            setMissingProjectPath(null);
            setStartupError(null);
            // Selecting a chat never changes session ordering by activity.
            saveProjectSelection(lastCwd.current || cwd, activeSessionPath);
            setSwitchingFolder(true);
            setSessionsLoading(true);
            setSessionsError(false);
          },
        },
        onMissing: (path) => {
          setMissingProjectPath(path);
          setExtensionNotice({
            id: crypto.randomUUID(),
            kind: "error",
            message: `Project folder no longer exists: ${path}. Your current session remains open. Use Open Folder beside PROJECTS to choose the new location.`,
          });
        },
        onCancelled: () => setMissingProjectPath(null),
        beginInputBlock,
        endInputBlock,
        isStreaming: () => isStreamingRef.current,
        interruptGeneration,
        cancelScheduledLiveContextRefresh,
        isDirectBashRunning: () => directBashRunningRef.current,
        abortDirectBash,
        stopPi: async () => { await invoke("stop_pi"); },
        resetAfterStop: () => {
          rejectPendingRpcResponses("Pi working directory changed.");
          extensionPrompts.current.clear();
          setExtensionDialog(null);
          frozenTranscriptItemsRef.current = null;
          setFrozenTranscriptItems(null);
          setStreamingState(false);
          setBashRunningState(false);
          setGenerationStatus(null);
          setCurrentModel(null);
          activeSessionPathRef.current = null;
          setActiveSessionPath(null);
          activeSessionIdRef.current = null;
          setActiveSessionId(null);
          setActiveSessionName(null);
          setSessionStats(null);
          setPostCompactionContextEstimate(null);
          setContextBreakdown(null);
          itemsRef.current = [];
          setItems([]);
          setSessions([]);
        },
        setDirectory: setCwd,
        connect: (path, initial) => connect(path, initial, privateMode),
        syncFreshSession: async () => {
          await resyncActiveSession(true);
          await restorePreferredModel();
        },
        rememberFreshSession: () => saveProjectSelection(selected, null),
        restoreSession: (path) => switchSessionAndResync(path),
        onRestoreCancelled: () => setStartupError("Pi cancelled restoring the selected conversation."),
        onFailure: (error) => {
          const message = `Could not switch project: ${String(error)}`;
          setStartupError(message);
          if (connected) setExtensionNotice({ id: crypto.randomUUID(), kind: "error", message });
        },
        onFinish: () => {
          setSessionsLoading(false);
          setSwitchingFolder(false);
          projectSwitchInFlightRef.current = false;
        },
      },
    );
  }

  // Restore the previous working directory on startup without ever showing a
  // separate launcher. The one-shot guard also prevents retry loops if a saved
  // project directory was renamed or the Pi runtime is unavailable.
  const startupRestoreStartedRef = useRef(false);
  useEffect(() => {
    if (appInitializing || startupRestoreStartedRef.current) return;
    startupRestoreStartedRef.current = true;
    const previousDirectory = getStoredWorkingDirectory();
    if (previousDirectory && !connected) void switchToProject(previousDirectory);
  }, [appInitializing]);

  async function newSessionInProject(project: string) {
    if (projectSwitchInFlightRef.current) return;
    if (connected && !incognitoRef.current && projectKeyForSidebar(project) === projectKeyForSidebar(cwd)) {
      try {
        await startNewSession();
      } catch (error) {
        setExtensionNotice({ id: crypto.randomUUID(), kind: "error", message: `Could not create session: ${String(error)}` });
      }
      return;
    }
    await switchToProject(project, undefined, true);
  }

  async function chooseFolder() {
    try {
      const selected = await invoke<string | null>("pick_folder", { initial: cwd || null });
      if (selected) await switchToProject(selected);
    } catch (error) {
      const message = `Could not open folder picker: ${String(error)}`;
      setStartupError(message);
      setExtensionNotice({ id: crypto.randomUUID(), kind: "error", message });
    }
  }

  function runtimeBusyForNavigation() {
    return isStreamingRef.current || directBashRunningRef.current || inputBlockCountRef.current > 0 || Boolean(extensionPrompts.current.current) || projectSwitchInFlightRef.current;
  }

  async function browseProject(project: string) {
    if (projectKeyForSidebar(project) === projectKeyForSidebar(lastCwd.current || cwd)) {
      setConversationBrowser(null);
      return;
    }
    const prior = browsedConversationRef.current;
    const selectedPath = prior && projectKeyForSidebar(prior.cwd) === projectKeyForSidebar(project) ? prior.session?.path : undefined;
    setConversationBrowser({ cwd: project, session: null, sessions: [], loading: true, error: null });
    const request = browseRequestRef.current;
    try {
      const result = sortSessionsByActivity(await invoke<SessionInfo[]>("list_sessions", { cwd: project }));
      if (request !== browseRequestRef.current) return;
      setConversationBrowser({ cwd: project, session: result.find(session => selectedPath && sessionPathKey(session.path) === sessionPathKey(selectedPath)) ?? result[0] ?? null, sessions: result, loading: false, error: null });
    } catch (error) {
      if (request !== browseRequestRef.current) return;
      setConversationBrowser({ cwd: project, session: null, sessions: [], loading: false, error: String(error) });
    }
  }

  async function selectProject(project: string) {
    if (switchingFolder || projectSwitchInFlightRef.current || (inputBlockCountRef.current > 0 && !isStreamingRef.current && !directBashRunningRef.current)) return;
    if (connected && runtimeBusyForNavigation()) { await browseProject(project); return; }
    if (browsedConversationRef.current && projectKeyForSidebar(project) === projectKeyForSidebar(cwd)) {
      setConversationBrowser(null); return;
    }
    await switchToProject(project);
  }

  async function openSession(session: SessionInfo, directory = browsedConversationRef.current?.cwd ?? cwd) {
    if (!connected || switchingFolder || projectSwitchInFlightRef.current) return;
    const navigation = conversationNavigation({ cwd: lastCwd.current || cwd, path: incognitoRef.current ? null : activeSessionPathRef.current, id: incognitoRef.current ? null : activeSessionIdRef.current, busy: runtimeBusyForNavigation() }, { cwd: directory, path: session.path, id: session.id });
    if (navigation === "return") { setConversationBrowser(null); return; }
    if (inputBlockCountRef.current > 0 && !isStreamingRef.current && !directBashRunningRef.current) return;
    if (navigation === "preview") {
      const previous = browsedConversationRef.current;
      const sameProject = projectKeyForSidebar(directory) === projectKeyForSidebar(cwd);
      setConversationBrowser({ cwd: directory, session, sessions: sameProject ? null : previous?.sessions ?? [session], loading: false, error: null });
      return;
    }
    // Reserve the destination's trailing status before disabling its actions.
    // The active session path is still the source until Pi confirms the switch.
    setLoadingSessionPath(session.path);
    try {
      if (incognitoRef.current || projectKeyForSidebar(directory) !== projectKeyForSidebar(cwd)) {
        await switchToProject(directory, session); return;
      }
      setConversationBrowser(null);
      // switchSessionAndResync snapshots the OLD viewport before loading the next
      // one. Do not mark it atBottom first: that destroys the reader's position.
      frozenTranscriptItemsRef.current = null;
      setFrozenTranscriptItems(null);
      clearReaderScrollLock();
      const switched = await switchSessionAndResync(session.path);
      if (switched) saveProjectSelection(cwd, session.path);
      else append({ kind: "system", text: "Session switch was cancelled by a Pi extension." });
    } catch (error) {
      append({ kind: "error", text: `Could not switch Pi session: ${String(error)}` });
    } finally {
      setLoadingSessionPath(null);
    }
  }

  async function renameSidebarSession(session: SessionInfo, name: string) {
    if (incognitoRef.current || !connected || isStreamingRef.current || directBashRunningRef.current || inputBlockCountRef.current > 0 || !name.trim()) return;
    const original = activeSessionPathRef.current;
    const isActive = original !== null && sessionPathKey(original) === sessionPathKey(session.path);
    beginInputBlock();
    let switched = false;
    let originalLeaf: string | null = null;
    const mutate = async (type: "switch_session" | "new_session", sessionPath?: string) => {
      const id = `mf-sidebar-rename-${crypto.randomUUID()}`;
      managedSessionMutationIds.current.add(id);
      try {
        const result = await sendRecordAndWait({ id, type, ...(sessionPath ? { sessionPath } : {}) }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
        if (!result.success || result.data?.cancelled) throw new Error(String(result.error ?? "Pi cancelled session change."));
      } finally { managedSessionMutationIds.current.delete(id); }
    };
    try {
      if (!isActive) {
        if (original && branchNavigation) {
          const snapshot = await requestHistorySnapshotRaw();
          originalLeaf = typeof snapshot.response.data?.leafId === "string" ? snapshot.response.data.leafId : null;
        }
        saveVisibleViewport(lastCwd.current || cwd, original);
        await mutate("switch_session", session.path);
        switched = true;
      }
      const result = await sendRecordAndWait({ type: "set_session_name", name: name.trim() }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
      if (!result.success) throw new Error(String(result.error ?? "Pi rejected the name."));
    } catch (error) {
      setExtensionNotice({ id: crypto.randomUUID(), kind: "error", message: `Could not rename: ${String(error)}` });
    } finally {
      try {
        if (switched) {
          await mutate(original ? "switch_session" : "new_session", original ?? undefined);
          if (original && originalLeaf) {
            const restored = await requestHistorySnapshotRaw();
            if (restored.response.data?.leafId !== originalLeaf) await navigatePiTree(originalLeaf, originalLeaf, original);
          }
          await resyncActiveSession(true);
        } else {
          const state = await sendRecordAndWait({ type: "get_state" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
          if (!state.success) throw new Error(String(state.error ?? "Pi state sync failed."));
          if (isActive && branchNavigation) {
            const snapshot = await requestHistorySnapshotRaw();
            if (snapshot.response.success) setBranchNavigation(sessionBranchNavigation(snapshot.response.data?.entries, snapshot.response.data?.leafId));
          }
          await refreshSessions(lastCwd.current || cwd);
        }
      } catch (error) {
        try { await resyncActiveSession(true); } catch {}
        setExtensionNotice({ id: crypto.randomUUID(), kind: "error", message: `Could not restore session after rename: ${String(error)}` });
      } finally { endInputBlock(); }
    }
  }

  async function renameCurrentSession(name: string) {
    if (incognitoRef.current || !connected || isStreamingRef.current || directBashRunningRef.current || inputBlockCountRef.current > 0 || !name.trim()) return;
    if (activeSession) { await renameSidebarSession(activeSession, name); return; }
    beginInputBlock();
    try {
      const response = await sendRecordAndWait({ type: "set_session_name", name: name.trim() }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
      if (!response.success) throw new Error(String(response.error ?? "Pi rejected the name."));
      await sendRecordAndWait({ type: "get_state" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
      await refreshSessions(lastCwd.current || cwd);
    } catch (error) { setExtensionNotice({ id: crypto.randomUUID(), kind: "error", message: `Could not rename: ${String(error)}` }); }
    finally { endInputBlock(); }
  }

  async function deleteSidebarSession(session: SessionInfo) {
    if (!connected || browsedConversationRef.current || isStreamingRef.current || directBashRunningRef.current || inputBlockCountRef.current > 0) return;
    if (!window.confirm(`Permanently delete “${session.name || session.firstMessage || "New session"}”? Its forks will be kept. This cannot be undone.`)) return;
    beginInputBlock();
    let switching = false;
    const directory = lastCwd.current || cwd;
    try {
      const deleted = await deleteIdleSession(session, {
        getState: async () => {
          const state = await sendRecordAndWait({ type: "get_state" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
          if (!state.success) throw new Error(String(state.error ?? "Pi state sync failed."));
          return state.data;
        },
        createFreshSession: async () => {
          switching = true;
          return createNewSessionAndResync();
        },
        remove: async (activeSessionPath) => {
          await invoke("delete_session", { path: session.path, cwd: directory, activeSessionPath });
        },
      });
      if (deleted) await refreshSessions(directory);
      else setExtensionNotice({ id: crypto.randomUUID(), kind: "error", message: "Pi cancelled the new session; nothing was deleted." });
    } catch (error) {
      if (switching) {
        try { await resyncActiveSession(true); } catch (syncError) { console.warn("Could not resynchronize Pi after deletion failed", syncError); }
      }
      setExtensionNotice({ id: crypto.randomUUID(), kind: "error", message: `Could not delete: ${String(error)}` });
    } finally { endInputBlock(); }
  }

  // Shared by New session and Delete active session. Caller owns the input block.
  async function createNewSessionAndResync(): Promise<boolean> {
    saveVisibleViewport(lastCwd.current || cwd, activeSessionPathRef.current);
    frozenTranscriptItemsRef.current = null;
    setFrozenTranscriptItems(null);
    setAutoScrollMode(true);
    clearReaderScrollLock();
    const id = `mf-new-${crypto.randomUUID()}`;
    managedSessionMutationIds.current.add(id);
    try {
      const response = await sendRecordAndWait({ id, type: "new_session" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
      if (!response.success) throw new Error(String(response.error ?? "Pi rejected new_session."));
      if (response.data?.cancelled) return false;
      await resyncActiveSession(true);
      await restorePreferredModel();
      return true;
    } finally {
      managedSessionMutationIds.current.delete(id);
    }
  }

  async function startNewSession() {
    if (isStreamingRef.current || directBashRunningRef.current || inputBlocked) return;
    if (incognitoRef.current) { await switchToProject(cwd, undefined, true); return; }
    beginInputBlock();
    try { await createNewSessionAndResync(); }
    finally { endInputBlock(); }
  }

  async function forkSession(target: string | TranscriptItem) {
    if (!connected || incognitoRef.current || browsedConversationRef.current || isStreamingRef.current || directBashRunningRef.current || inputBlockCountRef.current > 0) return;
    const previousSession = activeSessionPathRef.current;
    saveVisibleViewport(lastCwd.current || cwd, activeSessionPathRef.current);
    beginInputBlock();
    const id = `mf-fork-${crypto.randomUUID()}`;
    managedSessionMutationIds.current.add(id);
    try {
      let entryId = typeof target === "string" ? target : target.entryId;
      if (!entryId && typeof target !== "string" && target.piUserForkIdentity) {
        const history = await requestHistorySnapshotRaw();
        if (!history.response.success || activeSessionPathRef.current !== previousSession || isStreamingRef.current) {
          throw new Error("Could not verify the active Pi session for Fork.");
        }
        entryId = userForkEntryId(history.records, target.piUserForkIdentity) ?? undefined;
      }
      if (!entryId) throw new Error("Could not uniquely locate this user message in Pi history.");
      const response = await sendRecordAndWait({ id, type: "fork", entryId }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
      if (!response.success) throw new Error(String(response.error ?? "Pi rejected fork."));
      if (response.data?.cancelled) return;
      if (typeof response.data?.text === "string") composerDraftSetterRef.current((current) => mergeRecoveredPrompt(current, response.data.text));
      await resyncActiveSession(true);
      await restorePreferredModel();
    } finally {
      managedSessionMutationIds.current.delete(id);
      endInputBlock();
    }
  }

  async function navigatePiTree(entryId: string, expectedLeaf: string | null, expectedSession: string) {
    if (!commands.some(command => command.name === TREE_NAVIGATION_COMMAND && command.source === "extension")) throw new Error("Pi tree navigation is unavailable.");
    const response = await sendRecordAndWait({ type: "prompt", message: `/${TREE_NAVIGATION_COMMAND} ${entryId}` }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
    if (!response.success || response.data?.disposition !== "handled") throw new Error(String(response.error ?? "Pi did not handle tree navigation."));
    const state = await sendRecordAndWait({ type: "get_state" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
    if (!state.success || state.data?.sessionFile !== expectedSession) throw new Error("Pi did not stay in the same session.");
    const history = await requestHistorySnapshotRaw();
    if (!history.response.success || !Array.isArray(history.response.data?.entries) || (history.response.data?.leafId ?? null) !== expectedLeaf) {
      throw new Error("Pi did not navigate to the expected tree position.");
    }
  }

  async function regenerateLastResponse() {
    if (!connected || isStreamingRef.current || directBashRunningRef.current || inputBlockCountRef.current > 0) return;
    if (!window.confirm("Regenerate the last response in this conversation? Pi will preserve the previous branch. Tools may run again; filesystem changes will not be undone.")) return;
    beginInputBlock();
    let originalLeaf: string | null = null;
    let originalSession: string | null = null;
    try {
      const history = await requestHistorySnapshotRaw();
      const prompt = history.response.success ? latestRegenerationPrompt(history.records) : null;
      const session = activeSessionPathRef.current;
      const entry = prompt && Array.isArray(history.response.data?.entries) ? history.response.data.entries.find((item: Json) => item.id === prompt.entryId) : null;
      if (!prompt || !entry || !session) throw new Error("No replayable last user prompt with a Pi session entry was found.");
      originalSession = session;
      originalLeaf = typeof history.response.data?.leafId === "string" ? history.response.data.leafId : null;
      saveVisibleViewport(lastCwd.current || cwd, session);
      // Pi's native navigation to a user entry lands immediately before it.
      await navigatePiTree(prompt.entryId, entry.parentId ?? null, session);
      await resyncActiveSession(true);
      await restorePreferredModel();
      armExplicitBottomFollow();
      branchRefreshNeededRef.current = true;
      userMessageDeliveryRef.current.reset();
      setStreamingState(true);
      setGenerationStatus("Submitting");
      const accepted = await sendRecordAndWait({ type: "prompt", message: prompt.message, ...(prompt.images.length ? { images: prompt.images } : {}) }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
      if (!accepted.success) throw new Error(String(accepted.error ?? "Pi rejected regenerated prompt."));
    } catch (error) {
      try {
        const state = await sendRecordAndWait({ type: "get_state" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
        if (state.success && !piRuntimeSnapshot(state.data).busy) {
          if (originalSession && originalLeaf && state.data?.sessionFile === originalSession) {
            const actual = await requestHistorySnapshotRaw();
            if (actual.response.success && actual.response.data?.leafId !== originalLeaf) {
              try { await navigatePiTree(originalLeaf, originalLeaf, originalSession); } catch (restoreError) { console.warn("Pi could not restore the previous branch", restoreError); }
            }
          }
          await resyncActiveSession(true);
        }
      } catch {}
      setExtensionNotice({ id: crypto.randomUUID(), kind: "error", message: `Could not regenerate: ${String(error)}` });
    } finally { endInputBlock(); }
  }

  async function switchResponseBranch(entryId: string) {
    if (!connected || isStreamingRef.current || directBashRunningRef.current || inputBlockCountRef.current > 0) return;
    const session = activeSessionPathRef.current;
    if (!session) return;
    beginInputBlock();
    try {
      const history = await requestHistorySnapshotRaw();
      const options = sessionBranchNavigation(history.response.data?.entries, history.response.data?.leafId);
      if (!options?.targets.includes(entryId)) throw new Error("The selected Pi branch is no longer available.");
      await navigatePiTree(entryId, entryId, session);
      await resyncActiveSession(true);
    } catch (error) {
      try { await resyncActiveSession(true); } catch {}
      setExtensionNotice({ id: crypto.randomUUID(), kind: "error", message: `Could not switch branch: ${String(error)}` });
    } finally { endInputBlock(); }
  }

  async function forkFromAssistant(item: TranscriptItem) {
    if (item.kind !== "assistant") return;
    if (!connected || incognitoRef.current || browsedConversationRef.current || isStreamingRef.current || directBashRunningRef.current || inputBlockCountRef.current > 0) return;
    if (!commands.some((command) => command.name === ASSISTANT_FORK_COMMAND && command.source === "extension")) {
      throw new Error("The bundled Pi message-fork extension is unavailable.");
    }
    const previousSessionFile = activeSessionPathRef.current;
    saveVisibleViewport(lastCwd.current || cwd, previousSessionFile);
    beginInputBlock();
    const id = `mf-fork-assistant-${crypto.randomUUID()}`;
    managedSessionMutationIds.current.add(id);
    try {
      // Pi does not attach session-entry IDs to streaming message_end events.
      // Resolve the selected response only when Fork is clicked, without
      // rehydrating the transcript or moving the reader's scroll position.
      let entryId = item.entryId;
      if (!entryId) {
        const history = await requestHistorySnapshotRaw();
        if (!history.response.success || activeSessionPathRef.current !== previousSessionFile || isStreamingRef.current) {
          throw new Error("Could not verify the active Pi session for Fork.");
        }
        entryId = assistantForkEntryId(history.records, item) ?? undefined;
        if (!entryId) throw new Error("Could not uniquely locate this message in Pi history. Reopen the conversation and try again.");
      }
      const response = await sendRecordAndWait(
        { id, type: "prompt", message: `/${ASSISTANT_FORK_COMMAND} ${entryId}` },
        { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS,
      );
      if (!response.success || response.data?.disposition !== "handled") {
        throw new Error(String(response.error ?? "Pi did not handle the message fork command."));
      }
      // Unlike Pi's user-only RPC fork, an extension command acknowledges the
      // prompt separately. Confirm that Pi actually changed sessions.
      const stateResponse = await sendRecordAndWait({ type: "get_state" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
      if (!stateResponse.success) throw new Error(String(stateResponse.error ?? "Could not verify message fork."));
      const nextSessionFile = typeof stateResponse.data?.sessionFile === "string" ? stateResponse.data.sessionFile : null;
      if (!nextSessionFile || nextSessionFile === previousSessionFile) {
        throw new Error("Pi did not create the fork (it may have been cancelled by an extension).");
      }
      await resyncActiveSession(true);
      await restorePreferredModel();
    } finally {
      managedSessionMutationIds.current.delete(id);
      endInputBlock();
    }
  }

  async function cloneSession() {
    saveVisibleViewport(lastCwd.current || cwd, activeSessionPathRef.current);
    beginInputBlock();
    const id = `mf-clone-${crypto.randomUUID()}`;
    managedSessionMutationIds.current.add(id);
    try {
      const response = await sendRecordAndWait({ id, type: "clone" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
      if (!response.success) throw new Error(String(response.error ?? "Pi rejected clone."));
      if (response.data?.cancelled) return;
      await resyncActiveSession(true);
      await restorePreferredModel();
    } finally {
      managedSessionMutationIds.current.delete(id);
      endInputBlock();
    }
  }

  async function runDirectBash(command: string, excludeFromContext: boolean) {
    const shellCommand = command.trim();
    if (!shellCommand) return;
    if (directBashRunningRef.current || isStreamingRef.current) return;
    armExplicitBottomFollow();
    beginInputBlock();
    setBashRunningState(true);
    const id = `mf-bash-${crypto.randomUUID()}`;
    directBashCommands.current.set(id, shellCommand);
    const itemId = `bash-${id}`;
    append({ id: itemId, kind: "tool", title: "shell", runtimeRole: "user-shell", runId: null, text: "", toolInput: shellCommand, toolExecutionStarted: true, state: "running" });
    try {
      const response = await sendRecordAndWait(
        { id, type: "bash", command: shellCommand, ...(excludeFromContext ? { excludeFromContext: true } : {}) },
        { silent: true },
        24 * 60 * 60 * 1000,
      );
      if (!response.success) throw new Error(String(response.error ?? "Pi rejected bash."));
    } catch (error) {
      patchItem(itemId, item => ({ state: item.state === "interrupted" ? "interrupted" : "error", toolOutput: item.toolOutput || String(error) }));
      throw error;
    } finally {
      directBashCommands.current.delete(id);
      setBashRunningState(false);
      endInputBlock();
    }
  }

  // Centralize attachment metadata and Pi image payload preparation for both
  // initial prompts and queued steering/follow-up prompts.
  async function preparePromptPayload(raw: string, attachments: ManagedAttachment[]) {
    const message = composeAttachmentPrompt(raw, attachments);
    const matchingModel = models.find((model) => model.provider === currentModel?.provider && model.id === currentModel?.id);
    const images = (supportsImageInput(currentModel) || supportsImageInput(matchingModel)) ? await Promise.all(
      attachments.filter((attachment) => attachment.kind === "image").map(async (attachment) => ({
        type: "image" as const,
        data: uint8ToBase64(Uint8Array.from(await invoke<number[]>("read_attachment_bytes", { attachmentPath: attachment.path }))),
        mimeType: attachment.mimeType,
      })),
    ) : [];
    return { message, ...(images.length ? { images } : {}) };
  }

  async function submitPrompt(raw: string, mayCompleteWithoutAgentRun = false, attachments: ManagedAttachment[] = []) {
    if (isStreamingRef.current || directBashRunningRef.current || inputBlockCountRef.current > 0) return;
    armExplicitBottomFollow();
    userMessageDeliveryRef.current.noteLocallyRenderedPrompt();
    optimisticUserIdRef.current = append({ kind: "user", text: raw, attachments });
    setStreamingState(true);
    setGenerationStatus("Submitting");
    try {
      const payload = await preparePromptPayload(raw, attachments);
      const response = await sendRecordAndWait({ type: "prompt", ...payload }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
      if (!response.success) throw new Error(String(response.error ?? "Pi rejected prompt before acceptance."));
      if (mayCompleteWithoutAgentRun) {
        const stateResponse = await sendRecordAndWait({ type: "get_state" }, { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
        if (!stateResponse.success) throw new Error(String(stateResponse.error ?? "Could not synchronize Pi after extension command."));
      }
    } catch (error) {
      userMessageDeliveryRef.current.reset();
      optimisticUserIdRef.current = null;
      flushFrozenTranscriptAtSettle();
      setStreamingState(false);
      setGenerationStatus(null);
      try { await resyncActiveSession(false); } catch {}
      throw error;
    }
  }

  async function submitRaw(rawValue: string, attachments: ManagedAttachment[] = [], deliveryMode: QueueDelivery = "steer") {
    const raw = rawValue.trim();
    if ((!raw && !attachments.length) || !connected || browsedConversationRef.current) return false;
    if (raw === "/abort") { await interruptGeneration(); return; }
    if (incognitoRef.current && /^\/(?:fork|clone|resume|export|name|mf-fork-at|mf-tree-at)(?:\s|$)/i.test(raw)) {
      setExtensionNotice({ id: crypto.randomUUID(), kind: "warning", message: "This command is unavailable in incognito mode. Open a saved conversation to use it." });
      return false;
    }
    if (directBashRunningRef.current || inputBlockCountRef.current > 0 || extensionPrompts.current.current) return false;
    if (isStreamingRef.current) {
      try {
        // Pi is the source of truth for queuing and for user-message rendering.
        // Do not append this to the transcript before Pi actually delivers it.
        const payload = await preparePromptPayload(raw, attachments);
        const response = await sendRecordAndWait({ type: "prompt", ...payload,
          streamingBehavior: sendBehavior(true, deliveryMode) },
          { silent: true }, INTERRUPT_SYNC_TIMEOUT_MS);
        if (!response.success) throw new Error(String(response.error ?? "Pi rejected queued message."));
        return true;
      } catch (error) {
        // Return false so Composer restores both the text and staged attachments.
        console.warn("Could not queue Pi message", error);
        return false;
      }
    }
    try {
      if (attachments.length) { await submitPrompt(raw, false, attachments); return true; }
      if (raw.startsWith("!!")) { await runDirectBash(raw.slice(2), true); return; }
      if (raw.startsWith("!")) { await runDirectBash(raw.slice(1), false); return; }
      if (raw.startsWith("/")) { await runSlashCommand(raw); return; }
      await submitPrompt(raw);
    } catch (error) {
      append({ kind: "error", text: String(error) });
      return false;
    }
  }

  async function runSlashCommand(raw: string) {
    armExplicitBottomFollow();
    const body = raw.slice(1);
    const space = body.indexOf(" ");
    const name = (space === -1 ? body : body.slice(0, space)).trim();
    const args = (space === -1 ? "" : body.slice(space + 1)).trim();
    const discovered = commands.find((command) => command.name === name);
    if (discovered) { await submitPrompt(raw, discovered.source === "extension"); return; }

    switch (name) {
      case "new": await startNewSession(); return;
      case "name": await sendRecordAndWait(args ? { type: "set_session_name", name: args } : { type: "get_state" }); return;
      case "session": await sendRecordAndWait({ type: "get_session_stats" }); return;
      case "compact": {
        const id = uid("compact");
        pendingManualCompactionInstructions.current = args || null;
        activeCompactionId.current = id;
        append({ id, kind: "tool", title: "compact", text: "", runtimeRole: "session-maintenance", toolInput: args ? `Manual context compaction\nInstructions: ${args}` : "Manual context compaction", toolOutput: "Generating conversation summary…", state: "running" });
        setStreamingState(true);
        setGenerationStatus("Compacting context");
        await sendRecordAndWait(args ? { type: "compact", customInstructions: args } : { type: "compact" }, { silent: true }, 24 * 60 * 60 * 1000);
        return;
      }
      case "model": {
        if (!args) { await sendRecordAndWait({ type: "get_available_models" }); return; }
        const match = findModelMatch(models, args);
        const slash = args.indexOf("/");
        if (!match && (slash <= 0 || slash === args.length - 1)) { append({ kind: "error", text: "Use `/model provider/model-id`, or run `/model` to see the exact configured IDs." }); return; }
        beginInputBlock();
        try {
          const response = await sendRecordAndWait(createSetModelRecord(match ?? { provider: args.slice(0, slash), id: args.slice(slash + 1) }));
          if (response.success) {
            await restorePreferredThinking();
            await sendRecordAndWait({ type: "get_state" }, { silent: true });
          }
        } finally { endInputBlock(); }
        return;
      }
      case "thinking": {
        if (!args) { await sendRecordAndWait({ type: "get_available_thinking_levels" }); return; }
        const id = `mf-thinking-${crypto.randomUUID()}`;
        pendingThinkingSet.current.set(id, args);
        beginInputBlock();
        try {
          const response = await sendRecordAndWait({ id, type: "set_thinking_level", level: args });
          if (response.success) {
            const state = await sendRecordAndWait({ type: "get_state" }, { silent: true });
            if (state.success && state.data?.thinkingLevel === args) rememberPreferredThinking(args);
          }
        } finally { pendingThinkingSet.current.delete(id); endInputBlock(); }
        return;
      }
      case "resume":
        if (!args) append({ kind: "system", text: "Choose a saved session from the sidebar, or use `/resume <session-jsonl-path>`." });
        else await switchSessionAndResync(args);
        return;
      case "tree": await sendRecordAndWait({ type: "get_tree" }); return;
      case "fork": if (args) await forkSession(args); else await sendRecordAndWait({ type: "get_fork_messages" }); return;
      case "clone": await cloneSession(); return;
      case "copy": {
        const id = `mf-copy-${crypto.randomUUID()}`;
        copyRequestIds.current.add(id);
        await sendRecord({ id, type: "get_last_assistant_text" });
        return;
      }
      case "export": await sendRecordAndWait(args ? { type: "export_html", outputPath: args } : { type: "export_html" }); return;
      case "commands": {
        const discoveredCommands = await refreshCommands();
        const byName = new Map<string, CommandInfo>();
        BUILT_INS.forEach((command) => byName.set(command.name, command));
        discoveredCommands.forEach((command) => byName.set(command.name, command));
        const merged = [...byName.values()].sort((a, b) => commandSourceRank(a.source) - commandSourceRank(b.source) || a.name.localeCompare(b.name));
        append({ kind: "system", title: "Commands", text: commandListText(merged) });
        return;
      }
      case "state": await requestState(false); return;
      case "messages": await sendRecordAndWait({ type: "get_messages" }); return;
      case "abort": await interruptGeneration(); return;
      case "reload": append({ kind: "system", text: "Restarting Pi to reload extensions, skills, templates, settings and context files." }); await restartPi(); return;
      case "quit": await disconnect(); return;
      default:
        if (TUI_ONLY.has(name)) { append({ kind: "system", title: `/${name}`, text: `\`/${name}\` is implemented by Pi's terminal UI and has no direct RPC command yet.` }); return; }
        await submitPrompt(raw);
    }
  }

  async function retrieveQueuedMessages() {
    if (!connected || directBashRunningRef.current || inputBlockCountRef.current > 0) return;
    try {
      const response = await sendRecordAndWait({ type: "clear_queue" }, { silent: true });
      if (!response.success) throw new Error(String(response.error ?? "Pi could not clear queue."));
      const text = queuedTextFromClearQueue(response.data);
      setPiQueue({ steering: [], followUp: [] });
      if (text.length) composerDraftSetterRef.current((current) => mergeRestoredQueuedText(current, text));
    } catch (error) { append({ kind: "error", text: `Could not retrieve queued messages: ${String(error)}` }); }
  }

  const allCommands = useMemo(() => {
    const byName = new Map<string, CommandInfo>();
    BUILT_INS.forEach((command) => byName.set(command.name, command));
    commands.forEach((command) => byName.set(command.name, command));
    return [...byName.values()].sort((a, b) => {
      const sourceDiff = commandSourceRank(a.source) - commandSourceRank(b.source);
      return sourceDiff || a.name.localeCompare(b.name);
    });
  }, [commands]);

  const aboveEditorWidgets = useMemo(
    () => Object.values(extensionWidgets).filter((widget) => widget.placement === "aboveEditor"),
    [extensionWidgets],
  );
  const belowEditorWidgets = useMemo(
    () => Object.values(extensionWidgets).filter((widget) => widget.placement === "belowEditor"),
    [extensionWidgets],
  );

  const activeSession = useMemo(
    () => incognito ? null : sessions.find((session) => isRuntimeSession({ path: activeSessionPath, id: activeSessionId }, session)) ?? null,
    [sessions, activeSessionPath, activeSessionId, incognito],
  );

  const runtimeBusy = isStreaming || isBashRunning || inputBlocked || Boolean(extensionDialog);
  const pendingSessionTitle = pendingRuntimeTitle({
    connected, incognito, saved: Boolean(activeSession), busy: isStreaming || isBashRunning,
    name: activeSessionName, firstMessage: activeSession ? null : items.find(item => item.kind === "user")?.text,
  });
  const chatTitle = incognito ? "Incognito session" : activeSessionName || (activeSession ? sessionTitle(activeSession) : pendingSessionTitle ? truncate(pendingSessionTitle) : "New session");
  const browser = connected && !switchingFolder ? browsedConversation : null;
  const viewedDirectory = browser?.cwd ?? cwd;
  const viewedSession = browser?.session ?? null;
  const displayedSessions = browser?.sessions ?? sessions;
  const displayedPath = browser ? viewedSession?.path ?? null : activeSession?.path ?? activeSessionPath;

  const contextUsage = sessionStats?.contextUsage;
  const resolvedContextUsage = resolveContextUsage(contextUsage, currentModel?.contextWindow, postCompactionContextEstimate);
  const contextUsed = resolvedContextUsage.tokens;
  const contextLimit = resolvedContextUsage.contextWindow;
  const contextPercent = resolvedContextUsage.percent;
  const contextUsedForMath = contextUsed ?? 0;
  const inputTokens = sessionStats?.tokens?.input ?? 0;
  const cacheReadTokens = sessionStats?.tokens?.cacheRead ?? 0;
  const cacheEligibleInputTokens = inputTokens + cacheReadTokens;
  const cacheHitPercent = cacheEligibleInputTokens > 0
    ? (cacheReadTokens / cacheEligibleInputTokens) * 100
    : 0;
  const systemPromptTokens = Math.min(contextUsedForMath, contextBreakdown?.systemPromptTokens ?? 0);
  const toolDefinitionTokens = Math.min(
    Math.max(0, contextUsedForMath - systemPromptTokens),
    contextBreakdown?.toolDefinitionTokens ?? 0,
  );
  const messageTokens = Math.max(0, contextUsedForMath - systemPromptTokens - toolDefinitionTokens);
  const averageTps = useMemo(() => averageConversationTps(items), [items]);
  const contextDetails = useMemo<ContextUsageDetails>(() => ({
    averageTps,
    inputTokens,
    outputTokens: sessionStats?.tokens?.output ?? 0,
    cachedTokens: cacheReadTokens,
    cacheHitPercent,
    costUsd: validSessionCost(sessionStats?.cost),
    usedTokens: contextUsed,
    contextLimit,
    contextPercent,
    estimated: resolvedContextUsage.estimated,
    systemPromptTokens,
    toolDefinitionTokens,
    messageTokens,
    breakdownEstimated: contextBreakdown?.approximate ?? false,
  }), [
    averageTps,
    cacheHitPercent,
    cacheReadTokens,
    contextBreakdown?.approximate,
    contextLimit,
    contextPercent,
    contextUsed,
    inputTokens,
    messageTokens,
    resolvedContextUsage.estimated,
    sessionStats?.tokens?.output,
    sessionStats?.cost,
    systemPromptTokens,
    toolDefinitionTokens,
  ]);

  const activityDisplaySettings = useMemo(() => ({
    timelineMode,
    preferToolDescriptions,
    autoExpandThinking: timelineMode !== "compact" && autoExpandThinking,
    autoExpandTools: timelineMode !== "compact" && autoExpandTools,
  }), [autoExpandThinking, autoExpandTools, timelineMode, preferToolDescriptions]);
  const activeBackgroundUrl = selectActiveBackgroundUrl(
    backgroundImagesEnabled,
    resolvedTheme,
    Object.fromEntries(Object.entries(customBackgrounds).map(([theme, value]) => [theme, value?.url])) as Partial<Record<BackgroundTheme, string>>,
    DEFAULT_BACKGROUND_IMAGE_URLS,
  );
  const activeCustomBackground = backgroundImagesEnabled ? customBackgrounds[resolvedTheme] : undefined;
  const animatedBackground = activeCustomBackground?.kind === "gif" || activeCustomBackground?.kind === "video"
    ? activeCustomBackground : undefined;
  const sizing = backgroundSizing(backgroundFit);
  const appStyle = {
    "--mf-wallpaper-object-fit": sizing.objectFit,
    "--mf-wallpaper-background-size": sizing.backgroundSize,
    "--mf-wallpaper-position": backgroundPosition(backgroundHorizontalAlignment, backgroundVerticalAlignment),
    "--session-sidebar-width": `${sidebarWidth}px`,
    "--app-background-image": activeBackgroundUrl && !animatedBackground ? `url(${JSON.stringify(activeBackgroundUrl)})` : "none",
    "--mf-wallpaper-overlay-opacity": String(wallpaperOverlayPercent / 100),
    "--mf-surface-blur": `${surfaceBlur}px`,
  } as CSSProperties;

  // Never decode a movie or GIF in the blurred startup screen. After startup,
  // changing wallpaper must not unmount the running chat or settings.
  const loadingBackgroundUrl = animatedBackground ? DEFAULT_BACKGROUND_IMAGE_URLS[resolvedTheme] : activeBackgroundUrl ?? null;
  const loadingVisualReady = loadingVisualReadyUrl === loadingBackgroundUrl;
  useEffect(() => {
    if (!appInitializing && backgroundsHydrated && loadingVisualReady) setStartupVisualComplete(true);
  }, [appInitializing, backgroundsHydrated, loadingVisualReady]);

  if (!startupVisualComplete && (appInitializing || !backgroundsHydrated || !loadingVisualReady)) {
    return (
      <LoadingScreen
        backgroundUrl={loadingBackgroundUrl}
        theme={resolvedTheme}
        onVisualReady={setLoadingVisualReadyUrl}
      />
    );
  }

  return (
    <main className={`app-shell is-connected ${backgroundImagesEnabled ? "background-enabled" : "background-disabled"}${animatedBackground ? " has-animated-wallpaper" : ""}${surfaceBlur > 0 ? " surface-blur-enabled" : ""}`} style={appStyle}>
      {animatedBackground && wallpaperOverlayPercent > 0 && (animatedBackground.kind === "gif" || animatedBackground.kind === "video") && (
        <AnimatedWallpaper key={animatedBackground.url} url={animatedBackground.url} kind={animatedBackground.kind}
          fallbackUrl={DEFAULT_BACKGROUND_IMAGE_URLS[resolvedTheme]} speed={backgroundPlaybackSpeed} pauseInactive={backgroundPauseInactive}
          audioEnabled={backgroundAudioEnabled} volume={backgroundVolume} />
      )}
      <WindowControls />
      <>
          <div
            className={`workspace ${switchingFolder ? "is-switching-folder" : ""} ${sidebarVisible ? "sidebar-visible" : "sidebar-hidden"} ${settingsOpen ? "settings-covered" : ""}`}
            aria-hidden={settingsOpen}
          >
          {sidebarVisible && <aside className="session-sidebar" ref={sessionSidebarRef}>
            <div className="sidebar-titlebar" data-tauri-drag-region>
              <div className="sidebar-brand">
                <button className="icon-button sidebar-toggle" type="button" onClick={() => setSidebarVisible(false)} title="Hide sidebar" aria-label="Hide sidebar">
                  <Menu size={16} />
                </button>
                <strong className="molten-forge-title">Molten Forge</strong>
              </div>
              <div className="sidebar-title-actions">
                <button className="icon-button" type="button" onClick={() => setSettingsOpen(true)} title="Settings" aria-label="Settings">
                  <Settings size={16} />
                </button>
                <button className="icon-button" type="button" onClick={() => void startNewSession()} disabled={!connected || runtimeBusy || Boolean(browser)} title="New session" aria-label="New session">
                  <PlusIcon />
                </button>
              </div>
            </div>

            <div className="sidebar-section-heading project-section-heading">
              <span>Projects</span>
              <div className="project-header-actions">
                <button className="icon-button tiny" type="button" onClick={() => void chooseFolder()} disabled={runtimeBusy || Boolean(browser)} title="Open folder…" aria-label="Open folder">
                  <FolderIcon size={15} />
                </button>
                <button className="icon-button tiny" type="button" onClick={() => { if (browser?.sessions) { void browseProject(browser.cwd); } else if (connected) { setSessionsLoading(true); void refreshSessions().then(() => discoverProjects()); } else { void discoverProjects(); } }} title="Refresh projects and sessions" aria-label="Refresh projects and sessions">
                  <RefreshIcon />
                </button>
              </div>
            </div>

            <ProjectSessionSidebar
              cwd={connected || switchingFolder ? viewedDirectory : ""}
              recentProjects={recentProjects}
              projects={discoveredProjects}
              sessions={displayedSessions}
              runtimeProject={connected ? cwd : ""}
              workingSessionPath={runtimeBusy && !loadingSessionPath ? activeSession?.path ?? activeSessionPath : null}
              loadingSessionPath={loadingSessionPath}
              pendingRuntimeTitle={pendingSessionTitle}
              runtimeBusy={runtimeBusy}
              viewingRuntime={!browser}
              onReturnToRuntime={() => setConversationBrowser(null)}
              viewMode={sessionView}
              incognito={connected && incognito && projectKeyForSidebar(viewedDirectory) === projectKeyForSidebar(cwd)}
              onNewIncognito={project => { void switchToProject(project, undefined, true, true); }}
              onCloseIncognito={() => { void switchToProject(cwd); }}
              onRenameSession={incognito || browser ? undefined : (session, name) => { void renameSidebarSession(session, name); }}
              onRevealSession={(session) => { void invoke("open_resource_folder", { path: session.path }).catch(error => setExtensionNotice({ id: crypto.randomUUID(), kind: "error", message: `Could not open file location: ${String(error)}` })); }}
              onDeleteSession={(session) => { void deleteSidebarSession(session); }}
              sessionsLoading={browser?.sessions ? browser.loading : sessionsLoading}
              sessionsError={browser?.sessions ? Boolean(browser.error) : sessionsError}
              missingProjectPath={missingProjectPath}
              activeSessionPath={displayedPath}
              disabled={switchingFolder}
              newSessionBusy={runtimeBusy || Boolean(browser)}
              onOpenSession={(session) => void openSession(session)}
              onActivateProject={(project) => void selectProject(project)}
              onNewSessionInProject={(project) => void newSessionInProject(project)}
              onOpenInExplorer={(project) => { void invoke("open_project_in_explorer", { path: project }).catch((error) => setExtensionNotice({ id: crypto.randomUUID(), kind: "error", message: `Could not open Explorer: ${String(error)}` })); }}
            />

            <div className="sidebar-footer">
              <span className={`dot ${connected ? "online" : ""}`} />
              <span className="sidebar-pi-version" title={connected ? (piVersion ?? "Pi") : undefined}>{connected ? (piVersion ?? "Pi") : connecting || switchingFolder ? "Connecting…" : "No project open"}</span>
              {connected && <button className="sidebar-pi-reload" type="button" disabled={runtimeBusy || connecting || switchingFolder} title="Reload Pi" aria-label="Reload Pi" onClick={() => void restartPi().catch(error => setExtensionNotice({ id: crypto.randomUUID(), kind: "error", message: `Could not reload Pi: ${String(error)}` }))}><RefreshCw size={15} aria-hidden="true" /></button>}
              {connected && <button type="button" disabled={inputBlocked || connecting || switchingFolder} onClick={() => void disconnect()}>Disconnect</button>}
            </div>
            <div
              className={`sidebar-width-resizer ${sidebarResizeMarker.visible || sidebarResizingRef.current ? "visible" : ""}`}
              style={{ "--resize-y": `${sidebarResizeMarker.y}px` } as CSSProperties}
              onPointerEnter={(event) => updateSidebarResizeMarker(event.clientY)}
              onPointerMove={(event) => updateSidebarResizeMarker(event.clientY)}
              onPointerLeave={() => {
                if (!sidebarResizingRef.current) setSidebarResizeMarker((current) => ({ ...current, visible: false }));
              }}
              onPointerDown={beginSidebarResize}
              aria-hidden="true"
            />
          </aside>}

          <section
            className={`chat-pane${browser ? " is-browsing-conversation" : ""}`}
            ref={chatPaneRef}
            style={{
              "--chat-width": `${chatWidth}px`,
            } as CSSProperties}
          >
            <header className="chat-header" data-tauri-drag-region>
              <div className="chat-heading">
                {!sidebarVisible && (
                  <button className="icon-button chat-sidebar-toggle" type="button" onClick={() => setSidebarVisible(true)} title="Show sidebar" aria-label="Show sidebar">
                    <Menu size={16} />
                  </button>
                )}
                {browser ? <strong title={viewedSession ? sessionTitle(viewedSession) : viewedDirectory}>{viewedSession ? sessionTitle(viewedSession) : "Saved conversations"}</strong> : connected ? <SessionHeaderName key={activeSessionPath ?? (incognito ? "incognito" : "new")} title={chatTitle} disabled={incognito || isStreaming || isBashRunning || inputBlocked || switchingFolder} onRename={name => { void renameCurrentSession(name); }} /> : <strong>Molten Forge</strong>}
              </div>
              {connected && <div className="chat-header-actions">
                <SpeechHeaderActions chatId={!browser && !incognito ? activeSessionId ?? activeSessionPath : null} />
                {!browser && <ContextUsagePopover
                  variant="header"
                  details={contextDetails}
                  onOpen={refreshContextUsage}
                />}
              </div>}
            </header>

            <div className="chat-width-guides" ref={chatWidthGuidesRef} aria-hidden="true">
              {(["left", "right"] as const).map((side) => (
                <div
                  key={side}
                  className={`chat-width-resizer ${side} ${activeChatResizeSideRef.current === side ? "dragging" : ""} ${chatResizeMarker.visible ? "visible" : ""}`}
                  style={{ "--resize-y": `${chatResizeMarker.y}px` } as CSSProperties}
                  onPointerEnter={(event) => handleChatResizeHover(side, event)}
                  onPointerMove={(event) => handleChatResizeHover(side, event)}
                  onPointerLeave={() => handleChatResizeLeave(side)}
                  onPointerDown={(event) => beginChatWidthResize(side, event)}
                  onWheel={handleChatResizeWheel}
                />
              ))}
            </div>

            {connected ? <div inert={Boolean(browser)} className={`transcript-frame live-transcript-frame${items.length === 0 ? historyLoading ? " transcript-frame-history-loading" : " transcript-frame-empty" : ""}`}>
              <WorkingDirectoryContext.Provider value={cwd}>
              <ActivityDisplaySettingsContext.Provider value={activityDisplaySettings}>
                <MessageActionsContext.Provider value={{
                  incognito,
                  canFork: !browser && !incognito && !isStreaming && !isBashRunning && !inputBlocked && !historyLoading,
                  canRegenerate: !browser && !incognito && !isStreaming && !isBashRunning && !inputBlocked && !historyLoading && commands.some(command => command.name === TREE_NAVIGATION_COMMAND && command.source === "extension"),
                  branchNavigation,
                  onNavigateBranch: (entryId) => { void switchResponseBranch(entryId); },
                  onRegenerate: () => { void regenerateLastResponse(); },
                  canForkAssistant: !incognito && commands.some((command) => command.name === ASSISTANT_FORK_COMMAND && command.source === "extension"),
                  onFork: (item) => {
                    const assistant = item.kind === "assistant";
                    if (!assistant && item.kind !== "user") return;
                    const prompt = assistant
                      ? "Fork this session immediately after the selected assistant response? The original session will be preserved."
                      : "Fork this session from the selected user message? Pi will create a new session, preserving the original.";
                    if (!window.confirm(prompt)) return;
                    const task = assistant ? forkFromAssistant(item) : forkSession(item);
                    void task.catch((error) => append({ kind: "error", text: `Could not fork: ${String(error)}` }));
                  },
                }}>
                <TranscriptView
                  key={activeSessionPath ?? (incognito ? "__incognito__" : "__new-session__")}
                  items={visibleTranscriptItems}
                  timelineMode={timelineMode}
                  historyLoading={historyLoading}
                  piVersion={piVersion}
                  piRelease={piRelease}
                  commands={commands}
                  isStreaming={isStreaming}
                  activeRunFirstUserId={activeRunFirstUserId} activeRunId={activeRunId}
                  generationStatus={generationStatus}
                  followLatest={autoScrollEnabled}
                  disableVirtualizerScrollCorrection={autoScrollEnabled || isStreaming || visualFlushSettling || Boolean(reloadViewport)}
                  foregroundRefreshToken={foregroundRefreshToken}
                  restoreViewport={!incognito && reloadViewportApplies(reloadViewport, cwd, activeSessionPath) && !reloadViewport?.atBottom ? reloadViewport : null}
                  onRestoreScroll={finishReloadViewportRestore}
                  onSearchNavigate={beginSearchNavigation}
                  searchEnabled={!browser && !settingsOpen && !historyLoading && !extensionDialog}
                  transcriptRef={transcriptRef}
                  transcriptContentRef={transcriptContentRef}
                  onScroll={handleTranscriptScroll}
                  onWheel={handleTranscriptWheel}
                  onPointerDown={handleTranscriptPointerDown}
                />
                </MessageActionsContext.Provider>
              </ActivityDisplaySettingsContext.Provider>
              </WorkingDirectoryContext.Provider>
            </div> : (
              <section className="no-project-state">
                <div className="no-project-card">
                  <FolderIcon size={30} />
                  <h2>No project open</h2>
                  <p>Choose an existing project on the left, or open another folder to begin.</p>
                  <button type="button" className="primary" onClick={() => void chooseFolder()} disabled={connecting || switchingFolder}>
                    <FolderIcon size={17} /> Open Folder
                  </button>
                  {startupError && <p className="no-project-error" role="alert">{startupError}</p>}
                </div>
              </section>
            )}

            {connected && <div className="composer-dock" inert={Boolean(browser)}>
              <footer className="composer-wrap" ref={composerWrapRef}>
              {Object.keys(status).length > 0 && (
                <div className="extension-status" aria-label="Extension status">
                  {Object.entries(status).map(([key, value]) => <span key={key} title={key}>{value}</span>)}
                </div>
              )}

              {aboveEditorWidgets.length > 0 && (
                <div className="extension-widgets above-editor" aria-live="polite">
                  {aboveEditorWidgets.map((widget) => (
                    <div className="extension-widget" key={widget.key} data-widget-key={widget.key}>
                      {widget.lines.map((line, index) => <div key={`${widget.key}:${index}`}>{line || " "}</div>)}
                    </div>
                  ))}
                </div>
              )}

              <MessageQueue queue={piQueue} onRetrieve={() => void retrieveQueuedMessages()} />
              {/* The actual composer surface is the arrow's containing block.
                  Pi's queue/widgets may hydrate after reload without changing
                  this relationship or shrinking the editor. */}
              <div className="composer-surface-slot">
                {showScrollToBottomButton && !historyLoading && items.length > 0 && (
                  <div className="scroll-to-bottom-anchor">
                    <button
                      className="scroll-to-bottom-button"
                      type="button"
                      onClick={jumpToChatBottom}
                      title="Scroll to bottom"
                      aria-label="Scroll to bottom"
                    >
                      <ChevronDown size={17} aria-hidden="true" />
                    </button>
                  </div>
                )}
                {extensionDialog && <ExtensionPromptPanel key={extensionDialog.id} prompt={extensionDialog}
                  active={!browser && !settingsOpen} onAnswer={(id, answer) => void replyToExtensionPrompt(id, answer)}
                  onStop={isStreaming || isBashRunning ? () => void (isBashRunning ? abortDirectBash() : interruptGeneration()) : undefined} />}
                <Composer
                  key={incognito ? "private" : "normal"}
                  incognito={incognito}
                  readerOnly={Boolean(browser)}
                  commands={allCommands}
                  connected={connected}
                  isStreaming={isStreaming}
                  isBashRunning={isBashRunning}
                  inputBlocked={inputBlocked || Boolean(browser) || Boolean(extensionDialog)}
                  waitingForExtensionInput={Boolean(extensionDialog)}
                  typographyKey={`${appFontFamily}:${appFontSizes[appFontFamily]}:${appLetterSpacing[appFontFamily]}`}
                  draftSetterRef={composerDraftSetterRef}
                  workingDirectory={cwd}
                  sessionPath={activeSessionPath}
                  onSubmitRaw={submitRaw}
                  onAbort={async () => { await interruptGeneration(); }}
                  onAbortBash={abortDirectBash}
                  onComposerResize={preserveViewportOnComposerResize}
                  modelSelection={
                    <ModelSwitcher
                      models={models}
                      currentModel={currentModel}
                      connected={connected}
                      onRefreshModels={refreshAvailableModels}
                      onSelectModel={selectModelFromPicker}
                    />
                  }
                  thinkingSelection={connected && thinkingOptions && thinkingOptions.modelKey === thinkingModelKey ? (
                    <ThinkingLevelSelect levels={thinkingOptions.levels} value={currentThinking}
                      disabled={isStreaming || isBashRunning || inputBlocked || historyLoading}
                      onChange={(level) => { void selectThinkingFromPicker(level); }} />
                  ) : null}
                  contextControl={contextLimit > 0 ? (
                    <ContextUsagePopover
                      variant="ring"
                      details={contextDetails}
                      onOpen={refreshContextUsage}
                    />
                  ) : null}
                />
              </div>

              {belowEditorWidgets.length > 0 && (
                <div className="extension-widgets below-editor" aria-live="polite">
                  {belowEditorWidgets.map((widget) => (
                    <div className="extension-widget" key={widget.key} data-widget-key={widget.key}>
                      {widget.lines.map((line, index) => <div key={`${widget.key}:${index}`}>{line || " "}</div>)}
                    </div>
                  ))}
                </div>
              )}
              </footer>
            </div>}
            {browser && <SavedConversationPreview
              key={`${browser.cwd}:${viewedSession?.path ?? ""}`}
              directory={browser.cwd} session={viewedSession} projectLoading={browser.loading} projectError={browser.error}
              activitySettings={activityDisplaySettings} piVersion={piVersion} searchEnabled={!settingsOpen && !extensionDialog}
              runtimeBusy={runtimeBusy} runtimeTitle={chatTitle}
              onReturn={() => setConversationBrowser(null)}
              onActivate={() => { if (viewedSession && !runtimeBusyForNavigation()) void openSession(viewedSession, browser.cwd); }}
            />}
          </section>
          </div>

          {settingsOpen && (
          <SettingsView
            activeSection={settingsSection}
            runtimeKey={`${cwd}:${activeSessionId ?? ""}:${currentModel?.provider ?? ""}/${currentModel?.id ?? ""}`}
            loadSystemPrompt={loadSystemPrompt}
            loadModels={loadSettingsModels}
            promptUnavailable={!connected ? "Open a project to inspect its system prompt." : runtimeBusy || connecting || switchingFolder ? "System prompt inspection is available when Pi is idle." : null}
            modelsUnavailable={!connected || connecting || switchingFolder ? "Open a project to inspect available models." : null}
            currentModel={currentModel}
            cwd={connected ? cwd : ""}
            commands={commands}
            transcriptItems={items}
            onReloadSkills={async () => { if (connected) await restartPi(); }}
            reloadDisabled={isStreaming || isBashRunning || inputBlocked}
            sidebarWidth={sidebarWidth}
            contentWidth={chatWidth}
            resolvedTheme={resolvedTheme}
            themePreference={themePreference}
            appFontFamily={appFontFamily}
            letterSpacing={appLetterSpacing[appFontFamily]}
            fontSize={appFontSizes[appFontFamily]}
            uiScale={uiScale}
            uiScaleError={uiScaleError}
            autoExpandThinking={autoExpandThinking}
            timelineMode={timelineMode}
            sessionView={sessionView}
            onSessionViewChange={setSessionView}
            autoExpandTools={autoExpandTools}
            preferToolDescriptions={preferToolDescriptions}
            toolDescriptionsReloadDisabled={runtimeBusy || connecting || switchingFolder}
            onPreferToolDescriptionsChange={(value) => void changeToolDescriptions(value)}
            notifyWhenBackground={notifyWhenBackground}
            soundWhenBackground={soundWhenBackground}
            notificationError={notificationError}
            onNotifyWhenBackgroundChange={(value) => void changeBackgroundNotificationSetting(value)}
            onSoundWhenBackgroundChange={setSoundWhenBackground}
            backgroundImagesEnabled={backgroundImagesEnabled}
            surfaceBlur={surfaceBlur}
            onSurfaceBlurChange={setSurfaceBlur}
            wallpaperOverlayPercent={wallpaperOverlayPercent}
            onWallpaperOverlayPercentChange={setWallpaperOverlayPercent}
            backgroundPlaybackSpeed={backgroundPlaybackSpeed}
            onBackgroundPlaybackSpeedChange={setBackgroundPlaybackSpeed}
            backgroundFit={backgroundFit}
            onBackgroundFitChange={setBackgroundFit}
            backgroundHorizontalAlignment={backgroundHorizontalAlignment}
            onBackgroundHorizontalAlignmentChange={setBackgroundHorizontalAlignment}
            backgroundVerticalAlignment={backgroundVerticalAlignment}
            onBackgroundVerticalAlignmentChange={setBackgroundVerticalAlignment}
            backgroundAudioEnabled={backgroundAudioEnabled}
            onBackgroundAudioEnabledChange={setBackgroundAudioEnabled}
            backgroundVolume={backgroundVolume}
            onBackgroundVolumeChange={setBackgroundVolume}
            backgroundPauseInactive={backgroundPauseInactive}
            onBackgroundPauseInactiveChange={setBackgroundPauseInactive}
            customBackgrounds={customBackgrounds}
            backgroundPickerTheme={backgroundPickerTheme}
            backgroundError={backgroundError}
            onSectionChange={setSettingsSection}
            onBackToChat={() => setSettingsOpen(false)}
            onThemePreferenceChange={setThemePreference}
            onAppFontFamilyChange={(font) => preserveChatViewportThroughSettingsChange(() => setAppFontFamily(font))}
            onFontSizeChange={(value) => preserveChatViewportThroughSettingsChange(() => setAppFontSizes(current => ({ ...current, [appFontFamily]: normalizeFontSize(value) })))}
            onUiScaleChange={(value) => preserveChatViewportThroughSettingsChange(() => setUiScale(normalizeUiScale(value)))}
            onLetterSpacingChange={(value) => preserveChatViewportThroughSettingsChange(() => setAppLetterSpacing(current => ({ ...current, [appFontFamily]: normalizeLetterSpacing(value) })))}
            onAutoExpandThinkingChange={(value) => preserveChatViewportThroughSettingsChange(() => setAutoExpandThinking(value))}
            onAutoExpandToolsChange={(value) => preserveChatViewportThroughSettingsChange(() => setAutoExpandTools(value))}
            onTimelineModeChange={(value) => preserveChatViewportThroughSettingsChange(() => setTimelineMode(value))}
            onBackgroundImagesEnabledChange={setBackgroundImagesEnabled}
            onChooseBackgroundImage={chooseBackgroundImage}
            onClearBackgroundImage={(theme) => void clearBackgroundImage(theme)}
          />
          )}
      </>

      {extensionNotice && (
        <div className={`extension-notice ${extensionNotice.kind}`} role={extensionNotice.kind === "error" ? "alert" : "status"}>
          {extensionNotice.message}
        </div>
      )}

      <input
        ref={backgroundInputRef}
        className="background-file-input"
        type="file"
        accept={backgroundImageAcceptValue()}
        onChange={(event) => void handleBackgroundFileChange(event)}
        tabIndex={-1}
        aria-hidden="true"
      />

      {!connected && extensionDialog && <div className="extension-prompt-startup">
        <ExtensionPromptPanel key={extensionDialog.id} prompt={extensionDialog} active={!settingsOpen}
          onAnswer={(id, answer) => void replyToExtensionPrompt(id, answer)} />
      </div>}
    </main>
  );
}

const HUGE_MARKDOWN_THRESHOLD = 80_000;
const VIRTUAL_MARKDOWN_BLOCK_MAX_CHARS = 6_000;
const VIRTUAL_MARKDOWN_BUILD_BUDGET_MS = 6;
const VIRTUAL_MARKDOWN_OVERSCAN_PX = 900;
const VIRTUAL_MARKDOWN_FENCE_PATTERN = /^ {0,3}(```+|~~~+)\s*([^`~\s]*)?/;

type VirtualMarkdownBlock = {
  id: string;
  index: number;
  start: number;
  end: number;
  kind: "markdown" | "code";
  estimatedHeight: number;
};

const virtualMarkdownBlockCache = new Map<string, { contentKey: string; blocks: VirtualMarkdownBlock[] }>();

function hashShortString(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function getCheapContentKey(content: string) {
  return `${content.length}:${hashShortString(content.slice(0, 512))}:${hashShortString(content.slice(-512))}`;
}

function estimateVirtualMarkdownBlockHeight(contentLength: number, kind: "markdown" | "code") {
  const lineHeight = kind === "code" ? 20 : 24;
  const charsPerLine = kind === "code" ? 96 : 88;
  return Math.max(32, Math.ceil(contentLength / charsPerLine) * lineHeight + 18);
}

function findScrollParent(element: HTMLElement | null): HTMLElement | Window {
  let current = element?.parentElement ?? null;
  while (current) {
    const overflowY = window.getComputedStyle(current).overflowY;
    if (overflowY === "auto" || overflowY === "scroll") return current;
    current = current.parentElement;
  }
  return window;
}

function getScrollTop(scrollParent: HTMLElement | Window) {
  return scrollParent instanceof Window ? window.scrollY : scrollParent.scrollTop;
}

function getScrollClientHeight(scrollParent: HTMLElement | Window) {
  return scrollParent instanceof Window ? window.innerHeight : scrollParent.clientHeight;
}

function getElementOffsetInsideScrollParent(element: HTMLElement, scrollParent: HTMLElement | Window) {
  const elementRect = element.getBoundingClientRect();
  if (scrollParent instanceof Window) return elementRect.top + window.scrollY;
  const parentRect = scrollParent.getBoundingClientRect();
  return elementRect.top - parentRect.top + scrollParent.scrollTop;
}

function createVirtualMarkdownBlocksBuilder(
  content: string,
  onBatch: (blocks: VirtualMarkdownBlock[]) => void,
  onComplete: (blocks: VirtualMarkdownBlock[]) => void,
) {
  const blocks: VirtualMarkdownBlock[] = [];
  let offset = 0;
  let blockStart = 0;
  let inFence = false;
  let fenceChar = "`";
  let fenceLength = 3;

  const createBlock = (start: number, end: number, kind: "markdown" | "code") => {
    if (end <= start) return;
    blocks.push({
      id: `${start}:${end}:${kind}`,
      index: blocks.length,
      start,
      end,
      kind,
      estimatedHeight: estimateVirtualMarkdownBlockHeight(end - start, kind),
    });
  };

  const closesFence = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith(fenceChar.repeat(fenceLength))) return false;
    return trimmed.slice(fenceLength).trim().length === 0;
  };

  return function runBatch() {
    const startedAt = performance.now();
    while (offset < content.length) {
      const nextNewline = content.indexOf("\n", offset);
      const lineEnd = nextNewline === -1 ? content.length : nextNewline + 1;
      const line = content.slice(offset, lineEnd);
      const trimmed = line.trim();
      const fenceMatch = line.match(VIRTUAL_MARKDOWN_FENCE_PATTERN);

      if (!inFence && fenceMatch) {
        if (offset > blockStart) {
          createBlock(blockStart, offset, "markdown");
          blockStart = offset;
        }
        inFence = true;
        fenceChar = fenceMatch[1][0];
        fenceLength = fenceMatch[1].length;
      }

      offset = lineEnd;

      if (inFence) {
        if (closesFence(line) && offset > blockStart + line.length) {
          createBlock(blockStart, offset, "code");
          blockStart = offset;
          inFence = false;
        }
      } else if ((trimmed.length === 0 && offset > blockStart) || offset - blockStart >= VIRTUAL_MARKDOWN_BLOCK_MAX_CHARS) {
        createBlock(blockStart, offset, "markdown");
        blockStart = offset;
      }

      if (performance.now() - startedAt >= VIRTUAL_MARKDOWN_BUILD_BUDGET_MS) {
        onBatch([...blocks]);
        return false;
      }
    }

    if (blockStart < content.length) createBlock(blockStart, content.length, inFence ? "code" : "markdown");
    onBatch([...blocks]);
    onComplete(blocks);
    return true;
  };
}

const VirtualMarkdownMeasuredBlock = memo(function VirtualMarkdownMeasuredBlock({
  block,
  content,
  onMeasuredHeight,
}: {
  block: VirtualMarkdownBlock;
  content: string;
  onMeasuredHeight: (blockId: string, height: number) => void;
}) {
  const elementRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const element = elementRef.current;
    if (!element) return;

    const measure = () => {
      const height = Math.ceil(element.getBoundingClientRect().height);
      if (Number.isFinite(height) && height > 0) onMeasuredHeight(block.id, height);
    };

    // CodeMirror mounts/updates in layout effects and may perform an additional
    // internal measurement after attachment. Observe the real rendered block
    // rather than relying on the callback-ref measurement that ran before the
    // editor existed. This keeps both Markdown virtualization layers on the
    // same geometry as the DOM.
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [block.id, content, onMeasuredHeight]);

  return (
    <div
      ref={elementRef}
      className="virtual-markdown-block"
    >
      <MarkdownRenderer content={content} />
    </div>
  );
});

function VirtualizedMarkdown({ content, messageId }: { content: string; messageId: string }) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const contentKey = useMemo(() => getCheapContentKey(content), [content]);
  const cached = virtualMarkdownBlockCache.get(messageId);
  const cachedBlocks = cached?.contentKey === contentKey ? cached.blocks : null;
  const [blocks, setBlocks] = useState<VirtualMarkdownBlock[]>(() => cachedBlocks ?? []);
  const [measuredHeights, setMeasuredHeights] = useState<Record<string, number>>({});
  const [viewport, setViewport] = useState({ top: 0, bottom: 0 });

  useEffect(() => {
    // Keep heights for unchanged block IDs. Clearing after child layout effects
    // discards fresh measurements, and unchanged ResizeObserver sizes may never
    // be delivered again. Changed blocks measure on content changes.
    const existing = virtualMarkdownBlockCache.get(messageId);
    if (existing?.contentKey === contentKey) {
      setBlocks(existing.blocks);
      return;
    }

    let cancelled = false;
    let timer: number | null = null;
    setBlocks([]);
    const runBatch = createVirtualMarkdownBlocksBuilder(
      content,
      (next) => { if (!cancelled) setBlocks(next); },
      (finalBlocks) => {
        if (!cancelled) virtualMarkdownBlockCache.set(messageId, { contentKey, blocks: finalBlocks });
      },
    );
    const schedule = () => {
      timer = window.setTimeout(() => {
        timer = null;
        if (!cancelled && !runBatch()) schedule();
      }, 0);
    };
    schedule();
    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [content, contentKey, messageId]);

  const offsets = useMemo(() => {
    const next = [0];
    for (const block of blocks) next.push(next[next.length - 1] + (measuredHeights[block.id] ?? block.estimatedHeight));
    return next;
  }, [blocks, measuredHeights]);
  const totalHeight = offsets[offsets.length - 1] ?? 0;

  const updateViewport = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const scrollParent = findScrollParent(root);
    const localTop = getScrollTop(scrollParent) - getElementOffsetInsideScrollParent(root, scrollParent);
    const clientHeight = getScrollClientHeight(scrollParent);
    const next = {
      top: Math.max(0, localTop - VIRTUAL_MARKDOWN_OVERSCAN_PX),
      bottom: Math.min(Math.max(totalHeight, clientHeight), localTop + clientHeight + VIRTUAL_MARKDOWN_OVERSCAN_PX),
    };
    setViewport(current => current.top === next.top && current.bottom === next.bottom ? current : next);
  }, [totalHeight]);

  useLayoutEffect(() => updateViewport(), [updateViewport]);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const scrollParent = findScrollParent(root);
    let frame: number | null = null;
    const schedule = () => {
      if (frame !== null) return;
      frame = requestAnimationFrame(() => { frame = null; updateViewport(); });
    };
    const resizeObserver = new ResizeObserver(schedule);
    resizeObserver.observe(root);
    // A preceding turn can move this root without changing its own height.
    // Observe the enclosing turn/list as well as the actual scroll viewport.
    const turn = root.closest(".virtual-transcript-row");
    const list = root.closest(".virtual-transcript-list");
    if (turn) resizeObserver.observe(turn);
    if (list) resizeObserver.observe(list);
    if (scrollParent instanceof Window) {
      window.addEventListener("scroll", schedule, { passive: true });
      window.addEventListener("resize", schedule);
    } else {
      resizeObserver.observe(scrollParent);
      scrollParent.addEventListener("scroll", schedule, { passive: true });
    }
    return () => {
      resizeObserver.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
      if (scrollParent instanceof Window) {
        window.removeEventListener("scroll", schedule);
        window.removeEventListener("resize", schedule);
      } else {
        scrollParent.removeEventListener("scroll", schedule);
      }
    };
  }, [updateViewport]);

  const updateMeasuredBlockHeight = useCallback((blockId: string, height: number) => {
    setMeasuredHeights((current) =>
      Math.abs((current[blockId] ?? 0) - height) < 2
        ? current
        : { ...current, [blockId]: height },
    );
  }, []);

  if (blocks.length === 0) return <div className="markdown-virtualizing">Rendering…</div>;
  const startIndex = Math.max(0, findBlockIndexForOffset(offsets, viewport.top));
  const endIndex = Math.min(blocks.length - 1, findBlockIndexForOffset(offsets, viewport.bottom));
  const visibleBlocks = endIndex < startIndex ? [] : blocks.slice(startIndex, endIndex + 1);

  const flowSpacing = markdownFlowSpacing(offsets, startIndex, visibleBlocks.length);
  return (
    <div ref={rootRef} className="virtual-markdown">
      {flowSpacing.before > 0 && <div aria-hidden="true" className="virtual-markdown-spacer" style={{ height: flowSpacing.before }} />}
      {visibleBlocks.map((block) => (
        <VirtualMarkdownMeasuredBlock
          key={block.id}
          block={block}
          content={content.slice(block.start, block.end)}
          onMeasuredHeight={updateMeasuredBlockHeight}
        />
      ))}
      {flowSpacing.after > 0 && <div aria-hidden="true" className="virtual-markdown-spacer" style={{ height: flowSpacing.after }} />}
    </div>
  );
}

function Markdown({ children, messageId, virtualizeAt = HUGE_MARKDOWN_THRESHOLD }: { children: string; messageId?: string; virtualizeAt?: number }) {
  const renderedMarkdown = useMemo(() => recoverFencedMarkdownTables(children), [children]);
  return (
    <div className="markdown-body">
      {messageId && renderedMarkdown.length >= virtualizeAt
        ? <VirtualizedMarkdown content={renderedMarkdown} messageId={messageId} />
        : <MarkdownRenderer content={renderedMarkdown} />}
    </div>
  );
}


function formatToolDisplayName(value: string) {
  return value ? value[0].toUpperCase() + value.slice(1) : "Tool";
}

function isFileMutationTool(title?: string) {
  return /^(edit|write)$/i.test(title ?? "");
}

function toolMutationPath(item: TranscriptItem) {
  if (!isFileMutationTool(item.title) || !item.toolArgs || typeof item.toolArgs !== "object" || !("path" in item.toolArgs)) return "";
  return String((item.toolArgs as Record<string, unknown>).path ?? "").trim();
}

function completedToolPreview(item: TranscriptItem, cwd: string) {
  const toolName = (item.title ?? "").trim().toLowerCase();
  const input = item.toolInput ?? item.text;
  const output = item.toolOutput ?? "";

  if (/^(read|read_file)$/.test(toolName)) {
    return readToolSummary({ args: item.toolArgs, output, state: item.state, cwd, details: item.toolResultDetails });
  }
  if (/^(edit|write)$/.test(toolName)) {
    return fileMutationToolSummary(item.toolArgs, cwd) || toolMutationPath(item);
  }
  if (/^(bash|shell|terminal|powershell|pwsh)$/.test(toolName)) {
    return terminalInputPreview(input, 200);
  }
  if (toolName === "compact" && output.trim()) {
    return leadingActivityPreview(output);
  }
  return leadingActivityPreview(input, {
    stripShellPrompt: true,
    skipStructuralOnly: true,
  });
}

function liveToolPreview(item: TranscriptItem, preferDescriptions: boolean) {
  const output = item.toolOutput ?? "";
  const useOutput = Boolean(item.toolExecutionStarted && output.trim());
  const description = displayedToolDescription(item, preferDescriptions);
  if (!useOutput && description) return description;
  const source = useOutput ? output : streamingToolInputText(item);
  return rollingActivityPreview(source, {
    stripShellPrompt: !useOutput,
    skipStructuralOnly: !useOutput,
  });
}

function LiveActivityPreview({ className, value }: { className: string; value: string }) {
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [clipped, setClipped] = useState(false);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const text = textRef.current;
    if (!root || !text) return;

    const measure = () => {
      const next = text.scrollWidth > root.clientWidth + 1;
      setClipped((current) => current === next ? current : next);
    };

    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [value]);

  return (
    <span
      ref={rootRef}
      className={`${className} activity-preview-live ${clipped ? "is-clipped" : ""}`.trim()}
      title={value}
    >
      <span ref={textRef} className="activity-preview-live-text">{value}</span>
    </span>
  );
}

const thinkingExpandedOverrideById = new Map<string, boolean>();
const toolExpandedOverrideById = new Map<string, boolean>();

function ThinkingTranscript({ item }: { item: TranscriptItem }) {
  const running = item.state === "running";
  const { autoExpandThinking } = useContext(ActivityDisplaySettingsContext);
  const [manualExpandedOverride, setManualExpandedOverride] = useState<boolean | undefined>(() =>
    thinkingExpandedOverrideById.get(item.id),
  );
  const expanded = useContext(SearchTargetContext) === item.id || resolveActivityExpanded(manualExpandedOverride, running, autoExpandThinking);
  const collapsed = !expanded;

  const displayText = normalizeThinkingContent(item.text);
  const thinkingContentRef = useRef<HTMLDivElement | null>(null);
  const firstPreviewLine = useMemo(() => leadingThinkingPreview(displayText), [displayText]);
  const latestPreviewLine = useMemo(() => rollingThinkingPreview(displayText), [displayText]);
  const latestPreviewLineRef = useRef(latestPreviewLine);
  latestPreviewLineRef.current = latestPreviewLine;
  const [sampledPreviewLine, setSampledPreviewLine] = useState(latestPreviewLine);

  useEffect(() => {
    if (running) return;
    setSampledPreviewLine(firstPreviewLine);
  }, [firstPreviewLine, running]);

  useEffect(() => {
    if (!running || !collapsed) return;
    setSampledPreviewLine(latestPreviewLineRef.current);
    const interval = window.setInterval(() => {
      setSampledPreviewLine((current) => nextSampledThinkingLine(current, latestPreviewLineRef.current));
    }, THINKING_PREVIEW_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [collapsed, running]);

  useLayoutEffect(() => {
    if (!running || !expanded) return;
    const content = thinkingContentRef.current;
    if (!content || content.scrollHeight <= content.clientHeight) return;

    // This is deliberately local to the nested Thinking scroller. It does not
    // touch the transcript scroll container or its reader/auto-follow state.
    content.scrollTop = content.scrollHeight;
  }, [displayText, expanded, running]);

  const preview = displayedThinkingPreview({
    running,
    firstLine: firstPreviewLine,
    sampledLastLine: sampledPreviewLine,
  });
  return (
    <article className={`thinking ${item.state ?? "done"}`} data-message-id={item.id}>
      <button
        className="activity-header thinking-header"
        type="button"
        data-reader-layout-interaction="true"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          const next = !expanded;
          thinkingExpandedOverrideById.set(item.id, next);
          setManualExpandedOverride(next);
        }}
        aria-expanded={expanded}
      >
        <HoverSwapActivityIcon
          icon={Brain}
          hoverIcon={collapsed ? ChevronRight : ChevronDown}
        />
        <span className="activity-title">{item.title ?? "Thinking"}</span>
        {running && (
          <>
            <span className="activity-separator">·</span>
            <Loader2 className="activity-spinner-icon" aria-label="Thinking" />
          </>
        )}
        {collapsed && preview && (
          <>
            <span className="activity-separator">·</span>
            {running
              ? <LiveActivityPreview className="thinking-preview" value={preview} />
              : <span className="thinking-preview" title={preview}>{preview}</span>}
          </>
        )}
      </button>
      {expanded && <div className="thinking-content" ref={thinkingContentRef}><Markdown messageId={item.id}>{displayText || "…"}</Markdown></div>}
    </article>
  );
}

function RetryTranscript({ item }: { item: TranscriptItem }) {
  const running = item.state === "running";
  const title = useRetryCountdownLabel({ label: item.title ?? "Retrying", deadlineMs: running ? item.retryDeadlineMs : undefined, separator: " · " });
  const [manualExpanded, setManualExpanded] = useState(false);
  const expanded = useContext(SearchTargetContext) === item.id || manualExpanded;
  const preview = retryErrorPreview(item.text);
  return (
    <article className={`retry-activity ${item.state ?? "done"}`} data-message-id={item.id}>
      <button
        className="activity-header tool-header retry-header"
        type="button"
        data-reader-layout-interaction="true"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setManualExpanded(!expanded)}
        aria-expanded={expanded}
      >
        <HoverSwapActivityIcon
          icon={CircleAlert}
          hoverIcon={expanded ? ChevronDown : ChevronRight}
        />
        <span className="activity-title">Error</span>
        <span className="activity-separator">·</span>
        <span className="tool-preview retry-preview" title={preview}>{preview}</span>
        <span className="activity-separator">·</span>
        <span className="retry-status" title={title}>{title}</span>
      </button>
      {expanded && item.text && <div className="retry-error-text">{item.text}</div>}
    </article>
  );
}

function ToolTranscript({ item, compact = false }: { item: TranscriptItem; compact?: boolean }) {
  const terminalLike = /^(bash|shell|terminal|powershell|pwsh)/i.test(item.title ?? "");
  const running = item.state === "running";
  const fileMutation = isFileMutationTool(item.title);
  const compactIcon = !compact ? null
    : terminalLike ? Terminal
    : /^(read|read_file)$/i.test(item.title ?? "") ? BookOpen
    : /^(write|create)$/i.test(item.title ?? "") ? FilePlus2
    : /^(edit|patch|apply_patch)$/i.test(item.title ?? "") ? FilePenLine
    : Wrench;
  const { autoExpandTools, preferToolDescriptions } = useContext(ActivityDisplaySettingsContext);
  const cwd = useContext(WorkingDirectoryContext);
  const [manualExpandedOverride, setManualExpandedOverride] = useState<boolean | undefined>(() =>
    toolExpandedOverrideById.get(item.id),
  );
  const expanded = useContext(SearchTargetContext) === item.id || resolveActivityExpanded(manualExpandedOverride, running, autoExpandTools);
  const [showRawInput, setShowRawInput] = useState(false);

  useEffect(() => {
    if (item.toolDiff) setShowRawInput(false);
  }, [item.toolDiff]);

  const input = streamingToolInputText(item);
  const output = item.toolOutput ?? "";
  const compactionSummary = item.title?.toLowerCase() === "compact"
    ? compactionSummaryText(item.compactionSummary)
    : undefined;
  const completedPreview = useMemo(() => completedToolPreview(item, cwd), [cwd, item]);
  const readSummary = useMemo(() =>
    /^(read|read_file)$/i.test(item.title ?? "")
      ? readToolSummaryParts({ args: item.toolArgs, output, state: item.state, cwd, details: item.toolResultDetails })
      : null,
    [cwd, item.state, item.title, item.toolArgs, item.toolResultDetails, output],
  );
  const description = displayedToolDescription(item, preferToolDescriptions);
  const liveOutput = Boolean(running && item.toolExecutionStarted && output.trim());
  const showDescription = Boolean(description && (!liveOutput || expanded));
  const directShellCommand = item.runtimeRole === "user-shell" ? item.toolInput?.trim() : undefined;
  const latestLivePreview = useMemo(() => liveToolPreview(item, preferToolDescriptions), [item, preferToolDescriptions]);
  const latestLivePreviewRef = useRef(latestLivePreview);
  latestLivePreviewRef.current = latestLivePreview;
  const [sampledLivePreview, setSampledLivePreview] = useState(latestLivePreview);
  const inputScrollRef = useRef<HTMLPreElement | null>(null);
  const outputScrollRootRef = useRef<HTMLDivElement | null>(null);
  const mutationPath = fileMutationToolSummary(item.toolArgs, cwd) || toolMutationPath(item);
  const writtenContent = item.state === "done" && !item.toolDiff
    ? writeContentFromArgs(item.title ?? "", item.toolArgs)
    : undefined;
  const showDiffInput = fileMutation && item.state === "done" && !showRawInput && Boolean(item.toolDiff);
  const showWrittenContentInput = fileMutation && !showRawInput && Boolean(writtenContent);

  useEffect(() => {
    if (!running) {
      setSampledLivePreview(completedPreview);
      return;
    }
    if (expanded) return;

    setSampledLivePreview(latestLivePreviewRef.current);
    const interval = window.setInterval(() => {
      setSampledLivePreview((current) =>
        nextSampledThinkingLine(current, latestLivePreviewRef.current),
      );
    }, THINKING_PREVIEW_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [completedPreview, expanded, running]);

  useLayoutEffect(() => {
    if (!running || !expanded) return;

    const useOutput = Boolean(item.toolExecutionStarted && output.trim());
    if (useOutput) {
      const root = outputScrollRootRef.current;
      const target = root?.querySelector<HTMLElement>(".tool-text-viewer, pre");
      if (target && target.scrollHeight > target.clientHeight) {
        target.scrollTop = target.scrollHeight;
      }
      return;
    }

    const inputTarget = inputScrollRef.current;
    if (inputTarget && inputTarget.scrollHeight > inputTarget.clientHeight) {
      inputTarget.scrollTop = inputTarget.scrollHeight;
    }
  }, [expanded, input, item.toolExecutionStarted, output, running]);

  const preview = running ? sampledLivePreview : completedPreview;

  return (
    <article className={`tool ${item.state ?? "done"}`} data-message-id={item.id}>
      <button
        className="activity-header tool-header"
        type="button"
        data-reader-layout-interaction="true"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          const next = !expanded;
          toolExpandedOverrideById.set(item.id, next);
          setManualExpandedOverride(next);
        }}
        aria-expanded={expanded}
      >
        <HoverSwapActivityIcon
          icon={compactIcon ?? (terminalLike ? Terminal : Wrench)}
          hoverIcon={expanded ? ChevronDown : ChevronRight}
        />
        <span className="activity-title">{formatToolDisplayName(item.title ?? "tool")}</span>
        <span className="activity-separator">·</span>
        {running ? (
          <Loader2 className="activity-spinner-icon" aria-label="Running" />
        ) : (
          <span
            className={`tool-state ${item.state ?? "done"}`}
            title={item.state === "interrupted" ? "Interrupted" : undefined}
            aria-label={item.state === "interrupted" ? "Interrupted" : undefined}
          >
            {item.state === "error" || item.state === "interrupted"
              ? <X size={14} />
              : <Check size={14} />}
          </span>
        )}
        {directShellCommand && expanded && (<>
          <span className="activity-separator">·</span>
          <span className="tool-preview" title={directShellCommand}>{directShellCommand}</span>
        </>)}
        {showDescription && (
          <>
            <span className="activity-separator">·</span>
            <span className="tool-preview tool-description-preview" title={description}>{description}</span>
          </>
        )}
        {!showDescription && !running && !expanded && readSummary ? (
          <>
            <span className="activity-separator">·</span>
            <span className="tool-preview-path" title={readSummary.path}>{readSummary.path}</span>
            {readSummary.range && (
              <>
                <span className="activity-separator">·</span>
                <span className="tool-preview-range">{readSummary.range}</span>
              </>
            )}
          </>
        ) : !showDescription && shouldShowToolPreview(expanded, preview) ? (
          <>
            <span className="activity-separator">·</span>
            {running
              ? <LiveActivityPreview className="tool-preview" value={preview} />
              : <span className="tool-preview" title={preview}>{preview}</span>}
          </>
        ) : null}
      </button>
      {expanded && (
        <div className="tool-details">
          <div className="tool-detail-section">
            <div className="tool-detail-heading">
              <div className="tool-detail-title">
                <div className="tool-detail-label">Input</div>
                {mutationPath && <span className="tool-diff-file-path" title={mutationPath}>{mutationPath}</span>}
              </div>
              {fileMutation && (item.toolDiff || writtenContent) && (
                <div className="tool-detail-actions">
                  {item.toolDiff && (
                    <span className="tool-diff-summary" aria-label={`Diff ${diffSummary(item.toolDiff)}`}>
                      <span className="tool-diff-added">+{item.toolDiff.added}</span>
                      <span className="tool-diff-removed">−{item.toolDiff.removed}</span>
                    </span>
                  )}
                  <button
                    className="tool-detail-mode-toggle"
                    type="button"
                    data-reader-layout-interaction="true"
                    onClick={() => setShowRawInput((value) => !value)}
                  >
                    {showRawInput ? (item.toolDiff ? "Diff" : "Content") : "Raw"}
                  </button>
                </div>
              )}
            </div>
            {showDiffInput ? (
              <ToolDiffViewer diff={item.toolDiff!} />
            ) : showWrittenContentInput ? (
              <ToolWriteContentViewer path={writtenContent!.path || mutationPath} content={writtenContent!.content} />
            ) : (
              <pre ref={inputScrollRef}>{input || "—"}</pre>
            )}
          </div>
          {shouldShowToolOutput(item) && (
            <div className="tool-detail-section" ref={outputScrollRootRef}>
              <div className="tool-detail-label">Output</div>
              {output ? (
                <ToolOutputContent
                  text={output}
                  toolName={item.title ?? "tool"}
                  args={item.toolArgs}
                />
              ) : (
                <pre>{running ? "Waiting for output…" : "—"}</pre>
              )}
            </div>
          )}
          {compactionSummary && (
            <div className="tool-detail-section compaction-summary-section">
              <div className="tool-detail-label">Summary</div>
              <div className="compaction-summary-scroll" role="region" aria-label="Compaction summary" tabIndex={0} data-reader-layout-interaction="true">
                <Markdown messageId={`compaction-summary-${item.id}`} virtualizeAt={12_000}>{compactionSummary}</Markdown>
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

/** One disclosure per continuous activity run, with independently bordered
 * smart-grouped thinking/tool phases and explicit Pi parallel batches. */
const compactGroupExpandedById = new Map<string, boolean>();

function CompactRuntimeTranscriptGroup({ items, blocks }: { items: TranscriptItem[]; blocks: TranscriptItem[][] }) {
  const summary = useMemo(() => summarizeCompactActivity(items), [items]);
  const groupId = items[0]?.id ?? "";
  const [expanded, setExpanded] = useState(() => compactGroupExpandedById.get(groupId) ?? false);
  const hasTools = items.some((item) => item.kind === "tool" || item.extensionMessage === true);
  // Compact should not hide ALL evidence of an active streamed Write/Edit/Bash.
  // Show the latest input/output tail while the group stays collapsed; full
  // arguments and results remain available through the existing disclosure.
  const activeItem = [...items].reverse().find((item) => item.state === "running");
  const { preferToolDescriptions } = useContext(ActivityDisplaySettingsContext);
  const livePreview = activeItem?.kind === "tool"
    ? liveToolPreview(activeItem, preferToolDescriptions)
    : activeItem?.kind === "thinking" ? rollingThinkingPreview(activeItem.text) : "";

  return (
    <div className="compact-runtime-episode">
      <div className={`compact-tool-group${expanded ? " expanded" : ""}${summary.errors ? " has-errors" : ""}`}>
        <button
          className="compact-tool-summary"
          type="button"
          data-message-id={expanded ? undefined : groupId}
          data-reader-layout-interaction="true"
          aria-expanded={expanded}
          aria-label={`${summary.label}${summary.interrupted ? `, ${summary.interrupted} interrupted` : ""}`}
          onClick={() => {
            const next = !expanded;
            compactGroupExpandedById.set(groupId, next);
            setExpanded(next);
          }}
        >
          <HoverSwapActivityIcon
            icon={summary.running ? Loader2 : hasTools ? Wrench : Brain}
            hoverIcon={expanded ? ChevronDown : ChevronRight}
            spinning={summary.running}
          />
          <span className="compact-tool-label">{summary.label}</span>
          {!expanded && livePreview && (
            <>
              <span className="activity-separator" aria-hidden="true">·</span>
              <LiveActivityPreview className="tool-preview" value={livePreview} />
            </>
          )}
          {summary.interrupted > 0 && <span className="compact-tool-interrupted">{summary.interrupted} interrupted</span>}
        </button>
        {expanded && (
          <div className="compact-tool-details">
            {blocks.map((block) => (
              <div className="compact-activity-block" key={block[0].id}>
                {block.map((item) => (
                  <div className="compact-activity-row" key={item.id} data-parallel-batch={item.toolBatchId}>
                    {item.kind === "thinking"
                      ? <MemoThinkingTranscript item={item} />
                      : item.extensionMessage === true
                        ? <MemoExtensionTranscript item={item} />
                        : <MemoToolTranscript item={item} compact />}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const MemoCompactRuntimeTranscriptGroup = memo(CompactRuntimeTranscriptGroup);

function RuntimeTranscriptGroup({ items }: { items: TranscriptItem[] }) {
  // Keep explicit batch metadata and authoritative segmentation even though the
  // visual treatment is a flat row list with shared, edge-to-edge separators.
  const segments = useMemo(() => segmentRuntimeGroupItems(items), [items]);
  return (
    <div className="runtime-group activity-row-list">
      {segments.flatMap<{ item: TranscriptItem; parallelBatch?: string }>((segment) => segment.kind === "parallel-tools"
        ? segment.items.map((item) => ({ item, parallelBatch: segment.key }))
        : [{ item: segment.item, parallelBatch: undefined }],
      ).map(({ item, parallelBatch }) => (
        <div className="runtime-activity-row" key={item.id} data-parallel-batch={parallelBatch}>
          {item.kind === "thinking"
            ? <MemoThinkingTranscript item={item} />
            : item.extensionMessage === true
              ? <MemoExtensionTranscript item={item} />
              : <MemoToolTranscript item={item} compact />}
        </div>
      ))}
    </div>
  );
}

function MessageBranchNavigation() {
  const actions = useContext(MessageActionsContext);
  const nav = actions?.branchNavigation;
  if (!nav || !actions?.canRegenerate) return null;
  return <span className="message-branch-navigation" aria-label="Pi session branches">
    <button type="button" className="message-meta-action" title="Previous session branch" aria-label="Previous session branch" disabled={nav.index <= 0} onClick={() => actions.onNavigateBranch(nav.targets[nav.index - 1])}><ChevronLeft size={14} aria-hidden="true" /></button>
    <span title="Alternative branches within this Pi session">{nav.index < 0 ? `Branches (${nav.targets.length})` : `${nav.index + 1}/${nav.targets.length}`}</span>
    <button type="button" className="message-meta-action" title="Next session branch" aria-label="Next session branch" disabled={nav.index === nav.targets.length - 1} onClick={() => actions.onNavigateBranch(nav.targets[nav.index + 1])}><ChevronRight size={14} aria-hidden="true" /></button>
  </span>;
}

function MessageMetadata({ item, responseModel, durationMs, requestOnly = false }: { item: TranscriptItem; responseModel?: string; durationMs?: number; requestOnly?: boolean }) {
  const actions = useContext(MessageActionsContext);
  const regenerateTargetId = useContext(RegenerateTargetContext);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const copyFeedbackTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (copyFeedbackTimerRef.current !== null) window.clearTimeout(copyFeedbackTimerRef.current);
  }, []);
  const showCopyFeedback = (status: "copied" | "failed") => {
    if (copyFeedbackTimerRef.current !== null) window.clearTimeout(copyFeedbackTimerRef.current);
    setCopyStatus(status);
    copyFeedbackTimerRef.current = window.setTimeout(() => {
      setCopyStatus("idle");
      copyFeedbackTimerRef.current = null;
    }, 1500);
  };
  const timestamp = item.timestamp;
  const date = timestamp ? new Date(timestamp) : null;
  const readableDate = date && Number.isFinite(date.getTime()) ? formatSessionDate(timestamp) : "";
  const fullDate = date && Number.isFinite(date.getTime()) ? date.toLocaleString() : "";
  const modelName = responseModel ?? item.model;
  const duration = requestOnly ? "" : formatResponseDuration(durationMs ?? item.modelDurationMs);
  const tokenSpeed = item.kind === "assistant" ? formatAssistantTps(assistantTokensPerSecond(item.modelOutputTokens, item.modelDurationMs, item.modelStopReason, item.state === "interrupted")) : "";
  const forkable = !requestOnly && ((item.kind === "user" && Boolean(item.entryId || item.piUserForkIdentity)) || (
    item.kind === "assistant" && Boolean(item.text.trim()) && actions?.canForkAssistant
    && item.modelStopReason === "stop"
  ));
  const forkLabel = item.kind === "assistant" ? "Fork after this response" : "Fork from this user message";
  const forkAriaLabel = item.kind === "assistant" ? "Fork conversation after this assistant response" : "Fork conversation from this user message";
  return (
    <div className="message-metadata" aria-label="Message details">
      {item.state === "interrupted" && <span>Interrupted{modelName || tokenSpeed || readableDate || duration ? " ·" : ""}</span>}
      {modelName && <span className="message-metadata-model" title={item.provider ? `${item.provider} / ${modelName}` : modelName}>{modelName}</span>}
      {modelName && tokenSpeed && <span className="message-metadata-separator" aria-hidden="true">·</span>}
      {tokenSpeed && <span className="message-metadata-tps" title={`Average output tokens per second for this Pi model request (includes first-token latency)${item.modelOutputTokens !== undefined ? ` · ${item.modelOutputTokens.toLocaleString()} output tokens` : ""}`}>{tokenSpeed}</span>}
      {requestOnly && item.modelOutputTokens !== undefined && <span title="Pi output tokens for this model request">{tokenSpeed ? "· " : ""}{item.modelOutputTokens.toLocaleString()} tokens</span>}
      {(modelName || tokenSpeed) && readableDate && <span className="message-metadata-separator" aria-hidden="true">·</span>}
      {readableDate && <time title={fullDate} dateTime={date!.toISOString()}>{readableDate}</time>}
      {duration && (modelName || tokenSpeed || readableDate) && <span className="message-metadata-separator" aria-hidden="true">·</span>}
      {duration && <span className="message-metadata-duration" title="Pi response time, including tool calls">{duration}</span>}
      {forkable && actions && !actions.incognito && (
        <button type="button" className="message-meta-action"
          title={!actions?.canFork ? "Fork unavailable during generation" : forkLabel}
          aria-label={forkAriaLabel}
          disabled={!actions?.canFork}
          onClick={() => actions?.onFork(item)}><GitFork size={14} aria-hidden="true" /></button>
      )}
      {!requestOnly && item.kind === "assistant" && item.id === regenerateTargetId && <MessageBranchNavigation />}
      {!requestOnly && item.kind === "assistant" && item.id === regenerateTargetId && actions?.canRegenerate && (
        <button type="button" className="message-meta-action" title="Regenerate last response in this session"
          aria-label="Regenerate last response" onClick={actions.onRegenerate}><RefreshCw size={14} aria-hidden="true" /></button>
      )}
      {!requestOnly && item.kind === "assistant" && <SpeechMessageAction id={item.id} text={item.text} />}
      {!requestOnly && item.text.trim() && <button type="button" className="message-meta-action"
        title={copyStatus === "copied" ? "Copied" : copyStatus === "failed" ? "Could not copy" : "Copy message"}
        aria-label={copyStatus === "copied" ? "Message copied" : "Copy message text"}
        onClick={() => {
          void navigator.clipboard.writeText(item.text)
            .then(() => showCopyFeedback("copied"))
            .catch((error) => { showCopyFeedback("failed"); console.warn("Copy message failed", error); });
        }}>
        {copyStatus === "copied" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      </button>}
    </div>
  );
}

/** Visible custom messages are events, not tool executions. Reuse the tool
 * surface without changing the item's native kind or RPC/session data. */
function ExtensionTranscript({ item }: { item: TranscriptItem }) {
  const [manualExpanded, setManualExpanded] = useState(() => toolExpandedOverrideById.get(item.id) ?? false);
  const expanded = useContext(SearchTargetContext) === item.id || manualExpanded;
  const preview = useMemo(() => leadingActivityPreview(extensionUiPlainText(item.text), { skipStructuralOnly: true })
    || extensionUiPlainText(item.title || "Extension message"), [item.text, item.title]);
  return (
    <article className="tool extension-activity" data-message-id={item.id}>
      <button
        className="activity-header tool-header"
        type="button"
        data-reader-layout-interaction="true"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          const next = !expanded;
          toolExpandedOverrideById.set(item.id, next);
          setManualExpanded(next);
        }}
        aria-expanded={expanded}
      >
        <HoverSwapActivityIcon icon={Puzzle} hoverIcon={expanded ? ChevronDown : ChevronRight} />
        <span className="activity-title">Extension</span>
        <span className="activity-separator">·</span>
        <span className="thinking-preview" title={preview}>{preview}</span>
      </button>
      {expanded && (
        <div className="tool-details">
          <div className="tool-detail-section">
            <div className="tool-detail-label">Output</div>
            <div className="extension-content">
              <ToolOutputContent text={extensionOutputJson(item)} toolName="Extension" args={{ language: "json" }} />
              {item.extensionContent?.map((part, index) => part.type === "image"
                ? <InlineMessageImage key={index} data={part.data} mimeType={part.mimeType} index={index} />
                : null)}
            </div>
          </div>
        </div>
      )}
    </article>
  );
}

function Transcript({ item, responseModel, assistantDurationMs, showAssistantMetadata = false }: { item: TranscriptItem; responseModel?: string; assistantDurationMs?: number; showAssistantMetadata?: boolean }) {
  if (item.kind === "user") {
    return (
      <article className="message user" data-message-id={item.id}>
        <div className="user-bubble">
          {item.attachments?.length ? <div className="message-attachments">{item.attachments.map((attachment) => <AttachmentChip key={attachment.id} attachment={attachment} />)}</div> : null}
          {item.text ? <div>{item.text}</div> : null}
        </div>
        <MessageMetadata item={item} responseModel={responseModel} />
      </article>
    );
  }
  if (item.kind === "assistant") {
    if (!isRenderableTranscriptItem(item)) return null;
    return (
      <article className={`message assistant${item.state === "interrupted" ? " interrupted-assistant" : ""}`} data-message-id={item.id}>
        <Markdown messageId={item.id}>{item.text}</Markdown>
        {showAssistantMetadata ? <MessageMetadata item={item} durationMs={assistantDurationMs} /> : item.modelStopReason && <SpeechMessageAction id={item.id} text={item.text} />}
      </article>
    );
  }
  if (item.kind === "thinking") return <MemoThinkingTranscript item={item} />;
  if (item.kind === "tool") return <MemoToolTranscript item={item} />;
  if (item.kind === "retry") return <MemoRetryTranscript item={item} />;
  if (item.extensionMessage === true) return <MemoExtensionTranscript item={item} />;
  return (
    <article className={`notice ${item.kind}`} data-message-id={item.id}>
      {item.title && <strong>{item.title}</strong>}
      <Markdown messageId={item.id}>{item.text || "…"}</Markdown>
    </article>
  );
}

const MemoThinkingTranscript = memo(ThinkingTranscript);
const MemoRetryTranscript = memo(RetryTranscript);
const MemoExtensionTranscript = memo(ExtensionTranscript);
const MemoToolTranscript = memo(ToolTranscript);
const MemoTranscript = memo(Transcript);
const MemoRuntimeTranscriptGroup = memo(RuntimeTranscriptGroup);

/** Render one complete continuous activity episode using the same canonical
 * per-phase renderer as Full mode, without changing transcript grouping. */
const MemoFullActivityEpisode = memo(function FullActivityEpisode({ items }: { items: TranscriptItem[] }) {
  const groups = useMemo(() => groupTranscriptItems(items), [items]);
  return (
    <div className="semi-compact-latest-activity">
      {groups.map((group) => group.kind === "runtime"
        ? <MemoRuntimeTranscriptGroup key={group.key} items={group.items} />
        : <MemoTranscript key={group.item.id} item={group.item} />)}
    </div>
  );
});

/** Semi Compact is a transient live presentation, not a permanent Full
 * setting for the latest historical episode. Keep the compact disclosure
 * mounted while swapping views so its expansion preference survives. */
type SemiCompactTransitionPhase = "collapsed" | "entering" | "opening" | "open" | "closing";

function SemiCompactRuntimeTranscriptGroup({ items, blocks, active }: {
  items: TranscriptItem[];
  blocks: TranscriptItem[][];
  active: boolean;
}) {
  const [phase, setPhase] = useState<SemiCompactTransitionPhase>(active ? "entering" : "collapsed");

  useEffect(() => {
    if (active) {
      setPhase((current) => current === "collapsed" ? "entering" : current === "closing" ? "opening" : current);
    } else {
      setPhase((current) => current === "collapsed" || current === "closing" ? current : "closing");
    }
  }, [active]);

  useEffect(() => {
    if (phase !== "entering") return;
    const frame = window.requestAnimationFrame(() => setPhase((current) => current === "entering" ? "opening" : current));
    return () => window.cancelAnimationFrame(frame);
  }, [phase]);

  useEffect(() => {
    if (phase !== "opening" && phase !== "closing") return;
    const complete = () => setPhase((current) => current === phase ? (phase === "opening" ? "open" : "collapsed") : current);
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      complete();
      return;
    }
    // Transitions can be suppressed when a virtualized row leaves the viewport.
    // Never retain the expensive Full subtree indefinitely.
    const timeout = window.setTimeout(complete, 360);
    return () => window.clearTimeout(timeout);
  }, [phase]);

  const finishTransition = (event: ReactTransitionEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || event.propertyName !== "grid-template-rows") return;
    if (phase === "opening") setPhase("open");
    else if (phase === "closing") setPhase("collapsed");
  };
  const renderFull = phase !== "collapsed";

  return (
    <div className={`semi-compact-activity is-${phase}`}>
      <div className="semi-compact-summary-reveal" aria-hidden={active} inert={active}>
        <div className="semi-compact-reveal-inner">
          <MemoCompactRuntimeTranscriptGroup items={items} blocks={blocks} />
        </div>
      </div>
      {renderFull && (
        <div className="semi-compact-full-reveal" aria-hidden={!active} inert={!active} onTransitionEnd={finishTransition}>
          <div className="semi-compact-reveal-inner">
            <MemoFullActivityEpisode items={items} />
          </div>
        </div>
      )}
    </div>
  );
}

const MemoSemiCompactRuntimeTranscriptGroup = memo(SemiCompactRuntimeTranscriptGroup);

/** Shared activity renderer: the same canonical groups are used inside an
 * expanded completed-turn disclosure as in an ordinary streaming turn. */
function AgentItemsView({ items, activeSemiCompactGroupKey, lastAssistantId, assistantDurationMs }: {
  items: TranscriptItem[];
  activeSemiCompactGroupKey: string | null;
  lastAssistantId?: string;
  assistantDurationMs?: number;
}) {
  const { timelineMode } = useContext(ActivityDisplaySettingsContext);
  const agentGroups = useMemo(() => groupTranscriptItems(items), [items]);
  const compactGroups = useMemo(() => timelineMode !== "full" ? groupCompactActivityGroups(agentGroups) : null, [agentGroups, timelineMode]);
  return <>
    {timelineMode !== "full"
      ? compactGroups?.map((group) => group.kind === "activity"
        ? timelineMode === "semi-compact"
          ? <MemoSemiCompactRuntimeTranscriptGroup key={group.key} items={group.items} blocks={group.blocks} active={group.key === activeSemiCompactGroupKey} />
          : <MemoCompactRuntimeTranscriptGroup key={group.key} items={group.items} blocks={group.blocks} />
        : <MemoTranscript key={group.item.id} item={group.item} showAssistantMetadata={group.item.id === lastAssistantId} assistantDurationMs={assistantDurationMs} />)
      : agentGroups.map((group) => group.kind === "runtime"
        ? <MemoRuntimeTranscriptGroup key={group.key} items={group.items} />
        : <MemoTranscript key={group.item.id} item={group.item} showAssistantMetadata={group.item.id === lastAssistantId} assistantDurationMs={assistantDurationMs} />)}
  </>;
}
const MemoAgentItems = memo(AgentItemsView);

/** Keep manually opened work details across virtualized unmounts, like the
 * existing Compact Used disclosures. Only the live-to-settled automatic fold
 * animates; manual toggles and restored historical turns remain immediate. */
const completedWorkExpandedByTurn = new Map<string, boolean>();
type AutomaticWorkCollapsePhase = "entering" | "closing" | null;

function CompletedWorkDisclosure({ turnKey, earlier, durationMs, footer, animateOnSettle = false, defaultExpanded = false }: {
  turnKey: string;
  earlier: TranscriptItem[];
  durationMs?: number;
  footer?: { item: TranscriptItem; durationMs?: number };
  animateOnSettle?: boolean;
  defaultExpanded?: boolean;
}) {
  const [manualExpanded, setManualExpanded] = useState(() => completedWorkExpandedByTurn.get(turnKey));
  const expanded = manualExpanded ?? defaultExpanded;
  const [autoCollapsePhase, setAutoCollapsePhase] = useState<AutomaticWorkCollapsePhase>(() =>
    animateOnSettle && !(completedWorkExpandedByTurn.get(turnKey) ?? defaultExpanded) ? "entering" : null,
  );

  useEffect(() => {
    if (autoCollapsePhase !== "entering") return;
    // First paint the previous live activity at full height, then collapse it
    // using the same grid-track technique as Semi Compact's Used transition.
    const frame = window.requestAnimationFrame(() => setAutoCollapsePhase((current) => current === "entering" ? "closing" : current));
    return () => window.cancelAnimationFrame(frame);
  }, [autoCollapsePhase]);

  useEffect(() => {
    if (autoCollapsePhase !== "closing") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setAutoCollapsePhase(null);
      return;
    }
    // A virtual row can leave the viewport before transitionend fires. Never
    // retain the expanded (potentially large) subtree after the transition.
    const timeout = window.setTimeout(() => setAutoCollapsePhase((current) => current === "closing" ? null : current), 360);
    return () => window.clearTimeout(timeout);
  }, [autoCollapsePhase]);

  const duration = formatResponseDuration(durationMs);
  const label = duration ? `Worked for ${duration}` : "Work details";
  const renderEarlier = expanded || autoCollapsePhase !== null;
  return (
    <div className="completed-work-disclosure">
      <div className="completed-work-header">
        <button
          type="button"
          className="compact-tool-summary completed-work-summary"
          data-reader-layout-interaction="true"
          aria-label={`${label}, ${expanded ? "hide" : "show"} earlier activity`}
          aria-expanded={expanded}
          onClick={() => {
            const next = !expanded;
            setAutoCollapsePhase(null);
            completedWorkExpandedByTurn.set(turnKey, next);
            setManualExpanded(next);
          }}
        >
          <ChevronIcon expanded={expanded || autoCollapsePhase === "entering"} />
          <span className="compact-tool-label">{label}</span>
        </button>
        {footer && <div className="work-inline-metadata">
          <MessageMetadata item={{ ...footer.item, kind: "assistant", text: "" }} durationMs={footer.durationMs} />
        </div>}
      </div>
      {renderEarlier && (
        <div
          className={`completed-work-reveal${autoCollapsePhase ? ` is-${autoCollapsePhase}` : ""}${expanded ? " is-manually-expanded" : ""}`}
          aria-hidden={!expanded}
          inert={!expanded}
          onTransitionEnd={(event) => {
            if (event.target === event.currentTarget && event.propertyName === "grid-template-rows" && autoCollapsePhase === "closing") {
              setAutoCollapsePhase(null);
            }
          }}
        >
          <div className="completed-work-reveal-inner">
            <div className="completed-work-details">
              <MemoAgentItems items={earlier} activeSemiCompactGroupKey={null} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
const MemoCompletedWorkDisclosure = memo(CompletedWorkDisclosure);

function TranscriptTurnView({ turn, activeSemiCompactGroupKey, suppressAssistantMetadata, suppressCompletedWork, earlierRunSegment = false }: {
  turn: TranscriptTurn;
  activeSemiCompactGroupKey: string | null;
  suppressAssistantMetadata: boolean;
  suppressCompletedWork: boolean;
  earlierRunSegment?: boolean;
}) {
  const { timelineMode } = useContext(ActivityDisplaySettingsContext);
  const responseModel = turn.agentItems.find((item) => item.kind === "assistant" && item.model)?.model;
  const requestMetadata = !suppressAssistantMetadata && !suppressCompletedWork ? finalRequestMetadata(turn) : undefined;
  const segmentMetadata = earlierRunSegment ? earlierSegmentRequestMetadata(turn) : undefined;
  const lastAssistantId = requestMetadata?.kind === "assistant" && isRenderableTranscriptItem(requestMetadata) ? requestMetadata.id : undefined;
  const visibleAgentItems = useMemo(() => turn.agentItems.filter(isRenderableTranscriptItem), [turn.agentItems]);
  const assistantDurationMs = turnResponseDurationMs(turn);
  // Pi can finish a model request and continue tool/reasoning activity. Only
  // show "Worked for" after the *whole agent run* settles, never mid-stream.
  const completedWork = useMemo(() => completedWorkDisclosure(
    visibleAgentItems, timelineMode, suppressAssistantMetadata || suppressCompletedWork,
  ), [visibleAgentItems, timelineMode, suppressAssistantMetadata, suppressCompletedWork]);
  const workFooter = completedWork && requestMetadata && !completedWork.visible.some(item => item.id === lastAssistantId)
    ? { item: requestMetadata, durationMs: assistantDurationMs } : undefined;
  const runtimeMetadata = requestMetadata && !lastAssistantId && !workFooter ? requestMetadata : undefined;
  const regenerateTargetId = useContext(RegenerateTargetContext);
  // An empty, user-initiated request may still need a real interruption /
  // regenerate status. Never attach one to an extension-only segment.
  const runtimeMetadataTitle = runtimeMetadata ? [
    runtimeMetadata.state === "interrupted" || runtimeMetadata.modelStopReason === "aborted" ? "Interrupted" : "",
    runtimeMetadata.model,
    formatAssistantTps(assistantTokensPerSecond(runtimeMetadata.modelOutputTokens, runtimeMetadata.modelDurationMs, runtimeMetadata.modelStopReason, runtimeMetadata.state === "interrupted")),
    formatSessionDate(runtimeMetadata.timestamp),
    formatResponseDuration(assistantDurationMs),
  ].filter(Boolean).join(" · ") : undefined;
  const showExplicitStatus = Boolean(runtimeMetadata && turn.userItems.length &&
    (runtimeMetadata.id === regenerateTargetId || (!visibleAgentItems.length && runtimeMetadataTitle)));
  const foldWork = completedWork !== null;
  const keepWorkOpen = completedWork !== null && keepInterruptedWorkOpen(completedWork.earlier, turn.agentItems);
  // The active turn was already mounted and unfolded during Pi generation.
  // Animate only its first transition to the settled disclosure; no animation
  // for history hydration, mode switches, or virtualization remounts.
  const wasUnsettledRef = useRef(suppressCompletedWork);
  const animateCompletedWork = shouldAnimateCompletedWork(wasUnsettledRef.current, suppressCompletedWork, foldWork);
  wasUnsettledRef.current = suppressCompletedWork;
  return (
    <div className="transcript-turn">
      {turn.userItems.length > 0 && (
        <div className="transcript-turn-users">
          {turn.userItems.map((item) => <MemoTranscript key={item.id} item={item} responseModel={responseModel} />)}
        </div>
      )}
      {(visibleAgentItems.length > 0 || showExplicitStatus || segmentMetadata) && (
        <div className="transcript-turn-agent" title={runtimeMetadataTitle || undefined}>
          {foldWork && <MemoCompletedWorkDisclosure turnKey={turn.key} earlier={completedWork!.earlier} durationMs={assistantDurationMs} footer={workFooter} animateOnSettle={animateCompletedWork && !keepWorkOpen} defaultExpanded={keepWorkOpen} />}
          {turn.independentEvent
            ? visibleAgentItems.map(item => <MemoTranscript key={item.id} item={item} />)
            : foldWork
            ? completedWork!.visible.length > 0 && <MemoAgentItems items={completedWork!.visible} activeSemiCompactGroupKey={null} lastAssistantId={lastAssistantId} assistantDurationMs={assistantDurationMs} />
            : <MemoAgentItems items={visibleAgentItems} activeSemiCompactGroupKey={activeSemiCompactGroupKey} lastAssistantId={lastAssistantId} assistantDurationMs={assistantDurationMs} />}
          {segmentMetadata && <div className="segment-request-metadata">
            <MessageMetadata item={{ ...segmentMetadata, kind: "assistant", text: "" }} requestOnly />
          </div>}
          {showExplicitStatus && runtimeMetadata && <div className="message assistant empty-run-status">
            <MessageMetadata item={{ ...runtimeMetadata, kind: "assistant", text: "" }} durationMs={assistantDurationMs} />
          </div>}
        </div>
      )}
    </div>
  );
}

const MemoTranscriptTurn = memo(
  TranscriptTurnView,
  (previous, next) => previous.turn.key === next.turn.key
    && previous.turn.runId === next.turn.runId
    && previous.turn.independentEvent === next.turn.independentEvent
    && previous.activeSemiCompactGroupKey === next.activeSemiCompactGroupKey
    && previous.suppressAssistantMetadata === next.suppressAssistantMetadata
    && previous.suppressCompletedWork === next.suppressCompletedWork
    && previous.earlierRunSegment === next.earlierRunSegment
    && transcriptItemsShallowEqual(previous.turn.userItems, next.turn.userItems)
    && transcriptItemsShallowEqual(previous.turn.agentItems, next.turn.agentItems),
);

function GenerationStatusText({ status }: { status: GenerationStatus | null }) {
  const label = useRetryCountdownLabel(typeof status === "object" && status !== null
    ? status : { label: status ?? "Working", separator: "" });
  return <span className="generating-gradient-text"><span>{label}</span><span className="generation-shimmer-highlight" aria-hidden="true">{label}</span></span>;
}

const TRANSCRIPT_VIRTUAL_OVERSCAN = 8;

const noopPreviewInteraction = () => {};
const noPreviewCommands: CommandInfo[] = [];

/** Saved history is loaded independently of the live transcript and never
 * participates in its auto-follow, event handling, or composer ownership. */
function SavedConversationPreview({ directory, session, projectLoading, projectError, activitySettings, piVersion,
  searchEnabled, runtimeBusy, runtimeTitle, onReturn, onActivate }: {
  directory: string; session: SessionInfo | null; projectLoading: boolean; projectError: string | null;
  activitySettings: ActivityDisplaySettings; piVersion: string | null; searchEnabled: boolean;
  runtimeBusy: boolean; runtimeTitle: string; onReturn: () => void; onActivate: () => void;
}) {
  const [snapshot, setSnapshot] = useState<{ items: TranscriptItem[]; error: string | null } | null>(null);
  const transcriptRef = useRef<HTMLElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const path = session?.path;
  const [restoreViewport, setRestoreViewport] = useState<ReloadViewport | null>(() => {
    if (!path) return null;
    try {
      const saved = readSessionViewport(window.sessionStorage, directory, path);
      if (saved) return saved;
    } catch {}
    return { cwd: directory, session: path, scrollTop: 0, atBottom: true, savedAt: Date.now() };
  });
  const restoringRef = useRef(Boolean(restoreViewport));
  const [showBottomButton, setShowBottomButton] = useState(false);
  const lastSavedAt = useRef(0);

  const savePreviewViewport = useCallback((transcript = transcriptRef.current) => {
    if (!path || !transcript || restoringRef.current) return;
    const atBottom = shouldResumeAutoFollow(chatDistanceFromBottom(transcript));
    try {
      persistSessionViewport(window.sessionStorage, {
        cwd: directory, session: path, scrollTop: Math.max(0, transcript.scrollTop), atBottom,
        anchor: atBottom ? null : captureTranscriptViewportAnchor(transcript),
      });
    } catch {}
  }, [directory, path]);

  const syncPreviewBottomButton = useCallback(() => {
    const transcript = transcriptRef.current;
    setShowBottomButton(Boolean(transcript && shouldShowScrollToBottomButton(chatDistanceFromBottom(transcript))));
  }, []);

  const handlePreviewScroll = useCallback(() => {
    syncPreviewBottomButton();
    if (!restoringRef.current && Date.now() - lastSavedAt.current >= 250) {
      lastSavedAt.current = Date.now();
      savePreviewViewport();
    }
  }, [savePreviewViewport, syncPreviewBottomButton]);

  const finishPreviewRestore = useCallback(() => {
    restoringRef.current = false;
    setRestoreViewport(null);
    syncPreviewBottomButton();
    savePreviewViewport();
  }, [savePreviewViewport, syncPreviewBottomButton]);

  const jumpPreviewToBottom = useCallback(() => {
    const transcript = transcriptRef.current;
    if (!path || !transcript) return;
    restoringRef.current = true;
    setShowBottomButton(false);
    transcript.scrollTop = stickyScrollTarget(transcript);
    setRestoreViewport({ cwd: directory, session: path, scrollTop: transcript.scrollTop, atBottom: true, savedAt: Date.now() });
  }, [directory, path]);

  // Capture the final viewport synchronously on navigation, even if the last
  // scroll event fell inside the persistence throttle. Never save a loading or
  // partially restored viewport over the edit-mode position.
  useLayoutEffect(() => {
    const transcript = transcriptRef.current;
    const content = contentRef.current;
    if (!transcript || !content) return;
    const observer = new ResizeObserver(syncPreviewBottomButton);
    observer.observe(transcript);
    observer.observe(content);
    syncPreviewBottomButton();
    return () => {
      observer.disconnect();
      savePreviewViewport(transcript);
    };
  }, [snapshot, savePreviewViewport, syncPreviewBottomButton]);

  useEffect(() => {
    const save = () => savePreviewViewport();
    window.addEventListener("beforeunload", save);
    return () => window.removeEventListener("beforeunload", save);
  }, [savePreviewViewport]);

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    void invoke<{ entries: unknown; leafId: unknown }>("read_saved_session", { path, cwd: directory })
      .then(({ entries, leafId }) => {
        if (cancelled) return;
        const records = historyRecordsFromSessionEntries(entries, leafId);
        setSnapshot({ items: historyToTranscript(records), error: null });
      }).catch(error => { if (!cancelled) setSnapshot({ items: [], error: String(error) }); });
    return () => { cancelled = true; };
  }, [directory, path]);
  const error = projectError ?? snapshot?.error;
  const loading = projectLoading || Boolean(path && !snapshot);
  return <section className="saved-conversation-browser" aria-label="Read-only saved conversation">
    <div className="saved-conversation-transcript">
      {error ? <p className="saved-conversation-placeholder" role="alert">Could not read saved conversation: {error}</p>
        : loading ? <p className="saved-conversation-placeholder" role="status">Loading conversation…</p>
        : !snapshot?.items.length ? <p className="saved-conversation-placeholder">{path ? "No saved messages" : "No saved conversations in this project"}</p>
        : <WorkingDirectoryContext.Provider value={directory}>
            <ActivityDisplaySettingsContext.Provider value={activitySettings}>
              <MessageActionsContext.Provider value={null}>
                <TranscriptView items={snapshot.items} timelineMode={activitySettings.timelineMode}
                  historyLoading={false} piVersion={piVersion} commands={noPreviewCommands} isStreaming={false}
                  activeRunFirstUserId={null} activeRunId={null} generationStatus={null}
                  followLatest={Boolean(restoreViewport?.atBottom)} disableVirtualizerScrollCorrection={Boolean(restoreViewport)}
                  foregroundRefreshToken={0} searchEnabled={searchEnabled} transcriptRef={transcriptRef}
                  restoreViewport={restoreViewport} onRestoreScroll={finishPreviewRestore}
                  transcriptContentRef={contentRef} onSearchNavigate={finishPreviewRestore} onScroll={handlePreviewScroll}
                  onWheel={noopPreviewInteraction} onPointerDown={noopPreviewInteraction} />
              </MessageActionsContext.Provider>
            </ActivityDisplaySettingsContext.Provider>
          </WorkingDirectoryContext.Provider>}
      {showBottomButton && !loading && !error && Boolean(snapshot?.items.length) && !restoreViewport && (
        <div className="scroll-to-bottom-anchor">
          <button className="scroll-to-bottom-button" type="button" onClick={jumpPreviewToBottom}
            title="Scroll to bottom" aria-label="Scroll to bottom">
            <ChevronDown size={17} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
    <div className="saved-conversation-bar">
      <div className="saved-conversation-status" role="status">
        <span>Read-only · Saved history</span>
        <span className="saved-conversation-runtime" title={runtimeTitle}>{runtimeBusy && <Loader2 size={14} className="session-working-spinner" aria-hidden="true"/>}{runtimeBusy ? "Working in: " : "Pi is idle · "}{runtimeTitle}</span>
      </div>
      <div className="saved-conversation-actions">
        <button type="button" onClick={() => { savePreviewViewport(); onReturn(); }}>Return to {runtimeBusy ? "running" : "active"} chat</button>
        {session && <button type="button" className="primary" disabled={runtimeBusy || loading || Boolean(error)} onClick={() => { savePreviewViewport(); onActivate(); }}>Continue here</button>}
      </div>
    </div>
  </section>;
}

type TranscriptViewProps = {
  items: TranscriptItem[];
  timelineMode: TimelineMode;
  historyLoading: boolean;
  piVersion: string | null;
  piRelease?: PiRelease | null;
  commands: CommandInfo[];
  isStreaming: boolean;
  activeRunFirstUserId: string | null;
  activeRunId: string | null;
  generationStatus: GenerationStatus | null;
  followLatest?: boolean;
  disableVirtualizerScrollCorrection: boolean;
  foregroundRefreshToken: number;
  restoreViewport?: ReloadViewport | null;
  onRestoreScroll?: () => void;
  onSearchNavigate: () => void;
  searchEnabled: boolean;
  transcriptRef: RefObject<HTMLElement | null>;
  transcriptContentRef: RefObject<HTMLDivElement | null>;
  onScroll: () => void;
  onWheel: (event: ReactWheelEvent<HTMLElement>) => void;
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
};

const TranscriptView = memo(function TranscriptView({
  items,
  timelineMode,
  historyLoading,
  piVersion,
  piRelease,
  commands,
  isStreaming,
  activeRunFirstUserId,
  activeRunId,
  generationStatus,
  followLatest = false,
  disableVirtualizerScrollCorrection,
  foregroundRefreshToken,
  restoreViewport,
  onRestoreScroll,
  onSearchNavigate,
  searchEnabled,
  transcriptRef,
  transcriptContentRef,
  onScroll,
  onWheel,
  onPointerDown,
}: TranscriptViewProps) {
  const rawTurns = useMemo(() => buildTranscriptTurns(items), [items]);
  const turns = useMemo(() => renderableTranscriptTurns(rawTurns), [rawTurns]);
  const regenerateTargetId = latestRegenerationTarget(rawTurns, isStreaming);
  const displaySettings = useContext(ActivityDisplaySettingsContext);
  const fullSearchSettings = useMemo(() => ({ ...displaySettings, timelineMode: "full" as const }), [displaySettings]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchFocusRequest, setSearchFocusRequest] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchIndex, setSearchIndex] = useState(0);
  const [searchNavigation, setSearchNavigation] = useState(0);
  const searchMatches = useMemo(() => searchOpen ? searchConversation(turns, searchQuery) : [], [turns, searchOpen, searchQuery]);
  const selectedIndex = Math.min(searchIndex, Math.max(0, searchMatches.length - 1));
  const searchMatch = searchMatches[selectedIndex];
  const searchTurnKey = searchMatch?.turnKey;
  const searchItemId = searchMatch?.itemId;
  const closeSearch = useCallback(() => { setSearchOpen(false); setSearchQuery(""); setSearchIndex(0); }, []);
  useEffect(() => {
    if (!searchEnabled) { closeSearch(); return; }
    const handleFind = (event: globalThis.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "f") {
        event.preventDefault();
        setSearchOpen(true);
        setSearchFocusRequest((value) => value + 1);
      }
    };
    window.addEventListener("keydown", handleFind);
    return () => window.removeEventListener("keydown", handleFind);
  }, [closeSearch, searchEnabled]);

  const liveRunFirstTurnIndex = useMemo(() => isStreaming
    ? firstUnsettledTurnIndex(turns, activeRunFirstUserId)
    : -1, [turns, isStreaming, activeRunFirstUserId]);
  const lastRunTurnIndices = useMemo(() => lastTurnIndexByRun(turns), [turns]);
  const liveActivity = useMemo(() => timelineMode === "semi-compact" ? activeSemiCompactActivity(turns, isStreaming) : null, [turns, timelineMode, isStreaming]);
  const turnsRef = useRef(turns);
  turnsRef.current = turns;
  const measuredHeightsRef = useRef(new Map<string, number>());
  const listRef = useRef<HTMLDivElement | null>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  const [, setScrollElementReady] = useState(false);

  const estimateSize = useCallback((index: number) => {
    const turn = turnsRef.current[index];
    if (!turn) return 64;
    return measuredHeightsRef.current.get(turn.key) ?? (estimateTranscriptTurnHeight(turn) + transcriptTurnGap(turnsRef.current, index));
  }, []);

  // Invalidate TanStack's measurement keys when the turn structure changes,
  // not on every token. A steer can insert a row without any scroll event.
  const turnKeySignature = JSON.stringify(turns.map((turn) => turn.key));
  const getItemKey = useCallback((index: number) => turnsRef.current[index]?.key ?? index, [turnKeySignature]);

  const measureTranscriptRow = useCallback((element: HTMLDivElement) => {
    const rawHeight = element.getBoundingClientRect().height;
    const key = element.dataset.turnKey;
    if (!key || !Number.isFinite(rawHeight) || rawHeight <= 0) {
      // Hidden/unattached rows may report zero. Never poison the virtualizer
      // with that transient geometry: it would erase the turn from its range.
      const index = Number(element.dataset.index);
      return stableTranscriptRowHeight(rawHeight, estimateSize(index));
    }

    measuredHeightsRef.current.set(key, rawHeight);
    return rawHeight;
  }, [estimateSize]);

  const rangeExtractor = useCallback((range: Parameters<typeof defaultRangeExtractor>[0]) =>
    includeTranscriptTail(defaultRangeExtractor(range), range.count, followLatest), [followLatest]);

  const virtualizer = useVirtualizer<HTMLDivElement, HTMLDivElement>({
    count: turns.length,
    getScrollElement: () => transcriptRef.current as HTMLDivElement | null,
    estimateSize,
    measureElement: measureTranscriptRow,
    overscan: TRANSCRIPT_VIRTUAL_OVERSCAN,
    rangeExtractor,
    gap: 0,
    scrollMargin,
    getItemKey,
    useFlushSync: false,
    // Virtualize the range, not the positions of mounted rows. Browser flow
    // handles their real heights even before ResizeObserver updates estimates.
  });

  useLayoutEffect(() => {
    if (!searchEnabled || !searchOpen || !searchTurnKey || !searchItemId) return;
    const turnIndex = turnsRef.current.findIndex((turn) => turn.key === searchTurnKey);
    if (turnIndex < 0) return;
    onSearchNavigate();
    virtualizer.scrollToIndex(turnIndex, { align: "start" });
    let frame = 0;
    let attempts = 0;
    let highlighted: HTMLElement | null = null;
    const findRow = () => {
      const viewport = transcriptRef.current;
      if (!viewport) return;
      const target = viewport.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(searchItemId)}"]`);
      if (target) {
        highlighted = target;
        target.dataset.searchMatch = "true";
        const top = target.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
        viewport.scrollTop += top - 120;
        return;
      }
      if (++attempts < 12) frame = window.requestAnimationFrame(findRow);
    };
    frame = window.requestAnimationFrame(findRow);
    return () => {
      window.cancelAnimationFrame(frame);
      if (highlighted) delete highlighted.dataset.searchMatch;
    };
  }, [searchEnabled, searchOpen, searchTurnKey, searchItemId, searchNavigation, onSearchNavigate, transcriptRef, virtualizer]);

  // Restore by the logical visible message, not solely by an offset into
  // estimated virtual heights. A numeric fallback handles deleted messages.
  // The bounded settling window corrects late Markdown/CodeMirror measurements
  // before we hand scroll ownership back to normal reader interaction.
  useLayoutEffect(() => {
    if (!restoreViewport || historyLoading || turns.length === 0) return;
    const scrollElement = transcriptRef.current;
    if (!scrollElement) return;

    const anchor = restoreViewport.anchor;
    const turnIndex = anchor ? turns.findIndex((turn) =>
      [...turn.userItems, ...turn.agentItems].some((item) => item.id === anchor.messageId)) : -1;
    return restoreTranscriptViewport({
      scrollElement, restoreViewport, turnIndex, turnCount: turns.length,
      scrollToIndex: (index, options) => virtualizer.scrollToIndex(index, options),
      scrollToOffset: (offset, options) => virtualizer.scrollToOffset(offset, options),
      onRestoreScroll,
    });
  }, [restoreViewport, historyLoading, turns, transcriptRef, virtualizer, onRestoreScroll]);

  const remeasureMountedTurns = useCallback(() => {
    measuredHeightsRef.current.clear();
    virtualizer.measure();
    // Resetting estimates does not necessarily trigger a fresh ResizeObserver
    // delivery for already mounted rows with unchanged dimensions.
    listRef.current?.querySelectorAll<HTMLDivElement>(":scope > .virtual-transcript-row").forEach(row => virtualizer.measureElement(row));
  }, [virtualizer]);

  useLayoutEffect(() => {
    remeasureMountedTurns();
  }, [timelineMode, remeasureMountedTurns]);

  useLayoutEffect(() => {
    if (!foregroundRefreshToken || !isStreaming) return;
    // Backgrounded WebView2 and the hidden Settings workspace can resume
    // with stale virtual row sizes. The normal live bottom-follow controller
    // owns the scroll position; this only recomputes the list geometry.
    remeasureMountedTurns();
  }, [foregroundRefreshToken, isStreaming, remeasureMountedTurns]);


  // Molten Forge owns transcript scroll position while Pi is streaming: the
  // original Electron moving-bottom rAF lerp owns live follow, while
  // reader-owned sessions render a frozen turn and perform no generation-driven
  // scroll writes. The only reader-anchor correction is the bounded final
  // visual flush. TanStack Virtual must not become a second scroll writer during
  // either interval.
  // Keep correction disabled at the idle live bottom too: late Markdown and
  // Worked-for collapse measurements must not compete with the bottom loop.
  // Normal TanStack correction remains available to idle manual readers.
  virtualizer.shouldAdjustScrollPositionOnItemSizeChange = disableVirtualizerScrollCorrection || shouldRenderAllTurns(turns.length)
    ? () => false
    : undefined;

  useEffect(() => {
    if (transcriptRef.current) setScrollElementReady(true);
  }, [transcriptRef]);

  useEffect(() => {
    const activeKeys = new Set(turns.map((turn) => turn.key));
    for (const key of measuredHeightsRef.current.keys()) {
      if (!activeKeys.has(key)) measuredHeightsRef.current.delete(key);
    }
  }, [turns]);

  useLayoutEffect(() => {
    const scrollElement = transcriptRef.current;
    const list = listRef.current;
    if (!scrollElement || !list) return;

    let previousWidth = list.getBoundingClientRect().width;
    const measure = () => {
      const rect = list.getBoundingClientRect();
      const width = rect.width;
      if (width <= 0 || scrollElement.clientHeight <= 0) return;
      const nextMargin = rect.top - scrollElement.getBoundingClientRect().top + scrollElement.scrollTop;
      setScrollMargin((previous) => Math.abs(previous - nextMargin) < 1 ? previous : nextMargin);

      if (Math.abs(width - previousWidth) >= 1) {
        previousWidth = width;
        remeasureMountedTurns();
      }
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scrollElement);
    observer.observe(list);
    return () => observer.disconnect();
  }, [transcriptRef, remeasureMountedTurns, turns.length > 0]);

  const virtualItems = virtualizer.getVirtualItems();
  const flowSpacing = transcriptFlowSpacing(virtualItems, scrollMargin, virtualizer.getTotalSize());
  // Short chats do not benefit from an estimated viewport. Keep every turn in
  // flow, including before the first viewport measurement. Large histories
  // still virtualize unmounted turns, and huge messages virtualize internally.
  const renderAllTurns = shouldRenderAllTurns(turns.length);
  const renderedTurns = renderAllTurns ? turns.map((turn, index) => ({ key: turn.key, index })) : virtualItems;
  const isEmpty = items.length === 0 && !historyLoading;
  const isHistoryLoading = items.length === 0 && historyLoading;

  // Empty/new sessions reuse the same outer transcript scroll element as the
  // previously opened chat. Reset after the empty-state commit, not only when
  // history data arrives: removing a tall virtualized list can otherwise leave
  // the preserved scrollTop applied to the newly mounted welcome state. The
  // layout effect runs before paint; the two settling frames cover late virtual
  // row cleanup without reintroducing bottom-follow behavior.
  useLayoutEffect(() => {
    if (!isEmpty) return;
    const transcript = transcriptRef.current;
    if (!transcript) return;

    let frame = 0;
    let remainingFrames = 2;
    const landAtTop = () => {
      const current = transcriptRef.current;
      if (!current) return;
      if (current.scrollTop !== 0) current.scrollTop = 0;
      remainingFrames -= 1;
      if (remainingFrames > 0) frame = window.requestAnimationFrame(landAtTop);
    };

    transcript.scrollTop = 0;
    frame = window.requestAnimationFrame(landAtTop);
    return () => window.cancelAnimationFrame(frame);
  }, [isEmpty, transcriptRef]);

  return (
    <>
    {searchOpen && searchEnabled && <ConversationSearch query={searchQuery} count={searchMatches.length} index={selectedIndex} match={searchMatch} focusRequest={searchFocusRequest}
      onQuery={(query) => { setSearchQuery(query); setSearchIndex(0); setSearchNavigation((value) => value + 1); }}
      onMove={(direction) => { setSearchIndex(nextConversationMatch(selectedIndex, searchMatches.length, direction)); setSearchNavigation((value) => value + 1); }}
      onClose={closeSearch} />}
    <RegenerateTargetContext.Provider value={regenerateTargetId}>
    <section className={`transcript${isEmpty ? " transcript-empty" : ""}${isHistoryLoading ? " transcript-history-loading" : ""}`} ref={transcriptRef} onScroll={onScroll} onWheel={onWheel} onPointerDown={onPointerDown}>
      <div className="transcript-content" ref={transcriptContentRef}>
        {isEmpty ? (
          <div className="empty-state">
            <PiStartupWelcome piVersion={piVersion} commands={commands} release={piRelease} />
          </div>
        ) : isHistoryLoading ? (
          <div className="transcript-history-placeholder" aria-label="Loading conversation" />
        ) : (
          <div
            ref={listRef}
            className="virtual-transcript-list"
          >
            {renderedTurns.map((virtualItem, visibleIndex) => {
              const turn = turns[virtualItem.index];
              if (!turn) return null;
              const unsettled = isLiveActivityTurn(turn, activeRunId, isUnsettledWorkTurn(virtualItem.index, liveRunFirstTurnIndex, turns.length - 1, isStreaming));
              const earlierRunSegment = typeof turn.runId === "string" && lastRunTurnIndices.get(turn.runId) !== virtualItem.index;
              return (
                <div
                  key={turn.key}
                  data-index={virtualItem.index}
                  data-turn-key={turn.key}
                  ref={virtualizer.measureElement}
                  className="virtual-transcript-row"
                  style={{ marginTop: renderAllTurns ? 0 : flowSpacing.before[visibleIndex], paddingTop: transcriptTurnGap(turns, virtualItem.index) }}
                >
                  <SearchTargetContext.Provider value={turn.key === searchTurnKey ? searchItemId ?? null : null}>
                    <ActivityDisplaySettingsContext.Provider value={turn.key === searchTurnKey ? fullSearchSettings : displaySettings}>
                      <MemoTranscriptTurn turn={turn} activeSemiCompactGroupKey={unsettled && turn.key === liveActivity?.turnKey ? liveActivity.groupKey : null} suppressAssistantMetadata={unsettled} suppressCompletedWork={unsettled || earlierRunSegment} earlierRunSegment={earlierRunSegment} />
                    </ActivityDisplaySettingsContext.Provider>
                  </SearchTargetContext.Provider>
                </div>
              );
            })}
            {!renderAllTurns && flowSpacing.after > 0 && <div aria-hidden="true" className="virtual-transcript-spacer" style={{ height: flowSpacing.after }} />}
          </div>
        )}
        {!isStreaming && !historyLoading && !regenerateTargetId && <MessageBranchNavigation />}
        {isStreaming && (
          <div className="generation-status" aria-live="polite">
            <MoltenForgeGenerationSpinner />
            <GenerationStatusText status={generationStatus} />
          </div>
        )}
      </div>
    </section>
    </RegenerateTargetContext.Provider>
    </>
  );
});

function commandListText(commands: CommandInfo[]) {
  return commands.map((command) => `- \`/${command.name}\`${command.description ? ` — ${command.description}` : ""} *(${command.source})*`).join("\n");
}

