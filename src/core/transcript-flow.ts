import { isRenderableTranscriptItem, isUserShellItem, type TranscriptTurn } from "./chat-logic";

/** Unmounted rows occupy estimated space. Mounted rows occupy their actual DOM
 * height, so stale estimates cannot overlap adjacent mounted turns. Offsets
 * include TanStack's scrollMargin; totalSize does not. */
export function transcriptFlowSpacing(
  rows: readonly { start: number; end: number }[],
  scrollMargin: number,
  totalSize: number,
) {
  let previousEnd = scrollMargin;
  const before = rows.map((row) => {
    const gap = Math.max(0, row.start - previousEnd);
    previousEnd = row.end;
    return gap;
  });
  return { before, after: Math.max(0, totalSize - (previousEnd - scrollMargin)) };
}

/** Avoid estimated row placement entirely for small conversations. */
export function shouldRenderAllTurns(count: number) {
  return count <= 24;
}

/** Keep the actual live tail mounted even if the estimated viewport lags.
 * Reader-owned virtual ranges are deliberately left alone. */
export function includeTranscriptTail(indexes: number[], count: number, followLatest: boolean): number[] {
  if (!followLatest || count === 0) return indexes;
  const tail = count - 1;
  if (indexes.includes(tail)) return indexes;
  return [...indexes, tail].sort((a, b) => a - b);
}

/** Only omitted Markdown blocks contribute estimated spacer heights. Mounted
 * blocks use their real DOM height, even while editor measurements are stale. */
export function markdownFlowSpacing(offsets: readonly number[], start: number, visibleCount: number) {
  const count = Math.max(0, offsets.length - 1);
  const first = Math.max(0, Math.min(count, start));
  const end = Math.max(first, Math.min(count, first + visibleCount));
  return {
    before: offsets[first] ?? 0,
    after: Math.max(0, (offsets[count] ?? 0) - (offsets[end] ?? 0)),
  };
}

/** Hidden WebViews can briefly report zero-sized mounted rows. Keep valid
 * estimates until their real geometry returns. */
export function stableTranscriptRowHeight(rawHeight: number, fallback: number) {
  if (Number.isFinite(rawHeight) && rawHeight > 0) return rawHeight;
  return Number.isFinite(fallback) && fallback > 0 ? fallback : 64;
}

/** Visual spacing follows the user/agent boundary, not Pi run IDs. Agent
 * runs and independent extension events can follow each other without a new
 * user prompt. Include the padding in measured heights and virtual estimates. */
export function transcriptTurnGap(turns: readonly TranscriptTurn[], index: number): number {
  if (index <= 0 || index >= turns.length) return 0;
  const turn = turns[index];
  const previous = turns[index - 1];
  return turn.userItems.length || turn.agentItems.some(isUserShellItem) || previous.agentItems.some(isUserShellItem) || (previous.userItems.length && !previous.agentItems.length) ? 32 : 8;
}

/** Drop empty assistant-only segments before virtualization, not in CSS.
 * Keep user turns and the actual Pi metadata on remaining turns intact. */
export function renderableTranscriptTurns(turns: readonly TranscriptTurn[]): TranscriptTurn[] {
  return turns.filter(turn => turn.userItems.length > 0 || turn.agentItems.some(isRenderableTranscriptItem));
}
