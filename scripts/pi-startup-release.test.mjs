import assert from 'node:assert/strict';
import { test } from 'node:test';
import extension, { fetchPiStartupRelease } from '../src/pi/molten-forge-diff-extension.js';

test('reads Pi official release metadata without invoking an updater', async () => {
  let calls = 0;
  const release = await fetchPiStartupRelease(async (url, options) => {
    calls++;
    assert.equal(url, 'https://pi.dev/api/latest-version');
    assert.equal(options.headers.accept, 'application/json');
    assert.ok(options.signal instanceof AbortSignal);
    return { ok: true, json: async () => ({ ok: true, version: '1.7.0', packageName: '@earendil-works/pi-coding-agent', note: ' Release note ' }) };
  }, {});
  assert.equal(calls, 1);
  assert.deepEqual(release, { version: '1.7.0', note: 'Release note' });
});

test('respects Pi offline and version-check opt-outs', async () => {
  const fetcher = () => assert.fail('Network access disabled');
  for (const env of [{ PI_OFFLINE: '1' }, { PI_SKIP_VERSION_CHECK: '1' }]) {
    assert.equal(await fetchPiStartupRelease(fetcher, env), undefined);
  }
});

test('network and invalid response failures are silent', async () => {
  for (const fetcher of [async () => { throw new Error('offline'); }, async () => ({ ok: false }), async () => ({ ok: true, json: async () => null }), async () => ({ ok: true, json: async () => ({ version: 17 }) })]) {
    assert.equal(await fetchPiStartupRelease(fetcher, {}), undefined);
  }
});

test('startup check sends only a standard status event, never a message or a tool call', async () => {
  const previous = globalThis.fetch;
  const offline = process.env.PI_OFFLINE;
  const skip = process.env.PI_SKIP_VERSION_CHECK;
  delete process.env.PI_OFFLINE;
  delete process.env.PI_SKIP_VERSION_CHECK;
  let count = 0;
  globalThis.fetch = async () => { count++; return {ok: true, json: async () => ({version: '1.7.0'})}; };
  try {
    const hooks = new Map();
    const statuses = [];
    extension({ on: (name, fn) => hooks.set(name, fn), appendEntry: () => assert.fail('No history entry') });
    const ctx = { ui: { setStatus: (...args) => statuses.push(args) } };
    hooks.get('session_start')({}, ctx);
    await new Promise(resolve => setImmediate(resolve));
    hooks.get('session_start')({}, ctx);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(count, 1);
    assert.deepEqual(statuses, Array(2).fill(['molten-forge.pi-release', '{"version":"1.7.0"}']));
  } finally {
    globalThis.fetch = previous;
    if (offline === undefined) delete process.env.PI_OFFLINE; else process.env.PI_OFFLINE = offline;
    if (skip === undefined) delete process.env.PI_SKIP_VERSION_CHECK; else process.env.PI_SKIP_VERSION_CHECK = skip;
  }
});
