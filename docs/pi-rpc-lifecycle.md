# Pi RPC lifecycle contract

Molten Forge is a UI around Pi RPC. Pi/session data is authoritative; local React state is only a projection of it.

### Streaming tool argument and result contracts

`message_update.toolcall_delta` carries incremental JSON **argument** chunks
for Write, Edit, Bash and extension tools. Coalesce adjacent chunks by content
index for 50ms but flush before every lifecycle boundary. Do not wait until
execution ends to show tool input. The same upsert handles `toolcall_start`
and `toolcall_delta`, so an argument delta can create a provisional row even
when the start was not observed. Preserve accumulated bytes when the final
identity arrives. Current Pi RPC is delta-only; older parsed snapshots can
supply a display fallback until meaningful raw input arrives. Never append
snapshot JSON to the wire buffer. If Pi/provider buffers arguments without
emitting a delta, the UI cannot display data that has not arrived.

Pi built-in `tool_execution_update.partialResult` carries the latest cumulative
output snapshot. Replace the previous non-empty snapshot rather than append
it (including the Bash rolling-tail case). Sample execution snapshots per
`toolCallId` in the same 50ms coalescer, keeping the latest actual record and
retaining the last useful output/details if a later update omits either.
Interleaved parallel tool snapshots remain independent. Direct
`bash_execution_update.delta` is incremental: combine chunks per request,
never replace them with the latest chunk. Flush buffered output before every
lifecycle/response boundary and process teardown; discard on listener disposal.
The batching changes presentation only, not Pi's execution or stored history.

## Request completion

Writing JSON to stdin is not command completion. Commands that affect lifecycle/state must carry an id and be correlated with Pi's `response` record. Timeouts reject locally and clean pending bookkeeping. Process exit rejects all in-flight requests.

## Prompt lifecycle

A prompt is guarded as busy before it is written so a fast second Enter cannot enqueue an accidental second prompt. The visible run remains busy until Pi reaches a settled/idle state. Extension commands may complete without an agent run, so their command path re-reads `get_state` after the prompt acknowledgement.

## Provider/model failures

The `prompt` RPC response acknowledges acceptance only; provider/model failures arrive later through the assistant lifecycle. Treat `message_end.message` as authoritative. A finalized assistant message with `stopReason: "error"` carries the user-facing failure in `errorMessage`.

Do not render that error immediately at `message_end`: Pi decides retryability after the attempt ends. Buffer the error across `agent_end`. If `agent_end.willRetry` is true, discard the pending terminal row and let `auto_retry_start` / `auto_retry_end` own the visible Retry activity. A `willRetry: false` boundary may still be followed by compaction recovery or an extension-driven continuation, so only surface a still-pending non-retryable failure at `agent_settled`. Explicit `stopReason: "aborted"` is cancellation, not a provider-error row.

A provider can also terminate a turn with an error such as `Provider finish_reason: abort`. Treat that as a terminal interruption even when Pi never emits the normal `thinking_end` or `tool_execution_end` events: immediately stop live Thinking/tool spinners, mark only still-running agent activity as interrupted, preserve partial tool input/output, and keep already-completed tools completed. Keep the run blocked through `agent_settled` while Molten Forge resynchronizes full display history, current model-visible history, session stats, and final Pi state. If that resync finds dangling tool calls, use the same clean-fork recovery used by explicit Stop so a stale half-built tool tail cannot poison the next provider/harness.

Raw `get_entries` history intentionally retains failed retry attempts even after Pi uses context edits to omit them from future model context. On transcript restoration, suppress an errored assistant attempt when another assistant message follows before the next user turn; render only the final unsuperseded assistant failure. This avoids turning historical retry attempts into fake terminal failures after reopening a session.

## Stop / interruption

Stop mirrors Pi's Escape semantics and must execute in this order:

1. `clear_queue` and restore returned steering/follow-up text into the composer.
2. `abort` and wait for its correlated response.
3. Poll `get_state` until Pi is not streaming, compacting, or holding pending messages.
4. Re-read messages and session stats from Pi.
5. Detect assistant `toolCall` blocks with no matching `toolResult`.
6. If a dangling tool call remains, create a clean fork before the interrupted turn and restore that user prompt into the composer. Preserve the original interrupted branch for inspection.

Never mark Stop complete merely because the UI received an abort click.

### Stop during compaction

Current Pi builds can acknowledge the normal `abort` RPC while an automatic compaction summary is still running. Molten Forge therefore treats Stop as a persistent user intention across that phase:

- while `get_state.isCompacting` remains true, keep the run busy and show `Stopping compaction…`; do not append a terminal transcript error merely because the ordinary 60-second idle window elapsed;
- when compaction ends, reassert `abort` before Pi can resume the larger agent run, then continue the normal verified-idle → state/history resync path;
- if compaction remains stuck for the long fallback window (currently three minutes), restart the Pi process, restore the same session, and continue authoritative state/history synchronization before considering Stop complete;
- this fallback cancels the whole current run. It must not silently change the persistent auto-compaction setting.


## Context usage refresh

`get_session_stats.contextUsage` is the authoritative context meter when Pi has a valid usage baseline. Refresh it at stable agent boundaries, especially `turn_end` (one assistant response plus its tool results) and final settlement, rather than issuing an RPC for every streaming token delta. This keeps long autonomous tool loops current without turning context accounting into a hot polling path.

Immediately after compaction, Pi intentionally may return `contextUsage.tokens = null` and `percent = null` until the next post-compaction assistant response establishes a fresh usage baseline. Do not coerce that state to zero. Use the compaction result's `estimatedTokensAfter` as a temporary approximate display, then replace it as soon as a later `get_session_stats` returns finite authoritative tokens. The UI intentionally does not prefix approximate values with `~`; approximation remains tracked internally and may be explained in a tooltip instead. Lightweight live refreshes should not repeatedly re-run expensive session-file breakdown analysis.

## Session mutations

`switch_session`, `new_session`, `fork`, and `clone` are transactional from the wrapper's perspective: wait for Pi's response, then refresh `get_state`, full display history, `get_session_stats`, and the session sidebar. Display history uses Pi's `get_entries` RPC and projects only the current root→leaf branch. This is intentionally different from `get_messages`: `get_messages` is model-context history and omits pre-compaction messages, while the desktop transcript must preserve the full visible conversation and historical compaction entries. Fall back to `get_messages` only for older Pi builds that do not support `get_entries`. The preferred wrapper model may then be re-applied through Pi's `set_model` RPC.

An idle active saved conversation can be deleted from its sidebar menu. After confirmation, hold the input block, check Pi's authoritative idle state and session identity, run the normal correlated `new_session` transaction and resynchronize history/state. Verify that Pi is idle and no longer owns the selected session before invoking native deletion. Cancellation or an unverified switch must leave the original file intact. Keep the native active-file and project guards; delete only the selected JSONL, not its descendant forks or shared attachments. Inactive-session deletion does not switch Pi. While Pi is working or a read-only preview is displayed, session mutations remain disabled.

After abort, `get_messages` is still used separately for dangling-tool-call safety because that check must match Pi's current model-visible context. It must not replace the full display history.

`/reload` must remember the authoritative active `sessionFile`, restart Pi gracefully, then switch back to that session and resynchronize it. The sidebar Reload Pi button uses the same restart flow without adding transcript messages; it is disabled while Pi is busy or switching projects. The human-readable tool descriptions setting uses that same idle-only restart flow, passing its newly selected value explicitly to process startup; a cancelled incognito restart must not change the preference. Block input before capturing the session state to avoid duplicate restarts.

### Read-only conversation browsing while busy

The viewed conversation and active Pi session are separate. During generation, retry, compaction, or direct bash, clicking another saved conversation (including in another existing project) reads its saved JSONL via the read-only `read_saved_session` native command. No `switch_session`, `get_entries`, process restart, or interrupt is sent for browsing. The command validates the canonical file path against Pi's session root and validates the session header's project; I/O runs on a blocking worker rather than the UI thread. It uses the last persisted entry as the saved leaf and the existing history projection; only the saved branch is visible, not any unsaved external runtime state.

The live transcript and composer remain mounted with their original refs, viewport, draft, and RPC ownership. The preview has independent virtualization, scroll refs, and search. Its controls cannot send messages or mutate Pi sessions. The running session is identified by Pi’s session file or session ID, independently of the viewed project. Clicking it always returns to the live transcript. If Pi has not saved its first assistant message yet, show a transient live sidebar row using the existing prompt; replace it with the actual saved row when discovery catches up. Never invent or write a session file. A spinner identifies the running session/project; the bottom bar returns to the live conversation at any time. After settlement, the user may explicitly select **Continue here** (or click a saved sidebar conversation) to perform the normal verified session switch. No automatic switch occurs at settlement. New-session and project mutation actions stay disabled during browsing. Viewing another conversation does not count as background while Molten Forge remains focused. Incognito history remains in memory until an actual session change; reading saved conversations is not an incognito exit.

### Fork from an assistant response

Live user messages retain the native `message_start` timestamp and text (including expanded prompts and attachment metadata). This identity is associated with the optimistic row or the delivered steer/follow-up row without changing its UI ID. Fork resolves missing entry IDs on demand using `get_entries` on the active branch while input is blocked. It requires an exact unique match; missing or ambiguous IDs fail closed. No history replacement, scroll adjustment or extra polling is necessary to expose the action.

Pi RPC's built-in `fork` selects only user messages and restores the prompt. The
bundled Molten Forge Pi extension registers `/mf-fork-at <entryId>` and calls
`ctx.fork(entryId, { position: "at" })`: Pi creates a new session retaining the
selected completed assistant response. The UI offers this action only when the extension command is discoverable and
the selected assistant entry completed normally (`stopReason: "stop"`). Restored
messages use Pi's persisted `__mfEntryId`; for a freshly streamed response, the
ID is resolved on click against a read-only `get_entries` snapshot, without
refreshing the visible timeline or scroll position. Invoke the extension via
RPC `prompt`, verify `disposition: "handled"` and a changed `sessionFile`, then
resynchronize Pi state and displayed history. Do not emulate this by editing
JSONL files or passing assistant IDs to the user-only RPC `fork`.

## Direct bash

Direct `!` / `!!` commands are separate from agent streaming. While direct bash is running, ordinary prompt submission is blocked; the Stop control sends `abort_bash`. The bash request is correlated until Pi returns the final result so a subsequent prompt cannot race ahead of context inclusion. Create its standalone Shell row when submitting, append deltas to that row, and retain the final result and cancellation state. Id-less output can target the single outstanding direct command, never an arbitrary agent tool.

## Extensions

Blocking extension methods (`select`, `confirm`, `input`, `editor`) use a nonmodal prompt panel in the composer slot. The ordinary composer stays mounted but hidden, preserving drafts and attachments; Stop remains available in the prompt while generation is running. Both `input` and `editor` use multiline text areas (Enter inserts a newline; Ctrl/Cmd+Enter or Submit sends the answer). Select options are chosen locally (click or keyboard activation) and may be changed until the user presses Submit. Submit is disabled until an option is chosen; each new request starts without a selection. Select options are RPC strings; a spaced em dash may visually separate the label from its description, but the original string is returned verbatim. No plugin-specific events are required. Fire-and-forget methods must not make the agent look blocked. `setWidget` is mutable editor-adjacent chrome and must not be appended to the chat transcript.

## Process shutdown

Pi RPC uses LF-delimited JSON records. On shutdown, close Pi stdin first and allow Pi a short graceful exit window so it can dispose extensions/session state. Force-kill the process tree only as a timeout fallback.

Pi stderr is diagnostic logging and must not become conversation content.

## Event-listener freshness

The Tauri `pi-record` subscription is installed once for the app lifetime, but it must dispatch through a ref containing the latest record handler. Do not let the listener close over the first React render: Pi events such as session stats, extension UI, state changes, and session mutations need current React state and callbacks.

## Settlement boundaries

`agent_settled` or an authoritative idle `get_state` are whole-run settlement boundaries. `prompt` acceptance, `agent_end`, `compaction_end`, retry events, and a successful stdin write are not interchangeable with settlement. In particular, a compaction may be one phase of a larger run, so finishing the compact block must not enable prompt/session actions prematurely.

## Startup readiness

A spawned Pi process is not yet an application-ready RPC session. Do not enable the composer from the process-start event alone. Molten Forge marks the runtime connected only after a correlated `get_state` readiness response and the initial command/model/stats/history synchronization succeed.

## Retry visibility and completion notification (v0.36.53)

Retry is a standalone transient status, not assistant/tool runtime content. Keep a set of IDs for all retries in the current run. Remove them on success (`auto_retry_end.success`, new assistant attempt, or resumed tool-call preparation/execution if a provider retry is still active); do not persist "Retry recovered" rows. Only preserve an exhausted failure as a visible terminal error. Older Pi builds without a retry-end event must not leave an endlessly spinning retry row at `agent_settled`. A delayed successful retry-end must not overwrite newer tool/assistant generation status once its notice has been dismissed. Retry recovery does not settle the agent run.

Native background notifications are optional and requested only from Settings, not from Pi event handlers. Trigger them at `agent_settled` only (not `agent_end`/`turn_end`), and only for a genuine active run not interrupted or aborted and when neither the Tauri window nor its visible WebView is focused. Recheck focus before dispatching a toast after the asynchronous permission query. Browsing a different session does not override application focus. Never block Pi session settlement on the permission/focus check or notification dispatch.

Completion **sound** is a separate Settings preference, enabled by default and stored locally. It follows the same native-window-focus and settled-run safeguards as system toasts, but requires no notification permission. On Windows it calls the configured OS information sound through `MessageBeep`; on other platforms or when native sound is unavailable, it attempts a short Web Audio tone. When OS toasts are enabled, send them silently to prevent duplicate chimes.

## Queue modes and editor overlay (v0.36.85)

See `docs/pi-queue-and-composer.md` for Steer/Follow-up RPC delivery, `queue_update` authority, and dynamic composer clearance.

## Assistant message output speed

Molten Forge displays Pi's **average per-request output throughput** as
`usage.output / (durationMs / 1000)`. Both values are taken from Pi's
`AssistantMessage` in live `message_end` events or persisted `get_entries`
history. The denominator includes time to first token (TTFT); this is not a
pure decode-speed benchmark and is distinct from the whole-run `Worked for`
duration, which can include tools and retries.

No TPS timers, caches, localStorage entries, or other persistence are used.
Unavailable, invalid, errored or aborted responses show no TPS. Existing
sessions automatically display values when Pi has both usage and duration.
The footer format remains `model · 42.7 tok/s · time · duration` beneath the
final prose message of each logical turn.

Retry delays are display-only deadlines derived from Pi's `delayMs`. Both the notice and generation status show a live countdown, with no changes to retry execution. While Pi has explicitly scheduled a retry, a temporary idle model-request snapshot must not collapse the unsettled agent run; `agent_settled` and explicit interruption reconciliation still own completion.

## Regenerate last response and session branches

Regenerate is idle-only and sits in the last assistant message metadata row.
Read the active branch through `get_entries`, find the last persisted user
message, and navigate Pi to it via the bundled `/mf-tree-at` extension with
`summarize: false`. Pi rewinds to that entry's parent. Verify the same session
file and expected leaf before replaying the original text/image payload.
Never use `fork` for Regenerate. Previous branches remain in Pi's session.
The metadata row's previous/next controls navigate native session leaves; they
never replay prompts. Paths with dangling tool calls are excluded from alternate
branch selection. Switching and regenerating do not revert filesystem changes.

Sidebar session families derive from the JSONL header's `parentSession` field.
Threaded view sorts by latest descendant activity; Flat retains activity order.
Rename uses Pi `set_session_name`; inactive rename temporarily switches Pi and
restores the previous session before unlocking input. Deletion is confirmed,
restricted to inactive JSONL sessions in the current project, and never cascades
into descendants. No Molten Forge session or branch persistence is added.

## Incognito sessions

Incognito starts the single Pi runtime with `--mode rpc --no-session`. The native process reports its mode on WebView reload; no private history or draft is stored by Molten Forge. Startup verifies that Pi has no session file. The active private row is independent of the saved-session list. Switching to a saved session, opening another project, starting a new session, or closing the private row discards the private process after confirmation. A WebView reload can recover history from a still-running Pi, but restarting Pi discards it.

Saved-session mutations, fork/clone, export, managed attachment uploads, and persisted draft/viewport snapshots are disabled for the private runtime. If an interrupted tool leaves unmatched calls, do not create a saved recovery fork; warn the user instead. Existing saved sessions are unaffected. Incognito is not a sandbox: providers, extensions, and commands may log requests or write files outside the session mechanism. The conversation view setting is a normal UI preference, not session data.

## Read-only runtime inspection in Settings

Models & providers reads `get_available_models` with correlated, silent RPC on opening or refreshing the page. Models are grouped by provider and only display model metadata, never credentials. The active model is marked without changing it. System prompt inspection uses the bundled diff extension's `mf-system-prompt` command, after confirming its current registration and checking that the runtime is idle. The extension calls `ctx.getSystemPrompt()` and returns the unmodified string in a request-keyed `setStatus` event, intercepted before normal footer status rendering. Wait for the command acknowledgment and matching event; timeout, process exit, or an unavailable extension reports a local settings error. No prompt is appended to history, persisted by Molten Forge, or reconstructed from files. The result is Pi's current system prompt, not necessarily the final provider request after other extensions rewrite it.

### Generic extension UI

Blocking requests are queued by the original RPC request ID, with a synchronous ownership guard against duplicate answers and late native-write completions. `extension_ui_response` is one-way (no extra command acknowledgement). `ui_prompt_end` has no request ID, so match its kind/title to already-answered prompts before considering an unanswered request; never unconditionally clear a newer dialog. Respect Pi's explicit timeout, process exit and agent settlement. On Stop, release pending dialogs using `cancelled: true` before awaiting abort, and cancel further requests during interruption. Normal prompt submission is blocked while a dialog is outstanding, but the composer draft and Stop control remain available. Option labels are displayed as plain text with line breaks preserved, and the original option string is sent verbatim. Free text is accepted only when Pi sends `input` or `editor`; the host does not invent unsupported custom values for a `select` request. Text drafts remain local to the prompt panel.

Molten Forge consumes the standard Pi RPC extension UI methods; it does not identify individual extensions or own their runtime. `setStatus` and string-array `setWidget` updates replace the value for their opaque key; omitted values clear it. Identical updates preserve state identity. Malformed updates are ignored. Terminal formatting is removed from status/widget/notification text. Status keys are available as hover titles rather than shown as text prefixes. Widgets retain the producer's above/below-editor placement and the existing bounded dock. These values are transient, owned by the live Pi process, and are cleared on disconnect/process exit. Extensions own key-specific cleanup on session change; the RPC protocol does not attach a session identity to these events, so the wrapper must not discard newly published widgets based on a later session-switch acknowledgement.

A visible `role: custom` message is rendered once on `message_end` using the same text projection as saved history. Only `display: true` custom messages with text are shown; hidden messages and custom `details` stay out of the transcript. No model prompts or extra session entries are created by the wrapper. Completed-work folding keeps these visible messages and the subsequent activity in chronological order outside the collapsed earlier-work prefix. Separate inference-run duration accounting for extension-driven continuations is unchanged.

Pi RPC does not serialize executable TUI components, custom message renderers, widget component factories, raw terminal input, or interactive terminal overlays. These remain unsupported by design. Extensions should publish plain-text RPC statuses/widgets if they need cross-frontend visibility. No extension-specific adapter or background-process tracker is required.
