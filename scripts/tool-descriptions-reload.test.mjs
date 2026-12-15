import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const ts = createRequire(import.meta.url)('typescript');

// Exercise the actual App lifecycle handlers with a mocked Pi boundary,
// without mounting the Tauri UI or launching a real Pi process.
const source = ts.createSourceFile('App.tsx', readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const names = new Set(['changeToolDescriptions', 'restartPi', 'connect', 'startPiAndSync']);
const handlers = [];
function visit(node) {
  if (ts.isFunctionDeclaration(node) && names.has(node.name?.text)) handlers.push(node.getText(source));
  ts.forEachChild(node, visit);
}
visit(source);
assert.equal(handlers.length, names.size);
const compiled = ts.transpileModule(handlers.join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
test('tool-description module is opt-in and restores explicit saved choices', () => {
  let reader, storageKey, initializer;
  function find(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === 'getStoredBoolean') reader = node.getText(source);
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'TOOL_DESCRIPTIONS_STORAGE_KEY') storageKey = node.getText(source);
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === '[preferToolDescriptions, setPreferToolDescriptions]') initializer = node.initializer.getText(source);
    ts.forEachChild(node, find);
  }
  find(source);
  assert.ok(reader && storageKey && initializer);
  const evaluate = new Function('window', 'useState', ts.transpileModule(`${reader}\nconst ${storageKey};\nreturn ${initializer};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText);
  const init = value => evaluate({ localStorage: { getItem: () => value } }, fn => fn());
  for (const value of [null, 'false', 'invalid', 'TRUE']) assert.equal(init(value), false);
  assert.equal(init('true'), true);
  assert.equal(evaluate({ localStorage: { getItem: () => { throw new Error('unavailable'); } } }, fn => fn()), false);
});
function setup({ value = true, connected = true, busy = false, incognito = false, confirmed = true } = {}) {
  const calls = [];
  const noop = () => {};
  const ref = current => ({ current });
  const state = {
    preferToolDescriptions: value, connected, connecting: false, switchingFolder: false,
    runtimeBusyForNavigation: () => busy, incognitoRef: ref(incognito), window: { confirm: () => confirmed },
    inputBlockCountRef: ref(0), isStreamingRef: ref(false), directBashRunningRef: ref(false),
    lastCwd: ref('/repo'), cwd: '/repo', activeSessionPathRef: ref('/old.jsonl'), activeSessionPath: '/old.jsonl',
    beginInputBlock: () => calls.push('block'), endInputBlock: () => calls.push('unblock'),
    saveVisibleViewport: noop, cancelScheduledLiveContextRefresh: noop,
    preserveChatViewportThroughSettingsChange: fn => fn(), setPreferToolDescriptions: next => calls.push(['preference', next]),
    sendRecordAndWait: async record => ({ success: true, data: record.type === 'get_state' && !incognito ? { sessionFile: '/active.jsonl' } : {} }),
    requestHistorySnapshot: async () => ({ success: true }), INTERRUPT_SYNC_TIMEOUT_MS: 100, HISTORY_SYNC_TIMEOUT_MS: 100,
    invoke: async (name, args) => { calls.push([name, args]); return name === 'start_pi' ? { pid: 123 } : '1.0'; },
    rejectPendingRpcResponses: noop, setConnected: noop, frozenTranscriptItemsRef: ref(null), setFrozenTranscriptItems: noop,
    extensionPrompts: ref({ clear: () => calls.push("clear extension prompts") }),
    setExtensionDialog: dialog => calls.push(["extension dialog", dialog]),
    setStreamingState: noop, setBashRunningState: noop, setGenerationStatus: noop, setTimeout: fn => fn(),
    switchSessionAndResync: async path => calls.push(['restore', path]), setPiVersion: noop,
    setRuntimeIncognito: noop, setConnecting: noop, setStartupError: noop, recentPiStderrRef: ref([]),
    setCwd: noop, restoreOnNextHistoryRef: ref(false), setHistoryLoading: noop, setSessionsLoading: noop, setSessionsError: noop,
    itemsRef: ref([]), setItems: noop, setAutoScrollMode: noop, clearReaderScrollLock: noop, activePiPidRef: ref(null), preferredThinkingRef: ref(null),
    refreshSessions: async () => {}, projectSwitchInFlightRef: ref(false),
    setExtensionNotice: notice => { throw new Error(notice.message); },
  };
  const handlers = new Function(...Object.keys(state), `${compiled}\nreturn { changeToolDescriptions };`)(...Object.values(state));
  return { ...handlers, calls };
}
for (const value of [true, false]) {
  test(`toggle ${!value} → ${value} restarts with the new value, then restores the authoritative session`, async () => {
    const h = setup({ value: !value });
    await h.changeToolDescriptions(value);
    assert.deepEqual(h.calls, ['block', ['preference', value], ['stop_pi', undefined], 'clear extension prompts', ['extension dialog', null], ['start_pi', { cwd: '/repo', approve_project: true, use_diff_extension: true, use_tool_descriptions: value, incognito: false }], ['restore', '/active.jsonl'], ['check_pi', undefined], 'unblock']);
  });
}
test('busy runtime and cancelled incognito restart leave preference and process unchanged', async () => {
  for (const options of [{ busy: true }, { incognito: true, confirmed: false }]) {
    const h = setup(options); await h.changeToolDescriptions(false); assert.deepEqual(h.calls, []);
  }
});
test('disconnected toggle only stores preference for next startup', async () => {
  const h = setup({ connected: false }); await h.changeToolDescriptions(false); assert.deepEqual(h.calls, [['preference', false]]);
});
