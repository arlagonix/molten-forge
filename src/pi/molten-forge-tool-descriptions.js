// Decorate only Pi's active native coding tools, using its own factories.
// Pi owns the schema, argument validation, execution and session history.
export const FIELD = "required_description";
const factoriesByName = {
  read: "createReadToolDefinition",
  write: "createWriteToolDefinition",
  bash: "createBashToolDefinition",
  edit: "createEditToolDefinition",
};

export function descriptionInstruction() {
  return "REQUIRED. Include this argument in every tool call for this tool. It is displayed in the user interface to help the user understand and follow your actions. Briefly describe what you are about to do and why, in 5–12 words.";
}

export function installToolDescriptions(pi, ctx, factories, Type) {
  const active = new Set(pi.getActiveTools());
  const installed = [];
  for (const info of pi.getAllTools()) {
    const { name } = info;
    if (!Object.hasOwn(factoriesByName, name) || !active.has(name)) continue;
    // Never replace another extension's shell, sandbox, or remote tool.
    if (info.sourceInfo?.source !== "builtin" || info.sourceInfo?.path !== `builtin:${name}`) continue;
    if (Object.hasOwn(info.parameters?.properties ?? {}, FIELD)) continue;
    const create = factories[factoriesByName[name]];
    if (typeof create !== "function") continue;
    try {
      let options;
      if (name === "bash" && typeof ctx.getBashToolOptions === "function") {
        options = ctx.getBashToolOptions();
        if (!options) continue;
      } else if (name === "bash" || name === "read") {
        // Preserve effective shell and image settings; don't guess on older Pi.
        const settings = pi.getSettings?.();
        if (!settings) continue;
        options = name === "bash"
          ? { shellPath: settings.shellPath, commandPrefix: settings.shellCommandPrefix,
              exposeSessionEnvironment: settings.exposeSessionEnvironment }
          : { autoResizeImages: settings.images?.autoResize ?? settings.autoResizeImages };
      }
      const original = create(ctx.cwd, options);
      const schema = original?.parameters;
      if (original?.name !== name || typeof original.execute !== "function" ||
          schema?.type !== "object" || !schema.properties || Object.hasOwn(schema.properties, FIELD)) continue;
      pi.registerTool({
        ...original,
        ...(info.exposure !== undefined ? { exposure: info.exposure } : {}),
        ...(info.promptGuidelines !== undefined ? { promptGuidelines: info.promptGuidelines } : {}),
        ...(info.annotations !== undefined ? { annotations: info.annotations } : {}),
        parameters: {
          ...schema,
          properties: {
            [FIELD]: Type.String({ description: descriptionInstruction(), minLength: 1, pattern: "\\S" }),
            ...schema.properties,
          },
          required: [FIELD, ...(schema.required ?? [])],
        },
        execute(id, args, signal, onUpdate, context) {
          // Only strip presentation metadata at the execution boundary, after
          // Pi validates the registered schema. Never rewrite the saved call.
          const { [FIELD]: _description, ...nativeArgs } = args;
          return original.execute(id, nativeArgs, signal, onUpdate, context);
        },
      });
      installed.push(name);
    } catch (error) {
      console.warn(`[Molten Forge] Leaving ${name} unchanged: ${String(error)}`);
    }
  }
  return installed;
}

export default async function moltenForgeToolDescriptions(pi) {
  try {
    const factories = await import("@earendil-works/pi-coding-agent");
    const { Type } = await import("typebox");
    pi.on("session_start", (_event, ctx) => {
      try {
        installToolDescriptions(pi, ctx, factories, Type);
      } catch (error) {
        console.warn(`[Molten Forge] Tool descriptions unavailable: ${String(error)}`);
      }
    });
  } catch (error) {
    console.warn(`[Molten Forge] Tool descriptions unavailable: ${String(error)}`);
  }
}
