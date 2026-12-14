import { turnResponseDurationMs, groupTranscriptItems, segmentRuntimeGroupItems, isRuntimeTranscriptItem, type TranscriptGroup, type TranscriptItem, type TranscriptTurn } from "./chat-logic";

export type TimelineMode = "compact" | "semi-compact" | "full";

/** Keep the preference independent of Pi's existing per-activity expansion settings. */
export function readTimelineMode(storage: Pick<Storage, "getItem">, key: string): TimelineMode {
  try {
    const stored = storage.getItem(key);
    return stored === "full" || stored === "semi-compact" ? stored : "compact";
  }
  catch { return "compact"; }
}

export type CompactActivityGroup =
  | { kind: "activity"; key: string; items: TranscriptItem[]; blocks: TranscriptItem[][] }
  | { kind: "single"; item: TranscriptItem };

/**
 * One activity disclosure spans adjacent canonical runtime phases, stopping at
 * any non-runtime item (including maintenance and retry). Its independent
 * bordered child blocks preserve the existing smart thinking/tool boundaries
 * and the explicit Pi parallel batches. This never modifies execution groups.
 */
export function groupCompactActivityGroups(groups: readonly TranscriptGroup[]): CompactActivityGroup[] {
  const result: CompactActivityGroup[] = [];
  let blocks: TranscriptItem[][] = [];
  const flush = () => {
    if (!blocks.length) return;
    const items = blocks.flat();
    // An extension-only episode needs no second disclosure around its already
    // expandable rows. Mixed model activity still uses the normal Used group.
    if (items.every(item => item.extensionMessage === true)) {
      for (const item of items) result.push({ kind: "single", item });
    } else {
      result.push({ kind: "activity", key: `compact-${items[0].id}`, items, blocks });
    }
    blocks = [];
  };

  const addRuntimeBlocks = (items: TranscriptItem[]) => {
    let current: TranscriptItem[] = [];
    let hasTools = false;
    const flushBlock = () => {
      if (current.length) blocks.push(current);
      current = [];
      hasTools = false;
    };
    for (const segment of segmentRuntimeGroupItems(items)) {
      if (segment.kind === "parallel-tools") {
        // Leading Thinking belongs to the first explicit parallel batch.
        // The next batch always receives its own visual container.
        if (hasTools) flushBlock();
        current.push(...segment.items);
        flushBlock();
      } else {
        current.push(segment.item);
        if (segment.item.kind === "tool" || segment.item.extensionMessage === true) hasTools = true;
      }
    }
    flushBlock();
  };

  for (const group of groups) {
    if (group.kind === "runtime") {
      addRuntimeBlocks(group.items);
    } else if (isRuntimeTranscriptItem(group.item)) {
      blocks.push([group.item]);
    } else {
      flush();
      result.push({ kind: "single", item: group.item });
    }
  }
  flush();
  return result;
}


/** The live activity at the frontier of Pi's current run. Completed tools
 * remain visible between calls; only prose/maintenance/retry/user boundaries
 * or agent settlement collapse the episode, except a retry within the same run. Never reopen historical turns. */
export function activeSemiCompactActivity(
  turns: readonly TranscriptTurn[], isStreaming: boolean,
): { turnKey: string; groupKey: string } | null {
  if (!isStreaming || !turns.length) return null;
  const turn = turns[turns.length - 1];
  if (turn.independentEvent || !turn.agentItems.length) return null;
  const groups = groupCompactActivityGroups(groupTranscriptItems(turn.agentItems));
  // Retry notices are separate rows, but a retry is not a completed phase.
  // Preserve the immediately preceding live episode until Pi resumes or settles.
  let index = groups.length - 1;
  while (index >= 0) {
    const group = groups[index];
    if (group.kind === "activity") return { turnKey: turn.key, groupKey: group.key };
    if (group.item.kind !== "retry") break;
    index--;
  }
  return null;
}

/** Fold completed Thinking/tool activity and intermediate prose, even when
 * Pi finishes without a final text message (thinking-only, tool-only, abort).
 * Retain the final assistant answer, if any, and all trailing terminal notices
 * outside the disclosure. A tool failure does not itself break a turn. */
export function splitCompletedWork(items: readonly TranscriptItem[]): {
  earlier: TranscriptItem[];
  visible: TranscriptItem[];
} | null {
  // An extension-only turn is a notification, not a completed model run.
  let lastModelActivity = -1;
  let lastActivity = -1;
  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    if (isRuntimeTranscriptItem(item)) {
      lastActivity = index;
      if (item.extensionMessage !== true) lastModelActivity = index;
    }
  }
  if (lastModelActivity < 0) return null;

  // A final answer must follow the last runtime activity, otherwise it is
  // intermediate prose that belongs in the collapsed details.
  let visibleFrom = lastActivity + 1;
  for (let index = items.length - 1; index > lastModelActivity; index--) {
    // A trailing extension notification must never hide the final answer.
    if (items[index].kind === "assistant") {
      visibleFrom = index;
      break;
    }
  }
  return { earlier: items.slice(0, visibleFrom), visible: items.slice(visibleFrom) };
}

/** Do not automatically hide already-delivered prose on a stopped turn.
 * Keep chronological activity and allow an explicit manual fold instead. */
export function keepInterruptedWorkOpen(earlier: readonly TranscriptItem[], items: readonly TranscriptItem[]): boolean {
  return earlier.some(item => item.kind === "assistant" && item.text.trim().length > 0)
    && items.some(item => item.state === "interrupted" || item.modelStopReason === "aborted");
}

/** Animate only the automatic live-to-settled work fold. Historical
 * disclosures, mode switches and manual expansion must never animate. */
export function shouldAnimateCompletedWork(wasUnsettled: boolean, isUnsettled: boolean, hasWork: boolean): boolean {
  return wasUnsettled && !isUnsettled && hasWork;
}

/** Never surface "Worked for" for an unsettled Pi run (including turns
 * produced by Steer while the same run is still in progress). */
export function completedWorkDisclosure(
  items: readonly TranscriptItem[], mode: TimelineMode, isUnsettledRunTurn: boolean,
): ReturnType<typeof splitCompletedWork> {
  return mode === "full" || isUnsettledRunTurn ? null : splitCompletedWork(items);
}

/** A folded prefix has no visible assistant message to own its footer. Keep
 * its real request metadata beside the disclosure. Never manufacture model
 * metadata for an extension event. */
export function completedWorkFooter(
  turn: TranscriptTurn, work: ReturnType<typeof splitCompletedWork>, request: TranscriptItem | undefined,
): { item: TranscriptItem; durationMs?: number } | undefined {
  if (!work || !request) return undefined;
  if (work.earlier.some(item => item.id === request.id)) {
    return { item: request, durationMs: turnResponseDurationMs(turn) };
  }
  return undefined;
}

/** Pi Steer can create multiple user turns without completing the active run.
 * Mark the full suffix beginning with the run's first prompt as unsettled. */
export function firstUnsettledTurnIndex(turns: readonly TranscriptTurn[], firstUserId: string | null): number {
  return firstUserId ? turns.findIndex((turn) => turn.userItems.some((item) => item.id === firstUserId)) : -1;
}

export function isUnsettledWorkTurn(
  index: number, firstRunIndex: number, lastIndex: number, isStreaming: boolean,
): boolean {
  return isStreaming && (firstRunIndex >= 0 ? index >= firstRunIndex : index === lastIndex);
}

/** Explicit run identity wins over the old newest-user heuristic. A run can
 * begin without any new user message. Idle notices never become live work. */
export function isLiveActivityTurn(turn: TranscriptTurn, activeRunId: string | null, legacyUnsettled: boolean): boolean {
  if (turn.independentEvent) return false;
  if (typeof turn.runId === "string") return turn.runId === activeRunId;
  return activeRunId === null && legacyUnsettled;
}

/** Earlier Steer segments stay chronological and unfolded. Only the final
 * segment owns the whole-run disclosure/duration. */
export function lastTurnIndexByRun(turns: readonly TranscriptTurn[]): Map<string, number> {
  const last = new Map<string, number>();
  turns.forEach((turn, index) => { if (typeof turn.runId === "string") last.set(turn.runId, index); });
  return last;
}

export type CompactActivitySummary = {
  label: string;
  running: boolean;
  errors: number;
  interrupted: number;
};

/**
 * Count each tool in first-use order, followed by the number of Thinking blocks.
 * Failure counts remain in the model for individual tool detail/status handling;
 * collapsed disclosures intentionally do not display a separate "N failed" badge.
 */
export function summarizeCompactActivity(items: readonly TranscriptItem[]): CompactActivitySummary {
  const counts = new Map<string, number>();
  let thoughts = 0;
  let running = false;
  let errors = 0;
  let interrupted = 0;
  for (const item of items) {
    if (item.kind === "tool" && item.runtimeRole === "session-maintenance") continue;
    if (!isRuntimeTranscriptItem(item)) continue;
    if (item.kind === "thinking") thoughts++;
    else {
      const name = item.extensionMessage === true ? "Extension" : (item.title || "Tool").trim() || "Tool";
      const label = name.toLowerCase() === "bash" ? "Bash" : name[0].toUpperCase() + name.slice(1);
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    if (item.state === "running") running = true;
    if (item.state === "error") errors++;
    if (item.state === "interrupted") interrupted++;
  }
  const parts = [...counts].map(([name, count]) => `${count} ${name}`);
  if (thoughts) parts.push(`${thoughts} Thinking`);
  const label = `${running ? "Using" : "Used"} ${parts.join(", ") || "0 Thinking"}`;
  return { label, running, errors, interrupted };
}
