/**
 * The native OS alert is preferred (especially on Windows, where WebView audio
 * can be throttled while the app is in the background). Never play both tones.
 */
export async function playCompletionSound(
  playNative: () => Promise<boolean>,
  playFallback: () => Promise<void>,
): Promise<"native" | "fallback"> {
  try {
    if (await playNative()) return "native";
  } catch {
    // Unsupported platform or unavailable native audio: try Web Audio.
  }
  await playFallback();
  return "fallback";
}

/** A short, unobtrusive confirmation tone when an OS alert is unavailable. */
export async function playBrowserCompletionSound(): Promise<void> {
  const context = new AudioContext();
  try {
    if (context.state === "suspended") await context.resume();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(784, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(0.09, start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.onended = () => { void context.close(); };
    oscillator.start(start);
    oscillator.stop(start + 0.25);
  } catch (error) {
    await context.close();
    throw error;
  }
}
