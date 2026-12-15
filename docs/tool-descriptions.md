# Human-readable tool descriptions

Molten Forge loads `src/pi/molten-forge-tool-descriptions.js` using its existing optional RPC `-e` extension argument. The default remains off. Pi owns tool discovery, validation, execution and session history. No new npm dependency, separate extension install, provider mutation, or configuration-file change is required.

## Automatic extension wrapping (experimental)

The description extension installs a process-local compatibility hook on Pi's exported `DefaultResourceLoader.getExtensions()` (based on Pi 1.10.0's loader structure). When Pi returns a resource set containing our description extension, the hook decorates each loaded extension's registered tool definitions in its own tool map, before the runtime consumes that set. Each map's `set` method is also wrapped to transform subsequent registrations, before Pi's ordinary refresh. No global `Map.prototype` patch, double-loading, project scanning, `--no-extensions`, or extra trust decision. Pi's native package discovery, enabled/disabled filtering, identity, ordering, commands, events and lifecycle remain intact.

Tools added or replaced by installed extensions, including Bash replacements and delayed background-task registrations, are covered if they use this registration path and a supported object schema. Reload discovers new installations and updates using Pi's normal loader. Molten Forge's own synthetic native fallback is removed if another extension registers the same name later, allowing Pi to select the actual override. A subsequent reload restores native fallback behavior if that override is removed.

The four original native tools (`read`, `write`, `bash`, `edit`) retain their existing guarded factory-based fallback. Other native tools, tools outside the registered extension maps, complex root schemas (unions, root references, property count constraints, etc.), freeform/unsupported sampling contracts and tools that already own the field are not forcibly changed. Unsupported schemas are reported on stderr; their original contract remains intact. MCP and Code Mode coverage depends on their actual registration and request paths, and is not yet live-verified. This is a compatibility hook, not an official Pi registration-transform API. If a future Pi release changes the loader shape or class identity, automatic extension wrapping may be unavailable; the native fallback still works as before. A diagnostic warning is emitted if the loader hook never observes the opted-in resource set.

## One schema, no extra enforcement

A supported tool receives a cloned schema with a first `required_description` property and the same field in `required`. It is a nonempty string with a non-whitespace character; the 5–12-word instruction is guidance, not a separate validator. All existing properties, constraints and tool metadata are retained. No second validation hook is installed. Pi validates the same registered definition it uses to construct its model-facing tool declarations.

If a tool has `prepareArguments`, the wrapper strips only the added field before invoking the original preprocessor and restores the exact original description before Pi validates the prepared arguments. It does not manufacture a missing description. At execution, the wrapper removes the field from a copy of the validated arguments and delegates to the original tool, preserving the receiver, call ID, cancellation signal, streaming callback and context. Original definitions, original call arguments and saved history are not rewritten.

## Existing conversations and presentation

Old JSONL sessions are left as-is. Historical calls may omit the field or contain `human_readable_description`. The wrapper only changes current registered definitions; it does not validate or edit old calls. Pi is responsible for reconciling historical declarations with the current tool loadout. The UI continues to read labels in priority order: `required_description`, legacy `human_readable_description`, `description`, `title`, `intent`, then the original preview. Existing sidecar entries are read only for legacy labels. No new persistence, and no changes to incognito behavior or direct user Bash.

Modules → Tool descriptions → Human-readable tool descriptions is disabled by default. Changing it restarts an idle Pi and restores the active saved session using the existing lifecycle. The toggle remains disabled while busy, connecting or switching projects.

## Verification

`node --test scripts/tool-descriptions-extension.test.mjs` exercises the actual decorator, a modeled Pi loader/registration map, dynamic registration, overrides, duplicate wrapping, reload, unsupported schemas, and native argument preparation and execution. `npm run test` also includes the existing lifecycle and UI/history tests. These are offline regression tests, not a real Pi/provider integration test.

On the installed Windows Pi:

1. Enable the description setting and reload Pi. Test native tools, a third-party Bash override, and a new background-task tool (such as `terminal_wait`). Confirm each supported tool receives `required_description` and its normal operation still works.
2. Resume a saved conversation created before this feature (including a compacted conversation if available). Check new calls, not old calls; old JSONL arguments must remain unchanged. Disable and re-enable the setting and verify new calls follow the effective contract.
3. For a wire-level check with an OpenAI-compatible local model, use the optional probe in `scripts/fixtures/tool-descriptions-probe.js`. It is not loaded by Molten Forge or by the normal tests. From the repository root, run `pi -e ./src/pi/molten-forge-tool-descriptions.js -e ./scripts/fixtures/tool-descriptions-probe.js`, select your local model, and ask it to run `mf_description_probe` with a short value. The probe prints only current schema flags and the corresponding outgoing `tools[].function.parameters` flags to stderr; it never changes requests or writes history itself. Try `/mf-description-probe-register` to add a late tool and test it too. Resume a disposable older session and repeat. `runtime=true wire=false` is a failure, not a reason to add a custom validator. The probe is limited to OpenAI-style `tools` arrays, and does not test provider formats that omit them.
4. Check that new finalized assistant calls retain their descriptions in JSONL; verify legacy history remains readable, and incognito does not create a normal session file. Check extension output streaming and cancellation. For a missing-field validation test, a controlled provider response should omit the field from a *new* call: Pi's own validation should reject it if that provider/runtime applies strict schema validation.

Real Pi startup, actual outgoing requests, and Windows/Tauri verification are required before declaring this compatibility feature stable.
