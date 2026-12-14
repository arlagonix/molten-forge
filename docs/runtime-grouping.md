# Runtime grouping rules

This document is the source of truth for how Molten Forge groups Thinking, tool, retry, and assistant blocks in the transcript.

The UI has two independent grouping layers:

1. **Runtime groups** answer: “Does this belong to the same continuous reason → act phase?”
2. **Parallel tool subgroups** answer: “Were these tools emitted in the same explicit Pi tool batch?”

Do not collapse those two concepts into one adjacency rule.

## Outer runtime-group rules

- A tool starts or continues the current runtime group.
- Consecutive tools remain in one runtime group even if there is no Thinking block before them.
- Thinking before the first tool belongs to that same runtime group.
- Multiple Thinking blocks before the first tool may remain in the same runtime group.
- **Thinking after at least one tool has already appeared closes the current runtime group and starts a new reasoning phase.**
- Normal assistant prose is a hard boundary. Runtime grouping never crosses assistant prose.
- User, system, error, or other non-runtime transcript content is also a hard boundary.
- **Session-maintenance activity such as context compaction is a hard boundary even though it uses the shared tool-style renderer.** Compaction is Pi runtime/session maintenance, not an assistant-issued tool call, so it must never be absorbed into a reason → act runtime group.
- **Retry notices are transient, standalone status rows.** They always split runtime groups and must never share a dashed Thinking/tool container. On successful recovery, remove them entirely. An exhausted retry remains visible as a terminal error. Retry rows share the collapsed tool header height and surface; the single-line error preview truncates without resizing the row as attempts change. The header uses a generic error icon and Error label, then a human-readable error preview (with the HTTP code appended when available) and an adjacent retry count/countdown, and clicking or keyboard-activating the row reveals the full current error.
- Visible Pi extension messages retain their native system-message identity but participate in runtime activity groups when received during the same agent run. Render them as expandable tool-style rows, count them as Extension activity, and retain full text, images and optional details. They have no message metadata/actions and never imply a tool execution or parallel batch. Idle messages remain independent rows. An extension-only activity episode uses its already expandable rows directly, without a redundant Used disclosure, even when an empty interrupted model response follows. Mixed episodes still count extensions in Used summaries. All adjacent agent-only segments use 8 px activity spacing; a real user/agent boundary retains 32 px spacing. Actual interrupted model request metadata is preserved.
- **Direct user shell commands (`!` / `!!`) are standalone user interactions.** Live and restored `bashExecution` records retain the `user-shell` runtime role. They never participate in Used, Work details, Worked for, parallel batches, or agent throughput. Use the normal tool renderer with immediate command input, streamed output, and the existing expansion preference.
- Earlier segments separated by a delivered Steer message retain the last completed Pi request's metadata on hover. They have no independent whole-run duration or regenerate/fork controls; only the final segment owns Worked for.
- Tool success/failure/result state does not create a boundary by itself.
- A trailing Thinking block after tools belongs to the next phase even if no later tool arrives; it must never be absorbed backwards into the preceding tool group.
- A Thinking-only sequence must not create a fake tool group.

A one-item Thinking/tool/retry block may render as a standalone runtime block rather than an outer multi-item container. The visual boundary is equivalent; the important rule is that it must not be merged across a semantic boundary.

## Parallel tool subgroup rules

- Parallelism comes only from explicit `toolBatchId` metadata supplied from Pi/message parsing.
- Only assistant/model tool activity is eligible for a parallel subgroup. Session-maintenance blocks such as `Compact` are never parallel-tool candidates, even if malformed/stale metadata happens to contain a batch id.
- Never infer parallel execution merely because tool blocks are adjacent.
- Adjacent tools with the same non-empty batch id form one `Parallel tool calls` subgroup when the batch contains at least two tools.
- A one-tool batch renders as an ordinary tool row, not as a fake parallel subgroup.
- Two adjacent explicit parallel batches remain two separate parallel subgroups.
- Parallel subgroup boundaries do **not** split the outer runtime group by themselves.
- A new Thinking block after tools splits the outer runtime group even when the preceding or following tools are parallel batches.

## Canonical edge cases

Notation: `T` = Thinking, `A/B/C` = sequential tool calls, `[A B]p1` = one explicit parallel batch, `Text` = normal assistant prose, `R` = retry activity.

| Input | Expected result |
| --- | --- |
| `A` | One standalone tool/runtime block. |
| `A B C` | One runtime group containing A, B, C. |
| `[A B]p1` | One runtime group with one parallel subgroup A+B. |
| `[A B]p1 C` | One runtime group: parallel A+B, then C. |
| `A [B C]p1 D` | One runtime group: A, parallel B+C, D. |
| `[A B]p1 [C D]p2` | One outer runtime group containing **two** parallel subgroups. Never merge p1+p2. |
| `T A` | One runtime group: T + A. |
| `T A B` | One runtime group: T + A + B. |
| `T [A B]p1` | One runtime group: T + parallel A+B. |
| `T [A B]p1 [C D]p2` | One outer runtime group: T + parallel p1 + parallel p2. |
| `T A T B` | **Two** runtime groups: `T A` / `T B`. |
| `A T B` | **Two** runtime groups: `A` / `T B`. |
| `T A B T C D` | **Two** runtime groups: `T A B` / `T C D`. |
| `T [A B]p1 T [C D]p2` | **Two** runtime groups, each preserving its own parallel subgroup. |
| `T T A` | One runtime group: both pre-tool Thinking blocks + A. |
| `T A T T B` | Two runtime groups: `T A` / `T T B`. |
| `A B T` | A+B group, then standalone trailing T. T must not join backwards. |
| `T A Text B` | `T A` group, Text, then B as a new block/group. |
| `T Text A` | Standalone T, Text, then A. Text breaks the association. |
| `A Text T B` | A, Text, then `T B`. |
| `T A(error) B` | One runtime group. Tool error alone does not split it. |
| `T A(error) T B` | Two runtime groups because the later Thinking starts a new phase. |
| `T A R B` | Three groups: T+A, standalone Retry, standalone B. |
| `T A R T B` | Three groups: T+A, standalone Retry, T+B. |
| `[A B]p1 Compact T` | Parallel A+B runtime group, standalone Compact maintenance block, then standalone T/new phase. Compact is a hard boundary. |
| Adjacent A/B with no shared batch id | Sequential tools, not a parallel subgroup. |
| Same batch id separated by another block | Do not reconnect them into one parallel subgroup; parallel grouping is contiguous. |

## Implementation contract

- `groupTranscriptItems()` owns **outer runtime grouping** only.
- Tool-styled session maintenance must carry `runtimeRole: "session-maintenance"`; visual use of the Tool component must never imply assistant-tool grouping semantics.
- `segmentRuntimeGroupItems()` owns **parallel subgroup segmentation** only.
- Rendering code must consume these helpers rather than reimplementing the rules.
- Any change to these rules must update this document and `src/core/chat-logic.test.ts` in the same change.

## Timeline presentation (Compact / Semi Compact / Full)

Timeline detail is a **UI-only** preference independent from runtime grouping and Pi RPC.
It is stored under `molten-forge-pi-timeline-mode` and defaults to `compact`.

- **Compact**: one collapsible top-level `Used …` summary covers contiguous
  assistant Thinking/tool activity until prose, retry, maintenance, user or any
  other non-runtime item interrupts it. Different canonical reasoning phases
  **do not create additional top-level summaries**. Per-tool counts reflect the
  complete disclosure in first-use order, followed by the total count of
  Thinking blocks: `Used 3 Read, 2 Write, 2 Thinking`. Thinking-only groups
  use `Used N Thinking` (or `Using N Thinking` while active). Individual tool
  errors stay visible in expanded details, not as an extra `N failed` badge
  in the collapsed summary; interrupted counts remain visible. An active
  group uses `Using …`.
  A collapsed running group also shows the current streamed Thinking/tool
  input or output tail, with full details available on expansion.
  Expanding reveals **multiple independent bordered blocks**, with gaps and
  rounded corners, rather than one giant bordered list with internal lines.
  These inner blocks follow canonical `groupTranscriptItems()` reason → act
  boundaries and `segmentRuntimeGroupItems()` explicit parallel batches:
  `T [A B]p1 [C D]p2` has one disclosure containing `T + p1` and `p2`
  blocks, while `T [A B]p1 C [D E]p2` has three internal blocks.
  Each block contains chronological, individually expandable Thinking/tool
  rows separated edge-to-edge. The summary's left activity icon changes to
  an expand/collapse chevron on hover **and keyboard focus**, never using a
  separate right-aligned chevron. Summary rows use no horizontal inset
  padding or hover/pressed background fill in either theme; focus indication
  remains visible. The collapsed state persists over ordinary virtualization
  remounts.
- **Semi Compact**: keeps older activity episodes as Compact disclosures, while
  the **single most recent** contiguous assistant Thinking/tool episode across
  the entire transcript uses the canonical Full rows and individual tool details.
  Only the last episode (not the last episode of each historical turn) is Full;
  a newer episode replaces it automatically. Assistant prose, maintenance,
  retry and user turns still bound episodes exactly as in Compact. A final
  prose answer does not erase the last episode from Full presentation.
  Auto-expand preferences apply to the Full portion as activity streams.
- **Full**: keeps original canonical runtime grouping and the auto-expand
  preferences. It now uses the **same flat row surface and full-width dividers**
  as expanded Compact, without a nested Parallel tool calls heading; each
  row retains its `toolBatchId` metadata for explicit batch identity.
  Standalone Thinking and tools use the same understated border treatment.
- **Both**: nested Thinking and tool details have no redundant left border or
  horizontal rail padding. Existing Markdown/CodeMirror rendering, diffs,
  tool streaming, long-session virtualization, keyboard accessibility,
  and transcript scrolling must be preserved.

A change of presentation mode must not change the underlying transcript, Pi
execution state, turn IDs, parallel metadata, or scroll-follow ownership.
Expanded Compact groups may be collapsed independently, and the UI should
retain their state across normal virtualized row mounting/unmounting.

## Completed turn work disclosure (Compact / Semi Compact only)

- After Pi's **whole agent run** settles, a turn with Thinking/tool activity
  shows one `Worked for …` disclosure even when it ends in Thinking, a tool, or
  a terminal failure without a final assistant text message.
- It is **collapsed by default** and contains all earlier assistant activity,
  including intermediate prose messages and their canonical `Used …` groups.
  The last assistant answer (when it follows the last activity) and any trailing
  terminal error/notice remain visible outside the disclosure. A thinking-only
  or tool-only response has no synthetic assistant text. Show a metadata-only footer when Pi provides the last model request’s metadata, including on interrupted turns.
- Exception: an interrupted turn whose earlier activity contains nonempty assistant prose starts expanded without the automatic fold animation. Its chronological messages remain readable; users can still manually collapse it. Thinking-only and tool-only interruptions keep the normal default.
- Full mode always renders the full transcript without this disclosure.
- Do not expose `Worked for …` merely when a model message or tool call ends.
  Steer can create multiple user turns during the same still-running Pi agent
  execution; all those turns remain unfolded until `agent_settled`.
- The disclosure reuses the Compact summary's text, icon/chevron on hover and
  focus, and keyboard-accessible button. When the *mounted live turn* first
  settles, its earlier activity automatically folds with the same short,
  transform-free grid-track transition as Semi Compact → `Used …`; respect
  reduced-motion settings. Restored history, virtualization remounts, and
  manual expansion/collapse remain instant. Manual expansion state survives
  ordinary virtualization remounts.
- The elapsed time uses a measured live `agent_start` → `agent_settled` duration
  if available. Restored sessions reconstruct wall-clock elapsed time using
  the first persisted Pi AssistantMessage start timestamp and the **last**
  model request start timestamp plus native `durationMs`, using tool-result
  completion timestamps to account for terminal tool execution. This includes
  intervening tool execution when Pi records its end timestamp and excludes
  user think/read time. When timing
  data is missing, show `Work details` without inventing a duration; do not
  subtract the user's prompt timestamp from the model start time. A measured
  subsecond response renders `<1s`, never `0s`.

## Semi Compact presentation (transcript-only)

The three timeline modes share the same authoritative runtime groups and Pi data:

- **Compact**: completed or running thinking/tool episodes are shown as `Used…` disclosures.
- **Full**: render all episodes as individual thinking/tool rows.
- **Semi Compact**: render **only the active, trailing thinking/tool episode of the current Pi run** using Full rows. As soon as assistant prose, a maintenance/system boundary, a new user turn, or `agent_settled` closes that episode, show it as a normal Compact `Used…` disclosure.

A standalone retry row still splits canonical groups, but does not close the preceding live Semi Compact episode while the run is unsettled. A tool's `done` state alone does **not** close the live episode: Pi can issue more
calls or reasoning before it settles. The live frontier therefore depends on
Pi's `isStreaming` lifecycle and the last canonical activity group of the
latest transcript turn. Historical turns are always Compact, including the
most recent one when no agent is running. New phases after intervening prose
can be revealed independently. Explicit parallel batches and the existing
smart-grouped Compact details are unchanged.

Semi Compact uses a short grid-track height transition between a live Full
episode and the Compact disclosure. It preserves the transcript's transform-free
virtualizer, CodeMirror sticky header contract, and reduced-motion preference.

**Visible extension messages:** In-run events participate in the ordinary activity fold, including a triggering event tagged with the new run ID. A final assistant answer remains visible even if an extension event follows it. Idle events do not create a fake agent run or Worked for disclosure. The native message/session identity is preserved.

Extension activity expands to the shared JSON tool-output viewer (14 px), with image thumbnails when supplied. Internal `details` is not rendered. Empty interrupted assistant records without a visible footer do not mount a transcript child. Metadata-only footers retain one line of height, without ordinary assistant prose padding.
