import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after } from "node:test";

// Execute production TypeScript helpers with Node; no React/WebView required.
const require = createRequire(import.meta.url);
const ts = require("typescript");
const dir = mkdtempSync(join(tmpdir(), "mf-tts-test-"));
for (const name of ["core", "playback", "store"]) {
  const source = readFileSync(fileURLToPath(new URL(`../src/modules/tts/${name}.ts`, import.meta.url)), "utf8");
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  writeFileSync(join(dir, `${name}.js`), output.outputText);
}
writeFileSync(join(dir, "provider.js"), "exports.outputSpeech = async () => { throw new Error('Unexpected audio request in store test'); };");
after(() => rmSync(dir, { recursive: true, force: true }));
const { DEFAULT_SPEECH_SETTINGS, normalizeSpeechSettings, speechBaseUrl, speechConfigured, parseSpeechCatalog, spokenText, speechChunks, finalSpeechCandidate, intermediateSpeechCandidate } = require(join(dir, "core.js"));
const { SpeechPlayback } = require(join(dir, "playback.js"));
const settings = { ...DEFAULT_SPEECH_SETTINGS, enabled: true, baseUrl: "http://localhost:8880/v1", model: "kokoro", voice: "af_heart" };
const wait = () => new Promise(resolve => setImmediate(resolve));
const candidate = (id, text = "Read this sentence.") => ({ id, text });
function deferred() { let resolve, reject; const promise = new Promise((r, j) => { resolve = r; reject = j; }); return { promise, resolve, reject }; }
function fakePart() {
  const end = deferred();
  return { done: end.promise, finish: end.resolve, fail: end.reject, stopped: false, paused: false, volume: 0,
    pause() { this.paused = true; }, async resume() { this.paused = false; }, stop() { this.stopped = true; end.resolve(); }, setVolume(v) { this.volume = v; } };
}

test("module disabled by default, valid URL/model/voice required for API, no credentials in settings", () => {
  assert.equal(speechConfigured(DEFAULT_SPEECH_SETTINGS), false);
  assert.equal(speechConfigured(settings), true);
  assert.equal(speechConfigured({ ...settings, voice: " " }), false);
  assert.equal(speechConfigured({ ...settings, engine: "system", baseUrl: "" }), true);
  const loaded = normalizeSpeechSettings({ ...settings, speed: 9, volume: -2, apiKey: "secret", scope: "garbage" });
  assert.equal(loaded.speed, 2); assert.equal(loaded.volume, 0); assert.equal(loaded.scope, "final"); assert.equal("apiKey" in loaded, false);
  assert.equal(speechBaseUrl("http://localhost:8880/v1/"), "http://localhost:8880/v1");
  for (const url of ["file:///test", "https://user:secret@host/v1", "https://host/v1?key=x", "https://host/v1#x", "invalid"]) assert.equal(speechBaseUrl(url), null);
});
test("speech module is opt-in even with configured voice and saved automatic chats", () => {
  const storePath = join(dir, "store.js");
  const persisted = new Map([["mf.tts.auto.v1", JSON.stringify(["saved-chat"])]]);
  globalThis.window = { localStorage: { getItem: k => persisted.get(k) ?? null, setItem: (k, v) => persisted.set(k, v) } };
  const reload = () => { delete require.cache[require.resolve(storePath)]; return require(storePath).speechModule; };
  try {
    assert.equal(DEFAULT_SPEECH_SETTINGS.enabled, false);
    assert.equal(reload().getSettings().enabled, false);
    persisted.set("mf.tts.settings.v1", JSON.stringify({ engine: "system", systemVoice: "voice" }));
    const disabled = reload();
    assert.equal(disabled.getSettings().enabled, false);
    assert.equal(disabled.autoEnabled("saved-chat"), true);
    assert.equal(speechConfigured(disabled.getSettings()), false);
    disabled.play(candidate("manual"));
    disabled.autoPlay(candidate("auto"), "saved-chat");
    disabled.update({ enabled: true });
    const enabled = reload();
    assert.equal(enabled.getSettings().enabled, true);
    assert.equal(speechConfigured(enabled.getSettings()), true);
    enabled.update({ enabled: false });
    assert.equal(reload().getSettings().enabled, false);
    assert.equal(normalizeSpeechSettings({ enabled: "true" }).enabled, false);
  } finally { delete require.cache[require.resolve(storePath)]; delete globalThis.window; }
});
test("model and voice catalogs accept standard data and common optional voice formats", () => {
  assert.deepEqual(parseSpeechCatalog({ data: [{ id: "tts", name: "Speech" }, { id: "tts" }] }, "models"), [{ id: "tts", label: "Speech" }]);
  assert.deepEqual(parseSpeechCatalog({ voices: ["af_heart", { id: "ru", name: "Russian" }, { voice_id: "en" }] }, "voices"), [{ id: "af_heart", label: "af_heart" }, { id: "ru", label: "Russian" }, { id: "en", label: "en" }]);
  assert.deepEqual(parseSpeechCatalog(["a", "b"], "voices").map(v => v.id), ["a", "b"]);
  assert.throws(() => parseSpeechCatalog({ error: "not available" }, "voices"));
});
test("speech strips fences, Markdown presentation, preserves prose and Cyrillic", () => {
  const md = "# Привет\n\n**Hello** [docs](https://host)\n```js\nconsole.log('secret code')\n```\n~~~sh\nrm x\n~~~\n- End.";
  const result = spokenText(md, true);
  assert.match(result, /Привет/); assert.match(result, /Hello docs/); assert.match(result, /End\./);
  assert.doesNotMatch(result, /console|rm x|https:|```|\*\*/);
  assert.match(spokenText(md, false), /console/);
  assert.equal(spokenText("```\nonly code\n```", true), "");
});
test("chunking respects length bounds and never splits surrogate pairs", () => {
  const value = "Sentence one. Sentence two. " + "😀".repeat(1000);
  const chunks = speechChunks(value, 301);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every(s => s.length <= 301 && !/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/.test(s)));
  assert.equal(chunks.join("").replace(/\s/g, ""), value.replace(/\s/g, ""));
});
test("only successful finalized assistant prose is eligible for automatic playback", () => {
  const msg = { role: "assistant", stopReason: "stop", content: [{ type: "thinking", thinking: "secret" }, { type: "text", text: "Done." }] };
  assert.deepEqual(finalSpeechCandidate(msg, "m1"), { id: "m1", text: "Done." });
  for (const stopReason of ["error", "aborted", "length", "toolUse"]) assert.equal(finalSpeechCandidate({ ...msg, stopReason }, "m1"), null);
  assert.equal(finalSpeechCandidate({ ...msg, content: [...msg.content, { type: "toolCall" }] }, "m1"), null);
  assert.deepEqual(intermediateSpeechCandidate({ ...msg, stopReason: "toolUse" }, "m2"), { id: "m2", text: "Done." });
  assert.equal(finalSpeechCandidate({ ...msg, role: "toolResult" }, "m1"), null);
});
test("one player supports pause, resume, live volume, stop", async () => {
  const part = fakePart(); const player = new SpeechPlayback(async () => part);
  player.play(candidate("a"), settings, ""); await wait();
  assert.equal(player.getSnapshot().phase, "playing");
  await player.toggle(); assert.equal(player.getSnapshot().phase, "paused"); assert.equal(part.paused, true);
  await player.toggle(); assert.equal(player.getSnapshot().phase, "playing");
  player.setVolume(35); assert.equal(part.volume, 35);
  player.stop(); assert.equal(part.stopped, true); assert.equal(player.getSnapshot().phase, "idle");
});
test("late response after cancellation is discarded and cannot replace new playback", async () => {
  const pending = deferred(); const old = fakePart(); const next = fakePart();
  const player = new SpeechPlayback(async (text) => text === "old" ? pending.promise : next);
  player.play(candidate("a", "old"), settings, "");
  player.play(candidate("b", "new"), settings, ""); await wait();
  pending.resolve(old); await wait();
  assert.equal(old.stopped, true); assert.equal(next.stopped, false); assert.equal(player.getSnapshot().id, "b");
  player.stop();
});
test("automatic queue serializes, manual playback wins and clears queued work", async () => {
  const parts = [];
  const player = new SpeechPlayback(async (text) => { const part = fakePart(); parts.push({ text, part }); return part; });
  player.play(candidate("a", "First"), settings, "", true);
  player.play(candidate("b", "Second"), settings, "", true);
  await wait(); assert.equal(parts.length, 1);
  parts[0].part.finish(); await wait(); assert.equal(parts.length, 2); assert.equal(parts[1].text, "Second");
  player.play(candidate("c", "Third"), settings, "", true);
  player.play(candidate("manual", "Manual"), settings, ""); await wait();
  assert.equal(parts[1].part.stopped, true); assert.equal(parts.length, 3); assert.equal(parts[2].text, "Manual");
  player.play(candidate("d", "Background"), settings, "", true);
  player.stopAutomatic(); assert.equal(player.getSnapshot().id, "manual");
  parts[2].part.finish(); await wait(); assert.equal(parts.length, 3); assert.equal(player.getSnapshot().phase, "idle");
});
test("stopping automatic work discards queued audio and errors surface without stuck state", async () => {
  const pending = deferred(); let calls = 0;
  const player = new SpeechPlayback(async () => { calls++; return pending.promise; });
  player.play(candidate("a"), settings, "", true); player.play(candidate("b"), settings, "", true);
  player.stopAutomatic(); pending.reject(new Error("server down")); await wait();
  assert.equal(calls, 1); assert.equal(player.getSnapshot().phase, "idle");
  const errorPlayer = new SpeechPlayback(async () => { throw new Error("HTTP 401"); });
  errorPlayer.play(candidate("error"), settings, ""); await wait(); assert.equal(errorPlayer.getSnapshot().error, "HTTP 401");
  errorPlayer.stop(); assert.equal(errorPlayer.getSnapshot().phase, "idle");
});


test("form API only needs a full URL and voice; existing settings default to OpenAI format", () => {
  const form = normalizeSpeechSettings({ enabled: true, apiFormat: "form", baseUrl: "https://example.com/api/tts/v1", voice: "liza-higgs" });
  assert.equal(speechConfigured(form), true);
  assert.equal(speechConfigured({ ...form, voice: "" }), false);
  assert.equal(speechConfigured({ ...form, apiFormat: "openai" }), false);
  assert.equal(normalizeSpeechSettings({}).apiFormat, "openai");
});
test("endpoint and format edits preserve API key but invalidate model/voice; model changes invalidate voice", () => {
  const persisted = new Map();
  globalThis.window = { localStorage: { getItem: k => persisted.get(k) ?? null, setItem: (k, v) => persisted.set(k, v) } };
  try {
    const { speechModule } = require(join(dir, "store.js"));
    speechModule.setApiKey("test-secret");
    speechModule.update({ baseUrl: "https://example.com/v1" });
    speechModule.update({ model: "first" });
    speechModule.update({ voice: "v1" });
    speechModule.update({ model: "second" });
    assert.equal(speechModule.getSettings().voice, "");
    speechModule.update({ voice: "v2" });
    speechModule.update({ baseUrl: "https://example.org/v1" });
    assert.equal(speechModule.getApiKey(), "test-secret");
    assert.equal(speechModule.getSettings().model, "");
    assert.equal(speechModule.getSettings().voice, "");
    speechModule.update({ apiFormat: "form" });
    assert.equal(speechModule.getApiKey(), "test-secret");
    speechModule.update({ baseUrl: "" });
    assert.equal(speechModule.getApiKey(), "test-secret");
    assert.ok([...persisted.values()].every(value => !value.includes("test-secret")));
    speechModule.setApiKey("");
    assert.equal(speechModule.getApiKey(), "");
  } finally { delete globalThis.window; }
});
