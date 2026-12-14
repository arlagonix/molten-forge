/** Average output throughput for one Pi model request, including TTFT.
 * Both usage.output and durationMs come from Pi and survive session reloads.
 * No measurement or persistence is needed in the UI.
 */
export function assistantTokensPerSecond(
  outputTokens: unknown,
  durationMs: unknown,
  stopReason?: unknown,
  interrupted = false,
): number | undefined {
  if (stopReason === "error" && !interrupted) return undefined;
  if (typeof outputTokens !== "number" || !Number.isFinite(outputTokens) || outputTokens <= 0) return undefined;
  if (typeof durationMs !== "number" || !Number.isFinite(durationMs) || durationMs <= 0) return undefined;
  const tps = outputTokens / (durationMs / 1000);
  return Number.isFinite(tps) && tps > 0 ? Math.round(tps * 10) / 10 : undefined;
}

export function formatAssistantTps(value: number | undefined): string {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? `${value.toFixed(1)} tok/s`
    : "";
}

/** Conversation-wide throughput from the same Pi request metadata as the
 * individual message footer. Several transcript rows may represent one request.
 * Never use agent-run or tool-execution duration for this calculation. */
export function averageConversationTps(items: readonly {
  id: string;
  modelRequestId?: string;
  modelOutputTokens?: number;
  modelDurationMs?: number;
  modelStopReason?: string;
  state?: string;
}[]): number | undefined {
  const counted = new Set<string>();
  let totalTokens = 0;
  let totalDurationMs = 0;
  for (const item of items) {
    const { modelOutputTokens: tokens, modelDurationMs: duration } = item;
    if (tokens === undefined || duration === undefined) continue;
    const id = item.modelRequestId ?? item.id;
    if (counted.has(id) || assistantTokensPerSecond(tokens, duration, item.modelStopReason, item.state === "interrupted") === undefined) continue;
    counted.add(id);
    totalTokens += tokens;
    totalDurationMs += duration;
  }
  return assistantTokensPerSecond(totalTokens, totalDurationMs);
}
