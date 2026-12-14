import assert from "node:assert/strict";
import { test } from "node:test";
import { FIELD, descriptionInstruction, installToolDescriptions } from "../src/pi/molten-forge-tool-descriptions.js";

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
    for (const key of ["description", "promptSnippet", "promptGuidelines", "outputSchema", "constrainedSampling", "renderCall", "renderResult", "prepareArguments"]) assert.equal(wrapped[key], original[key]);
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
