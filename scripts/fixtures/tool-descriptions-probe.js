// Explicitly opt-in test fixture; never loaded by Molten Forge itself.
// Only logs schema flags, not prompts, arguments, credentials or results.
const FIELD = "required_description";
const names = new Set(["mf_description_probe", "mf_description_probe_late"]);
const required = schema => Array.isArray(schema?.required) && schema.required.includes(FIELD) && schema.properties?.[FIELD]?.type === "string";
export default function (pi) {
  function register(name) {
    pi.registerTool({
      name, label: name, description: "Echo a disposable test value for Molten Forge schema verification.",
      parameters: { type: "object", properties: { value: { type: "string" } }, required: ["value"], additionalProperties: false },
      execute(_id, args) {
        // Not an independent description validator. It tests whether the native
        // executor receives its original argument shape.
        console.error(`[MF probe] ${name}: executorExtra=${Object.hasOwn(args, FIELD)}`);
        return { content: [{ type: "text", text: args.value }], details: {} };
      },
    });
  }
  register("mf_description_probe");
  pi.registerCommand("mf-description-probe-register", {
    description: "Register a disposable tool after startup",
    handler: async (_args, ctx) => {
      register("mf_description_probe_late");
      ctx.ui.notify("Registered mf_description_probe_late", "info");
    },
  });
  pi.on("before_provider_request", event => {
    const wire = event.payload?.tools;
    if (!Array.isArray(wire)) return;
    for (const entry of wire) {
      const tool = entry.function;
      if (!tool || !names.has(tool.name)) continue;
      const local = pi.getAllTools().find(info => info.name === tool.name);
      console.error(`[MF probe] ${tool.name}: runtime=${required(local?.parameters)} wire=${required(tool.parameters)}`);
    }
  });
}
