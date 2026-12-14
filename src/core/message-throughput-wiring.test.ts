import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const app = readFileSync(fileURLToPath(new URL("../App.tsx", import.meta.url)), "utf8");
const css = readFileSync(fileURLToPath(new URL("../styles.css", import.meta.url)), "utf8");
const logic = readFileSync(fileURLToPath(new URL("./chat-logic.ts", import.meta.url)), "utf8");

describe("assistant throughput wiring", () => {
  it("uses only Pi output token usage, duration and stop reason in restored and live messages", () => {
    const history = app.slice(app.indexOf("function historyToTranscript("), app.indexOf("const discoverProjects", app.indexOf("function historyToTranscript(")));
    const end = app.slice(app.indexOf('case "message_end"'), app.indexOf('case "tool_execution_start"'));
    expect(history).toContain("modelOutputTokens: message.usage?.output");
    expect(history).toContain("modelDurationMs: validPiModelDurationMs(message.durationMs)");
    expect(history).toContain("modelStopReason: message.stopReason");
    expect(end).toContain("modelOutputTokens: record.message?.usage?.output");
    expect(end).toContain("modelDurationMs: validPiModelDurationMs(record.message?.durationMs)");
    expect(end).toContain("modelStopReason: record.message?.stopReason");
    expect(logic).toContain("modelOutputTokens?: number");
  });

  it("shares a request identity across runtime rows and uses authoritative conversation items in the popup", () => {
    const history = app.slice(app.indexOf("function historyToTranscript("), app.indexOf("const discoverProjects", app.indexOf("function historyToTranscript(")));
    const end = app.slice(app.indexOf('case "message_end"'), app.indexOf('case "tool_execution_start"'));
    expect(history).toMatch(/const modelRequestId = `history-request-\$\{messageIndex\}`/);
    expect(history).toMatch(/const runtimeMetadata = [^\n]+\{\s*modelRequestId,/);
    expect(end).toMatch(/const assistantMeta = \{\s*modelRequestId: activeToolBatchId\.current/);
    expect(end).toMatch(/const \{ state: _state, \.\.\.metadata \} = assistantMeta/);
    expect(app).toMatch(/averageConversationTps\(items\)/);
    expect(app).toMatch(/useMemo<ContextUsageDetails>\(\(\) => \(\{\s*averageTps,/);
  });

  it("does not persist throughput or measure streaming deltas", () => {
    expect(app).not.toContain("assistantFirstDeltaAtRef");
    expect(app).not.toContain("assistantThroughputRef");
    expect(app).not.toContain("storeAssistantThroughput");
    expect(app).not.toContain("readAssistantThroughput");
    expect(app).not.toContain("assistantThroughputKey");
    expect(app).not.toContain("tokensPerSecond:");
  });

  it("renders computed model · tok/s · date using authoritative Pi metrics", () => {
    const body = app.slice(app.indexOf("function MessageMetadata"), app.indexOf("function Transcript(", app.indexOf("function MessageMetadata")));
    expect(body).toContain("assistantTokensPerSecond(item.modelOutputTokens, item.modelDurationMs, item.modelStopReason,");
    const model = body.indexOf('className="message-metadata-model"');
    const speed = body.indexOf('className="message-metadata-tps"');
    const time = body.indexOf("<time title={fullDate}");
    expect(model).toBeGreaterThan(-1);
    expect(speed).toBeGreaterThan(model);
    expect(time).toBeGreaterThan(speed);
    expect(css).toMatch(/\.message-metadata-tps\s*\{\s*white-space:\s*nowrap/);
  });
});
