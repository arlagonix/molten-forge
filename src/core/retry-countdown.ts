/** Display-only countdown derived from Pi's scheduled delay, never a retry trigger. */
export type RetryCountdown = { label: string; deadlineMs?: number; separator: string };

export function retryDeadlineMs(delayMs: number, nowMs: number): number | undefined {
  return Number.isFinite(delayMs) && delayMs > 0 ? nowMs + delayMs : undefined;
}

export function retrySecondsRemaining(deadlineMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000));
}

export function retryCountdownLabel(countdown: RetryCountdown, nowMs: number): string {
  return countdown.deadlineMs === undefined ? countdown.label
    : `${countdown.label}${countdown.separator}${retrySecondsRemaining(countdown.deadlineMs, nowMs)}s`;
}
