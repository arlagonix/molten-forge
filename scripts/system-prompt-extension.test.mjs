import assert from 'node:assert/strict';
import { test } from 'node:test';
import extension from '../src/pi/molten-forge-diff-extension.js';
function command() {
  const registered = new Map();
  extension({registerCommand: (name, value) => registered.set(name, value), on: () => {}});
  return registered.get('mf-system-prompt').handler;
}
test('reads Pi prompt verbatim without sending a user message or persisting it', async () => {
  const statuses = [];
  const prompt = 'System\n\n<instructions>\nТекст\n</instructions>\r\n';
  await command()('request-1', {getSystemPrompt: () => prompt, ui: {setStatus: (...args) => statuses.push(args)}});
  assert.deepEqual(statuses, [['mf-system-prompt:request-1', JSON.stringify({prompt})]]);
});
test('reports incompatible Pi versions and invalid prompt values', async () => {
  for (const getSystemPrompt of [undefined, () => 12, () => { throw new Error('unavailable'); }]) {
    const statuses = [];
    await command()('request-2', {getSystemPrompt, ui: {setStatus: (...args) => statuses.push(args)}});
    assert.equal(statuses.length, 1);
    assert.equal(typeof JSON.parse(statuses[0][1]).error, 'string');
  }
});
test('rejects invalid request IDs without inspecting the prompt', async () => {
  await command()('not a request id', {getSystemPrompt: () => assert.fail('unexpected prompt read'), ui: {setStatus: () => assert.fail('unexpected status')}});
});

test('records a single native lifecycle boundary pair across retries and independent later runs', () => {
  const hooks = new Map(); const entries = [];
  extension({on: (name, handler) => hooks.set(name, handler), appendEntry: (type, data) => entries.push({type,data})});
  const emit = (name) => hooks.get(name)?.({});
  emit('session_start'); emit('agent_start'); emit('agent_end'); emit('agent_start'); emit('agent_settled');
  emit('agent_settled'); emit('agent_start'); emit('agent_settled');
  assert.deepEqual(entries.map(e => e.data.phase), ['start','settled','start','settled']);
  assert.ok(entries.every(e => e.type === 'molten-forge.agent-run.v1' && Number.isFinite(e.data.timestamp)));
  assert.equal(entries[0].data.id, entries[1].data.id);
  assert.equal(entries[2].data.id, entries[3].data.id);
  assert.notEqual(entries[0].data.id, entries[2].data.id);
});

test('session switches reset unmatched lifecycle state and metadata failures never block execution', () => {
  const hooks = new Map(); const entries = [];
  extension({on: (name, handler) => hooks.set(name, handler), appendEntry: (type, data) => entries.push({type,data})});
  const emit = name => hooks.get(name)?.({});
  emit('agent_start'); emit('session_shutdown'); emit('session_start'); emit('agent_settled');
  emit('agent_start'); emit('agent_settled');
  assert.deepEqual(entries.map(e => e.data.phase), ['start','start','settled']);
  assert.notEqual(entries[0].data.id, entries[1].data.id);
  assert.equal(entries[1].data.id, entries[2].data.id);
  const broken = new Map();
  extension({on: (name, handler) => broken.set(name, handler), appendEntry: () => { throw Error('unavailable'); }});
  assert.doesNotThrow(() => broken.get('agent_start')({}));
  assert.doesNotThrow(() => broken.get('agent_settled')({}));
});
