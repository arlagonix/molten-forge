import assert from "node:assert/strict";
import { test } from "node:test";
import { FIELD, descriptionInstruction, installToolDescriptions, decorateToolDefinition, wrapDiscoveredExtensions, installExtensionDiscoveryHook } from "../src/pi/molten-forge-tool-descriptions.js";

// Pi and TypeBox are supplied by the user's installed Pi, not app dependencies.
// Mock their public contracts here; these tests do not claim provider validation.
const Type = { String: options => ({ type: "string", ...options }) };
const names = ["read", "write", "bash", "edit"];
const schemaSymbol = Symbol("native schema metadata");
const nativeParams = {
  read: { path: Type.String({}), limit: { type: "number" } },
  write: { path: Type.String({}), content: Type.String({}) },
  bash: { command: Type.String({}), timeout: { type: "number" } },
  edit: { path: Type.String({}), edits: { type: "array", items: { type: "object" } } },
};
const required = { read: ["path"], write: ["path", "content"], bash: ["command"], edit: ["path", "edits"] };
function definition(name) {
  return {
    name, label: name, description: `Native ${name}`,
    parameters: { type: "object", additionalProperties: false, properties: nativeParams[name] ?? { path: Type.String({}) }, required: required[name] ?? ["path"], [schemaSymbol]: true },
    promptSnippet: `Native prompt for ${name}`, promptGuidelines: [`Use ${name}`],
    outputSchema: { type: "string" }, constrainedSampling: { type: "json_schema", strict: "prefer" },
    renderCall() {}, renderResult() {},
    async execute() { throw new Error("Replace with spy"); },
    ...(name === "edit" ? { prepareArguments: ({ oldText, newText, ...rest }) => ({ ...rest, edits: rest.edits ?? [{ oldText, newText }] }) } : {}),
  };
}
function harness({ active = names, settings = { shellPath: "custom-shell", shellCommandPrefix: "prefix;", exposeSessionEnvironment: false, images: { autoResize: false } } } = {}) {
  const all = new Map();
  const originals = new Map();
  const registered = new Map();
  const calls = [], executions = [];
  const factories = {};
  for (const name of [...names, "grep", "find", "ls", "powershell", "terminal_wait", "calculator", "mcp__server__read"]) {
    const original = definition(name);
    original.execute = async function (...args) {
      assert.equal(this, original);
      executions.push([name, ...args]);
      args[3]?.({ content: [{ type: "text", text: "partial" }] });
      return { content: [{ type: "text", text: "native result" }], details: { native: true } };
    };
    originals.set(name, original);
    all.set(name, { ...original, exposure: "direct", sourceInfo: { source: "builtin", path: `builtin:${name}` } });
    factories[`create${name[0].toUpperCase()}${name.slice(1)}ToolDefinition`] = (cwd, options) => { calls.push([name, cwd, options]); return original; };
  }
  const pi = {
    getActiveTools: () => active,
    getAllTools: () => [...all.values()],
    getSettings: () => settings,
    registerTool: tool => {
      registered.set(tool.name, tool);
      all.set(tool.name, { ...tool, sourceInfo: { source: "extension", path: "molten-forge" } });
    },
    // No session entry, message rewrite, provider or execution hook is needed.
    appendEntry: () => assert.fail("Do not persist sidecar metadata"),
    on: () => assert.fail("Installation should only register tools"),
    setActiveTools: () => assert.fail("Do not modify active selection"),
  };
  const ctx = { cwd: "/repo" };
  return { all, originals, registered, calls, executions, pi, ctx, factories,
    install: () => installToolDescriptions(pi, ctx, factories, Type) };
}

test("registers exactly the four native coding tools with a first, required string field", () => {
  const h = harness({ active: [...names, "grep", "find", "ls", "powershell", "terminal_wait", "calculator", "mcp__server__read"] });
  const untouched = [...h.all].filter(([name]) => !names.includes(name));
  assert.deepEqual(h.install(), names);
  assert.deepEqual([...h.registered.keys()], names);
  for (const [name, wrapped] of h.registered) {
    const original = h.originals.get(name);
    const schema = wrapped.parameters;
    assert.equal(Object.keys(schema.properties)[0], FIELD);
    assert.deepEqual(schema.required, [FIELD, ...original.parameters.required]);
    assert.deepEqual(schema.properties[FIELD], { type: "string", description: descriptionInstruction(), minLength: 1, pattern: "\\S" });
    assert.equal(schema.additionalProperties, false);
    assert.equal(schema[schemaSymbol], true);
    for (const [key, value] of Object.entries(original.parameters.properties)) assert.equal(schema.properties[key], value);
    assert.equal(Object.hasOwn(original.parameters.properties, FIELD), false);
    assert.ok(!original.parameters.required.includes(FIELD));
    for (const key of ["description", "promptSnippet", "promptGuidelines", "outputSchema", "constrainedSampling", "renderCall", "renderResult"]) assert.equal(wrapped[key], original[key]);
  }
  for (const [name, info] of untouched) assert.equal(h.all.get(name), info);
  assert.match(descriptionInstruction(), /5–12 words/);
  assert.match(descriptionInstruction(), /user interface/);
});

test("native execution receives only original arguments, signal, context and streaming callback", async () => {
  const h = harness(); h.install();
  const signal = new AbortController().signal;
  const context = { cwd: "/other" };
  const inputs = { read: { path: "file", limit: 10 }, write: { path: "file", content: "x" }, bash: { command: "echo hello", timeout: 3 }, edit: { path: "file", edits: [{ oldText: "a", newText: "b" }] } };
  for (const name of names) {
    const params = { [FIELD]: "Inspect or change the requested file", ...inputs[name] };
    const updates = [];
    const onUpdate = update => updates.push(update);
    const result = await h.registered.get(name).execute(`id-${name}`, params, signal, onUpdate, context);
    assert.deepEqual(h.executions.at(-1), [name, `id-${name}`, inputs[name], signal, onUpdate, context]);
    assert.deepEqual(params, { [FIELD]: "Inspect or change the requested file", ...inputs[name] });
    assert.deepEqual(updates, [{ content: [{ type: "text", text: "partial" }] }]);
    assert.deepEqual(result, { content: [{ type: "text", text: "native result" }], details: { native: true } });
  }
});

test("keeps Pi's native edit argument preparation and preserves metadata", () => {
  const h = harness(); h.install();
  const edit = h.registered.get("edit");
  assert.deepEqual(edit.prepareArguments({ [FIELD]: "Fix the incorrect value", path: "x", oldText: "a", newText: "b" }), { [FIELD]: "Fix the incorrect value", path: "x", edits: [{ oldText: "a", newText: "b" }] });
});

test("uses effective shell and image settings including explicitly disabled values", () => {
  const h = harness(); h.install();
  assert.deepEqual(h.calls.find(([name]) => name === "bash"), ["bash", "/repo", { shellPath: "custom-shell", commandPrefix: "prefix;", exposeSessionEnvironment: false }]);
  assert.deepEqual(h.calls.find(([name]) => name === "read"), ["read", "/repo", { autoResizeImages: false }]);
  const other = harness();
  const options = { shellPath: "custom", spawnHook() {} };
  other.ctx.getBashToolOptions = () => options;
  other.install();
  assert.equal(other.calls.find(([name]) => name === "bash")[2], options);
});

test("does not replace extension overrides, non-core tools, inactive tools or preexisting fields", () => {
  const h = harness({ active: ["read", "bash", "edit", "calculator", "grep"] });
  const override = { ...h.all.get("bash"), sourceInfo: { source: "local", path: "background-terminals" } };
  h.all.set("bash", override);
  const read = h.all.get("read");
  read.parameters = { ...read.parameters, properties: { ...read.parameters.properties, [FIELD]: { type: "number" } } };
  assert.deepEqual(h.install(), ["edit"]);
  assert.equal(h.all.get("bash"), override);
  assert.equal(h.all.get("read"), read);
  assert.ok(!h.registered.has("write"));
  assert.deepEqual(h.install(), []); // no re-wrapping on another session event
});

test("fails safely on older or incompatible Pi without replacing native configuration", () => {
  const h = harness(); delete h.pi.getSettings;
  h.all.set("edit", { ...h.all.get("edit"), sourceInfo: undefined });
  delete h.factories.createWriteToolDefinition;
  assert.deepEqual(h.install(), []);
  assert.equal(h.registered.size, 0);
});

test("keeps native tool unchanged when its factory fails and continues other tools", () => {
  const h = harness();
  const original = h.all.get("bash");
  h.factories.createBashToolDefinition = () => { throw new Error("unsupported shell"); };
  const warnings = [];
  const warn = console.warn;
  try {
    console.warn = (...args) => warnings.push(args.join(" "));
    assert.deepEqual(h.install(), ["read", "write", "edit"]);
  } finally { console.warn = warn; }
  assert.equal(h.all.get("bash"), original);
  assert.match(warnings[0], /Leaving bash unchanged/);
});


const wrapperPath = "C:\\Temp\\molten-forge-pi\\molten-forge-tool-descriptions-2.2.0.js";
function registration(tool, path = "background/index.ts") {
  return { definition: tool, sourceInfo: { source: "local", path }, extraMetadata: "preserved" };
}
function extension(path, entries = []) {
  return { path, resolvedPath: path, tools: new Map(entries), handlers: new Map(), commands: new Map() };
}
function fixture(entries = []) {
  const owner = extension(wrapperPath);
  const background = extension("background/index.ts", entries);
  const result = { extensions: [owner, background], errors: [], warnings: [], runtime: {} };
  return { owner, background, result };
}
const hasDescription = tool => tool.parameters.required?.includes(FIELD);

test("automatically decorates already discovered tools and overrides without loading extensions again", () => {
  const bash = definition("bash"), wait = definition("terminal_wait");
  const bashEntry = registration(bash), waitEntry = registration(wait);
  const { owner, background, result } = fixture([["bash", bashEntry], ["terminal_wait", waitEntry]]);
  const command = () => {};
  background.commands.set("test", command);
  const globalSet = Map.prototype.set;
  assert.equal(wrapDiscoveredExtensions(result, Type), result);
  assert.equal(result.extensions[0], owner);
  assert.equal(result.extensions[1], background);
  assert.equal(background.commands.get("test"), command);
  for (const [name, entry] of [["bash", bashEntry], ["terminal_wait", waitEntry]]) {
    const wrapped = background.tools.get(name);
    assert.notEqual(wrapped, entry);
    assert.equal(wrapped.sourceInfo, entry.sourceInfo);
    assert.equal(wrapped.extraMetadata, entry.extraMetadata);
    assert.ok(hasDescription(wrapped.definition));
    assert.ok(!hasDescription(entry.definition));
    assert.equal(wrapped.definition.parameters.additionalProperties, false);
  }
  assert.equal(owner.tools.size, 0); // no duplicate registration
  assert.equal(Map.prototype.set, globalSet);
  const first = background.tools.get("bash");
  const firstSetter = background.tools.set;
  wrapDiscoveredExtensions(result, Type);
  assert.equal(background.tools.get("bash"), first);
  assert.equal(background.tools.set, firstSetter);
});

test("dynamic tools and schema replacements are decorated before the registration refresh", () => {
  const { background, result } = fixture();
  wrapDiscoveredExtensions(result, Type);
  const old = definition("terminal_wait");
  function register(tool) {
    const entry = registration(tool);
    assert.equal(background.tools.set(tool.name, entry), background.tools);
    // Pi refreshTools follows Map.set synchronously. Both its registry and
    // tool definitions are populated from the registered entry at this point.
    return background.tools.get(tool.name).definition;
  }
  const a = register(old);
  const replacement = { ...old, parameters: { type: "object", properties: { taskId: { type: "string" } }, required: ["taskId"], additionalProperties: false } };
  const b = register(replacement);
  assert.ok(hasDescription(a));
  assert.deepEqual(b.parameters.required, [FIELD, "taskId"]);
  assert.ok(!Object.hasOwn(b.parameters.properties, "path"));
  assert.notEqual(a, b);
  assert.ok(!hasDescription(replacement));
});

test("a late third-party Bash replacement wins over Molten Forge's synthetic native fallback", () => {
  const { owner, background, result } = fixture();
  wrapDiscoveredExtensions(result, Type);
  const h = harness({ active: ["bash"] });
  h.pi.registerTool = tool => owner.tools.set(tool.name, registration(tool, wrapperPath));
  assert.deepEqual(h.install(), ["bash"]);
  assert.ok(owner.tools.has("bash"));
  const original = definition("bash");
  background.tools.set("bash", registration(original));
  assert.equal(owner.tools.has("bash"), false);
  assert.ok(hasDescription(background.tools.get("bash").definition));
});

test("unrelated loaders, unsupported Pi versions, and disabled extension loading stay native", () => {
  const original = registration(definition("bash"));
  const ext = extension("background/index.ts", [["bash", original]]);
  const result = { extensions: [ext] };
  assert.equal(wrapDiscoveredExtensions(result, Type), result);
  assert.equal(ext.tools.get("bash"), original);
  assert.equal(ext.tools.set, Map.prototype.set);
  assert.equal(installExtensionDiscoveryHook(undefined, Type), false);
  assert.equal(installExtensionDiscoveryHook(class {}, Type), false);
});

test("loader hook preserves discovery identity, trust exclusions, runtime and reloads", () => {
  const first = fixture([["bash", registration(definition("bash"))]]);
  const second = fixture([["terminal_wait", registration(definition("terminal_wait"))]]);
  const excluded = extension("untrusted/project.ts", [["private_tool", registration(definition("private_tool"))]]);
  const off = { extensions: [excluded], runtime: {} };
  class Loader {
    constructor(result) { this.result = result; }
    getExtensions(token) { assert.equal(token, "native"); return this.result; }
  }
  assert.equal(installExtensionDiscoveryHook(Loader, Type), true);
  const hook = Loader.prototype.getExtensions;
  assert.equal(installExtensionDiscoveryHook(Loader, Type), true);
  assert.equal(Loader.prototype.getExtensions, hook);
  const loader = new Loader(first.result);
  assert.equal(loader.getExtensions("native"), first.result);
  assert.ok(hasDescription(first.background.tools.get("bash").definition));
  loader.result = second.result;
  assert.equal(loader.getExtensions("native"), second.result);
  assert.ok(hasDescription(second.background.tools.get("terminal_wait").definition));
  assert.equal(new Loader(off).getExtensions("native"), off);
  assert.ok(!hasDescription(excluded.tools.get("private_tool").definition));
});

test("strict original preprocessors see native arguments only, and validation sees the exact description", async () => {
  const oldHistory = Object.freeze({ role: "assistant", content: Object.freeze([Object.freeze({ type: "toolCall", name: "terminal_wait", arguments: Object.freeze({ taskId: "old" }) })]) });
  const historyBefore = JSON.stringify(oldHistory);
  const original = {
    ...definition("terminal_wait"),
    parameters: { type: "object", properties: { taskId: { type: "string" } }, required: ["taskId"], additionalProperties: false },
    prepareArguments(args) {
      assert.equal(this, original);
      assert.equal(Object.hasOwn(args, FIELD), false);
      return { taskId: args.taskId.trim() };
    },
    execute(id, args, ...rest) {
      assert.equal(this, original);
      assert.deepEqual(args, { taskId: "new" });
      return { id, rest };
    },
  };
  const tool = decorateToolDefinition(original, Type);
  const input = Object.freeze({ taskId: " new ", [FIELD]: "Wait for the test process to finish" });
  const prepared = tool.prepareArguments(input);
  assert.deepEqual(prepared, { [FIELD]: input[FIELD], taskId: "new" });
  assert.deepEqual(tool.prepareArguments({ taskId: " new " }), { taskId: "new" });
  assert.ok(tool.parameters.required.includes(FIELD));
  // No independent check or synthetic field. Pi's native validator must reject
  // missing descriptions from *new* calls, using the very schema advertised.
  const signal = new AbortController().signal;
  const update = () => {};
  const ctx = {};
  assert.deepEqual(await tool.execute("new-id", prepared, signal, update, ctx), { id: "new-id", rest: [signal, update, ctx] });
  assert.equal(JSON.stringify(oldHistory), historyBefore);
  assert.equal(input[FIELD], prepared[FIELD]);
  assert.ok(!hasDescription(original));
});

test("pre-existing fields, non-object schemas and complex contracts remain unchanged", () => {
  const warnings = [];
  const schemas = [
    { type: "object", properties: { [FIELD]: { type: "string" } } },
    { anyOf: [{ type: "object" }, { type: "object" }] },
    { type: "object", maxProperties: 0 },
    { type: "object", $ref: "#/$defs/params" },
    { type: "object", patternProperties: { "^x": { type: "string" } } },
    { type: "string" },
  ];
  for (const parameters of schemas) {
    const tool = { ...definition("special"), parameters };
    assert.equal(decorateToolDefinition(tool, Type, message => warnings.push(message)), tool);
    assert.equal(decorateToolDefinition(tool, Type, message => warnings.push(message)), tool);
  }
  assert.equal(warnings.length, 6);
  const empty = { ...definition("no_args"), parameters: { type: "object", additionalProperties: false } };
  assert.deepEqual(decorateToolDefinition(empty, Type).parameters.required, [FIELD]);
});
