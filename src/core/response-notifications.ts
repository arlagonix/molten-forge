/** Treat either native window focus or visible WebView focus as foreground.
 * Check the WebView on both sides of the asynchronous native query so a user
 * returning during that query does not receive a background alert. A native
 * query failure propagates to the caller, which skips completion alerts. */
export async function isCompletionForeground(
  readNativeFocus: () => Promise<boolean>,
  readWebviewFocus: () => boolean,
): Promise<boolean> {
  if (readWebviewFocus()) return true;
  const nativeFocused = await readNativeFocus();
  return nativeFocused || readWebviewFocus();
}

/** Foreground or interrupted runs should never produce a system toast. */
export function shouldNotifyForSettledRun({
  enabled, started, interrupted, providerAborted, focused,
}: {
  enabled: boolean;
  started: boolean;
  interrupted: boolean;
  providerAborted: boolean;
  focused: boolean;
}): boolean {
  return enabled && started && !interrupted && !providerAborted && !focused;
}

/** Sound is independent from the optional system toast setting. */
export function shouldPlayCompletionSound(params: Parameters<typeof shouldNotifyForSettledRun>[0]): boolean {
  return shouldNotifyForSettledRun(params);
}

/** Attention is independent of audio/toast preferences. Check again after the
 * asynchronous focus query so a new run cannot inherit an old completion. */
export async function requestBackgroundCompletionAttention(
  eligible: boolean,
  readForeground: () => Promise<boolean>,
  isIdle: () => boolean,
  requestAttention: () => Promise<void>,
): Promise<boolean> {
  if (!eligible || !isIdle() || await readForeground() || !isIdle()) return false;
  await requestAttention();
  return true;
}
