import { useEffect, useState } from "react";
import { retryCountdownLabel, retrySecondsRemaining, type RetryCountdown } from "../core/retry-countdown";

/** Keep timer ticks local to the retry row/status, not the transcript or App. */
export function useRetryCountdownLabel(countdown: RetryCountdown): string {
  const deadline = countdown.deadlineMs;
  const [sample, setSample] = useState(() => ({ deadline, now: Date.now() }));
  useEffect(() => {
    if (deadline === undefined) return;
    let timer: number | undefined;
    const tick = () => {
      const now = Date.now();
      setSample({ deadline, now });
      const seconds = retrySecondsRemaining(deadline, now);
      if (seconds > 0) timer = window.setTimeout(tick, Math.max(1, deadline - now - (seconds - 1) * 1000));
    };
    const refresh = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      tick();
    };
    tick();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [deadline]);
  return retryCountdownLabel(countdown, sample.deadline === deadline ? sample.now : Date.now());
}
