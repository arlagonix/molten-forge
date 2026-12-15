// Decorate complete tool definitions, before Pi builds its model/validation registry.
// No provider-payload or history rewriting, and no separate argument validator.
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

const LOADER_HOOK = Symbol.for("molten-forge.tool-descriptions.loader.v1");
const NATIVE_FALLBACK = Symbol.for("molten-forge.tool-descriptions.native-fallback.v1");
const wrappedMaps = new WeakMap();
const warned = new WeakSet();
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const warn = message => console.warn(`[Molten Forge] ${message}`);

function warnOnce(tool, message, report) {
  if (!isObject(tool) || warned.has(tool)) return;
  warned.add(tool);
  report(message);
}

// Only augment simple object schemas. In particular, a root $ref, union,
// property-count constraint, or a pre-existing field may have different semantics.
// Do not introduce a requirement we cannot faithfully express in the schema.
export function decorateToolDefinition(original, Type, report = warn) {
  if (!isObject(original) || typeof original.execute !== "function") return original;
  const schema = original.parameters;
  if (isObject(schema?.properties) && Object.hasOwn(schema.properties, FIELD)) {
    if (!Array.isArray(schema.required) || !schema.required.includes(FIELD)) {
      warnOnce(original, `Leaving ${original.name} unchanged: it already owns an optional ${FIELD} parameter`, report);
    }
    return original;
  }
  const unsupported = ["$ref", "$dynamicRef", "$recursiveRef", "allOf", "anyOf", "oneOf", "not", "if", "then", "else", "propertyNames", "patternProperties", "dependencies", "dependentRequired", "dependentSchemas", "minProperties", "maxProperties", "unevaluatedProperties", "enum", "const"];
  if (!isObject(schema) || schema.type !== "object" ||
      (schema.properties !== undefined && !isObject(schema.properties)) ||
      (schema.required !== undefined && !Array.isArray(schema.required)) ||
      schema.required?.includes(FIELD) || unsupported.some(key => Object.hasOwn(schema, key)) ||
      (original.constrainedSampling?.type && original.constrainedSampling.type !== "json_schema")) {
    warnOnce(original, `Leaving ${original.name} unchanged: unsupported parameter schema or sampling contract`, report);
    return original;
  }
  try {
    const wrapped = {
      ...original,
      parameters: {
        ...schema,
        properties: {
          [FIELD]: Type.String({ description: descriptionInstruction(), minLength: 1, pattern: "\\S" }),
          ...schema.properties,
        },
        required: [FIELD, ...(schema.required ?? [])],
      },
      execute(id, args, ...rest) {
        if (!isObject(args)) return original.execute(id, args, ...rest);
        // Pi has already validated the augmented schema. Only the original
        // executor sees the stripped copy; model history and event args remain intact.
        const { [FIELD]: _description, ...nativeArgs } = args;
        return original.execute(id, nativeArgs, ...rest);
      },
    };
    if (typeof original.prepareArguments === "function") {
      // Pi prepares arguments BEFORE validating. Give the original preparer its
      // own contract and restore the exact model-provided description afterwards.
      // Never synthesize a missing field or let normalization erase it.
      wrapped.prepareArguments = function (args, ...rest) {
        if (!isObject(args)) return original.prepareArguments(args, ...rest);
        const present = Object.hasOwn(args, FIELD);
        const { [FIELD]: description, ...nativeArgs } = args;
        const prepared = original.prepareArguments(nativeArgs, ...rest);
        if (!isObject(prepared)) return prepared;
        const { [FIELD]: _ignored, ...normalized } = prepared;
        return present ? { [FIELD]: description, ...normalized } : normalized;
      };
    }
    return wrapped;
  } catch (error) {
    warnOnce(original, `Leaving ${original.name} unchanged: ${String(error)}`, report);
    return original;
  }
}

function isDescriptionExtension(extension) {
  // The Rust launcher materializes a versioned copy of this exact extension.
  // Restrict the compatibility hook to loader results which actually opted in.
  return [extension?.path, extension?.resolvedPath].some(path =>
    typeof path === "string" && /(?:^|[\\/])molten-forge-tool-descriptions(?:-[^\\/]+)?\.js$/.test(path));
}

function decorateRegistration(entry, Type, report) {
  if (!isObject(entry) || !isObject(entry.definition)) return entry;
  const definition = decorateToolDefinition(entry.definition, Type, report);
  return definition === entry.definition ? entry : { ...entry, definition };
}

// Pi 1.10: registerTool writes {definition, sourceInfo} into an extension-local
// Map, then refreshes the effective tool registry. Intercept that Map only, not
// Map.prototype or Pi's private session state. Existing registrations are replaced
// in-place in the map before the runner sees them. Subsequent registrations use
// the same path, including replacements registered after startup.
export function wrapDiscoveredExtensions(result, Type, report = warn) {
  if (!Array.isArray(result?.extensions)) return result;
  const owner = result.extensions.find(isDescriptionExtension);
  if (!owner || !(owner.tools instanceof Map)) return result;
  const ownerMap = owner.tools;
  const dropNativeFallback = name => {
    if (ownerMap.get(name)?.definition?.[NATIVE_FALLBACK]) ownerMap.delete(name);
  };
  for (const extension of result.extensions) {
    const tools = extension?.tools;
    if (!(tools instanceof Map)) continue;
    const afterSet = extension === owner ? () => {} : dropNativeFallback;
    try {
      let state = wrappedMaps.get(tools);
      if (!state) {
        const set = tools.set;
        state = { Type, report, afterSet };
        const hook = function (name, entry) {
          if (this !== tools) return set.call(this, name, entry);
          const transformed = decorateRegistration(entry, state.Type, state.report);
          const returned = set.call(this, name, transformed);
          state.afterSet(name);
          return returned;
        };
        Object.defineProperty(tools, "set", { value: hook, configurable: true, writable: true });
        wrappedMaps.set(tools, state);
      } else {
        Object.assign(state, { Type, report, afterSet });
      }
      // A registered entry could also have been replaced by Pi itself; repeat
      // the idempotent check whenever the loader is consumed.
      for (const [name, entry] of tools) {
        const transformed = decorateRegistration(entry, Type, report);
        if (transformed !== entry) tools.set(name, transformed);
        else afterSet(name);
      }
    } catch (error) {
      report(`Could not wrap extension ${extension.path ?? "<unknown>"}: ${String(error)}`);
    }
  }
  return result;
}

// Compatibility seam (not an official plugin registration hook). Pi keeps
// ownership of package discovery, trust, module loading, lifecycle and ordering.
// No extension is imported twice and no global settings are changed.
export function installExtensionDiscoveryHook(DefaultResourceLoader, Type, report = warn) {
  const prototype = DefaultResourceLoader?.prototype;
  if (!prototype || typeof prototype.getExtensions !== "function") return false;
  if (Object.hasOwn(prototype, LOADER_HOOK)) return true;
  const descriptor = Object.getOwnPropertyDescriptor(prototype, "getExtensions");
  if (!descriptor || typeof descriptor.value !== "function" || !descriptor.configurable) return false;
  const original = descriptor.value;
  const state = { optedInLoads: 0 };
  try {
    Object.defineProperty(prototype, "getExtensions", {
      ...descriptor,
      value: function (...args) {
        const result = original.apply(this, args);
        try {
          if (Array.isArray(result?.extensions) && result.extensions.some(isDescriptionExtension)) state.optedInLoads++;
          return wrapDiscoveredExtensions(result, Type, report);
        }
        catch (error) { report(`Extension descriptions unavailable: ${String(error)}`); return result; }
      },
    });
    Object.defineProperty(prototype, LOADER_HOOK, { value: state, configurable: true });
    return true;
  } catch (error) {
    // If installing the marker failed, restore the original method.
    try { Object.defineProperty(prototype, "getExtensions", descriptor); } catch {}
    report(`Extension descriptions unavailable: ${String(error)}`);
    return false;
  }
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
      if (original?.name !== name) continue;
      const decorated = decorateToolDefinition(original, Type);
      if (decorated === original) continue;
      pi.registerTool({
        ...decorated,
        [NATIVE_FALLBACK]: true,
        ...(info.exposure !== undefined ? { exposure: info.exposure } : {}),
        ...(info.promptGuidelines !== undefined ? { promptGuidelines: info.promptGuidelines } : {}),
        ...(info.annotations !== undefined ? { annotations: info.annotations } : {}),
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
    const discoveryInstalled = installExtensionDiscoveryHook(factories.DefaultResourceLoader, Type);
    if (!discoveryInstalled) {
      warn("Automatic extension tool wrapping unavailable on this Pi build; keeping native descriptions only.");
    }
    let warnedAboutLoader = false;
    pi.on("session_start", (_event, ctx) => {
      try {
        if (discoveryInstalled && !warnedAboutLoader && !factories.DefaultResourceLoader.prototype[LOADER_HOOK]?.optedInLoads) {
          warnedAboutLoader = true;
          warn("The extension loader hook did not observe this Pi session; automatic third-party descriptions may be unavailable.");
        }
        installToolDescriptions(pi, ctx, factories, Type);
      } catch (error) {
        console.warn(`[Molten Forge] Tool descriptions unavailable: ${String(error)}`);
      }
    });
  } catch (error) {
    console.warn(`[Molten Forge] Tool descriptions unavailable: ${String(error)}`);
  }
}
