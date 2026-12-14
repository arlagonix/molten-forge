# Chat scroll-following

This document is the source of truth for transcript auto-follow behavior.

## Core model

Scrolling has one explicit ownership bit: **auto follow is either on or off**.
Generation state and rendered state are intentionally separate.

### Auto follow on

While Pi is generating and auto follow is on:

- the visible transcript updates live;
- Molten Forge uses the mature Electron moving-bottom `requestAnimationFrame` lerp;
- every animation frame re-reads the **current** legal transcript bottom;
- the next scroll position is `current + (target - current) * 0.12` until it settles within `0.5px`;
- bottom-follow never performs an explicit upward write when real layout contracts;
- transcript/content resize events re-arm the same lerp, including delayed Markdown and CodeMirror geometry changes;
- token, thinking, tool, retry, Markdown, ResizeObserver, and virtualizer events do not own separate competing scroll algorithms.

This is intentionally the same animation model that made the old Electron Molten Forge feel smooth. The target may move while the animation is running; the lerp follows it continuously instead of restarting fixed-duration animations.

### Auto follow off

When the reader takes control:

- auto follow turns off immediately;
- any active bottom-follow animation is cancelled;
- the currently visible transcript is frozen as a snapshot while authoritative Pi state continues to update in memory;
- generation events do not change the visible active turn;
- Molten Forge performs no generation-driven bottom scrolling.

The frozen visual transcript is the main layout-stability mechanism. We do not try to compensate for hundreds of streamed Markdown/tool/thinking reflows while the reader is above the live bottom.

## Manual ownership

Explicit reader input turns auto follow off:

- upward mouse/trackpad wheel;
- `ArrowUp`, `PageUp`, or `Home` outside editable controls;
- touch/pen interaction in the transcript;
- mouse interaction with the native scrollbar gutter;
- activating a height-changing Thinking/tool/Diff/Raw control **after leaving live bottom-follow**.

When Pi is streaming and auto follow still owns the viewport, activating an
activity disclosure must not freeze incoming Pi activity. Likewise, wheels that
a nested Thinking/tool/CodeMirror viewport can consume do not count as an outer
transcript scroll gesture; only when the inner viewport reaches its edge does
wheel input chain to the transcript and the usual reader ownership apply.

Downward scrolling while auto follow is already off never re-enables follow merely because the reader is "near" the bottom. The reader must actually reach the bottom (within a small `2px` numerical tolerance), or explicitly press the scroll-to-bottom control / start a new prompt or command.

No timeout re-enables auto follow. New tokens do not re-enable it.

## Visual freeze and final flush

Authoritative Pi transcript state always keeps updating, even while the UI is frozen.

The visible transcript uses:

```text
frozen snapshot ?? authoritative transcript
```

When the reader leaves the live bottom during generation, the last **committed visual array** becomes the frozen snapshot. Molten Forge deliberately does not snapshot a newer authoritative Pi delta that React has not painted yet. This freezes assistant tokens, Thinking lifecycle changes, tool output, retry blocks, and runtime regrouping together rather than trying to stabilize them independently.

The task boundary for releasing a frozen generation is Pi's `agent_settled` event. At settlement:

1. capture a logical reader anchor if auto follow is still off;
2. remove the frozen snapshot so the latest authoritative transcript appears once;
3. preserve that anchor through the bounded final layout settle;
4. keep auto follow **off**.

If the reader manually returns to the bottom before `agent_settled`, the frozen snapshot is released immediately and live rendering/following resumes.

## Returning to the application window

Restoring focus alone must **not** cause a forced scroll-to-bottom or reset
virtualized row measurements. The normal live-follow lerp and ResizeObserver
already track streamed content, and an unconditional focus jump makes text
visibly move when the user is already at the bottom. Only recover a genuinely
frozen visual snapshot (or mistaken non-scrollable short-chat follow state),
without overriding intentional reading above the bottom.

## Reader anchor

The old Molten Forge logical-anchor idea is retained, but only for the bounded final visual flush and explicit reader-triggered layout transactions such as expanding/collapsing Thinking/tools or switching Diff/Raw. It is not a continuous generation-time correction loop.

An anchor stores:

- visible `data-message-id`;
- a child-element path inside that message;
- the child's offset from the transcript viewport top.

After the final flush, Molten Forge resolves the same element and corrects `scrollTop` so the same content remains at the same screen Y position. A short bounded settle window catches virtualization/Markdown/CodeMirror measurements from that one flush.

## Virtualization and CodeMirror geometry

TanStack Virtual remains transform-free so sticky code headers continue to work. React commits the virtual list height (`getTotalSize()`) and each row’s `top` together rather than relying on the direct-DOM position optimization. This includes new rows in short chats that have no scrollbar or scroll event. The scroll-margin observer attaches when the first populated list appears.

TanStack row-size scroll correction is disabled while:

- auto follow owns the viewport, including after Pi settles;
- Pi is streaming; or
- Molten Forge is preserving the reader anchor through the final visual flush or restoring a saved viewport.

This keeps one scroll-position owner at a time. While auto follow is armed, composer resizing re-arms the bottom loop through its geometry observer rather than issuing its own scroll write. The content observer also stays active after settlement to account for late Worked-for collapse and Markdown measurements. The old monotonic streaming row-height floor stays removed: virtual rows always report their real measured height, so legitimate Thinking/tool collapse cannot leave phantom blank space.

Native browser scroll anchoring stays disabled (`overflow-anchor: none`) on both the transcript scroller and transcript content.

CodeMirror must not introduce a second asynchronous geometry pipeline:

- editor mount, wrapping changes, and streamed document edits use React layout effects so the editor is updated before paint;
- syntax highlighting is color-only so delayed language loading cannot change font metrics and wrapping;
- CodeMirror reserves a stable scrollbar gutter to avoid width/line-wrap oscillation when internal scrolling appears;
- virtualized Markdown blocks own a `ResizeObserver` and continuously report their real height, so a late CodeMirror measurement cannot leave the inner Markdown virtualizer with a stale estimate;
- those real geometry changes only re-arm the same bottom lerp when auto follow is active.

## Thinking/tool lifecycle

Activity expansion is deterministic and must survive React remounts caused by runtime regrouping:

```text
manual user override ?? (running && autoExpandSetting)
```

Therefore:

- running + auto-expand -> expanded;
- completed + no manual override -> collapsed;
- a manual user choice is respected.

Thinking is considered complete not only on Pi's explicit `thinking_end`, but also on the first subsequent assistant text or tool-call event. Some provider/event paths transition directly from reasoning deltas into answer text; the UI must stop the Thinking spinner and collapse the block at that transition rather than waiting for the whole assistant message to finish.

Running expanded Thinking has a bounded inner viewport (`52dvh`, capped at `560px`) with its own vertical scrolling. As reasoning streams, that nested pane follows its own bottom when it overflows so the newest reasoning stays visible. This inner follow must only write the Thinking pane's `scrollTop`; it must never call or mutate the transcript auto-follow, reader-anchor, or sticky-scroll state.

Once Thinking completes, an expanded block drops the inner max-height/vertical scrollbar and uses its full natural height. This keeps active streaming bounded without forcing completed reasoning into a nested scroll pane.

Nested scroll surfaces (running Thinking, tool-text viewers, and CodeMirror code blocks) must use normal vertical scroll chaining: consume wheel motion while the inner surface can scroll, then hand it back to the transcript at the edge. Do not use vertical `overscroll-behavior: contain` on these surfaces; it creates dead wheel zones. Chat-width resize gutters sit above the transcript for pointer dragging, so their wheel handler explicitly forwards vertical wheel motion into the transcript and applies the same manual-reader ownership rules.

## Explicit landings

Sending a prompt, transcript-producing command, opening a populated history/session, or pressing the scroll-to-bottom control explicitly arms auto follow and lands at the latest content.

Empty sessions land at `scrollTop = 0` and remain non-scrollable until content exists.

## Testing contract

Regression coverage must include:

- the old `0.12` moving-bottom lerp and `0.5px` settle epsilon;
- continuously re-reading the current bottom while the rAF loop is active;
- no explicit upward auto-follow writes;
- explicit reader input disabling follow;
- no automatic near-bottom resumption;
- manual return to the real bottom re-enabling follow;
- visible transcript snapshot while authoritative items continue changing;
- one final flush at `agent_settled`;
- logical anchor preservation through that flush;
- no monotonic streaming measurement floor;
- TanStack correction disabled while streaming/final-flush settling;
- native browser anchoring disabled;
- CodeMirror pre-paint mount/update geometry and stable scrollbar gutter;
- ResizeObserver-backed virtual Markdown block measurement;
- deterministic Thinking/tool auto-collapse across remounts;
- Thinking completion on explicit `thinking_end` and on first following text/tool activity;
- bounded/auto-following running Thinking, full-height completed Thinking, and large user prompts;
- empty-history top landing and populated-history bottom landing.


## Dock-owned transcript height and horizontal stability

The chat pane's CSS grid has two rows: a scrollable, clipped `.transcript-frame`
first, followed by a normal-flow `.composer-dock` second. Composer, queue and
extension widgets cannot overlap the transcript or alter its position through
JavaScript-calculated offsets. The first row retains at least
`min(160px, 33%)` of the pane height even when the composer is crowded.

The transcript has 48px of bottom padding, clearing the frame's fixed 20px
edge fade with extra space for the final message metadata and hover actions. The fade
has no runtime measurement dependency and never extends behind the composer.
Even if WebView2 skips painting a CSS mask during reload or a theme change,
transcript text is physically clipped at the dock boundary.

`scrollbar-gutter: stable` stays active in populated, empty and history-loading
states. The composer mirrors the physical transcript center, so native
scrollbar changes cannot make the editor jump horizontally. On layout size
changes, the app only updates existing bottom-follow and reader-scroll state;
no element coordinates are written.

## Settings and appearance reflow

Opening Settings must not unmount the active transcript. The chat stays mounted behind the Settings workspace so its virtualizer, scroll state, and reader ownership survive arbitrary setting changes.

Geometry-changing settings use the existing reader-anchor transaction:

- font changes preserve the same logical visible content when the reader owns the viewport;
- running Thinking/tool auto-expand changes preserve the current reader anchor;
- if bottom-follow owns the viewport, a geometry-changing setting keeps the transcript pinned to the authoritative bottom;
- theme/background-only changes do not create a new scroll owner.

## Scroll-to-bottom affordance

When the reader is meaningfully away from the bottom, Molten Forge shows the dedicated down-arrow affordance above the composer. Small numerical bottom offsets do not show it.

Activating it is an explicit landing:

- release any frozen streaming snapshot;
- clear reader-anchor ownership;
- jump immediately to the current legal bottom;
- re-arm normal bottom-follow;
- settle again after pending virtualizer/Markdown measurements so the control cannot land on a stale pre-flush bottom.

The control sits 16px above the top of the normal-flow composer dock,
using CSS positioning relative to that dock (34px button + 16px gap).
It follows queued messages or editor growth without any mask or viewport
coordinate calculations.

For queued messages and short-window multiline drafts, also see
`docs/pi-queue-and-composer.md`. A ResizeObserver on the dock and scroll
viewport only updates bottom-follow/reader scroll state when their sizes change.

## Composer edge fade (revised November 8)

The old absolute composer overlay and `--composer-overlay-clearance` /
`--composer-fade-inset` calculations were removed after they caused transcript
text to leak beneath the editor on reload. `.transcript-frame` is a stable
non-scrolling grid child that ends exactly at `.composer-dock`'s top. The
20px edge mask lives only on that frame and no longer needs a moving horizon.
There is no backdrop blur or extra tinted slab. Empty/loading history does
not use the mask. CSS layout, not React measurements, owns the visible edge.

## Semi Compact automatic episode contraction

While the agent streams, the latest trailing thinking/tool episode is visible
as Full rows. When its phase ends, a short height animation replaces those
rows with a Compact `Used…` disclosure. The animation never uses CSS transforms
or an independent transcript scroll writer. Existing ResizeObserver and
virtualizer measurements own height changes; manual-reader freeze and the
agent-settled final reader-anchor flush remain authoritative. When reduced
motion is preferred, the transition is instantaneous.

## November 8, 2026: dock and reload restoration

One CSS grid owns both the transcript and composer. The normal-flow dock
contains the footer, queue, extension widgets and scroll-to-bottom button.
The arrow remains 16px above it. The transcript frame ends at the dock,
so masking is only a cosmetic edge fade. No ResizeObserver or theme event
computes a mask/composer position.

For reader-owned scroll positions, each tab stores per-(project,session)
scroll snapshots in `sessionStorage`. Snapshots include the first visible message
ID, nested element path and viewport pixel offset. When Pi restores history,
TanStack Virtual navigates to the original logical turn, then aligns the exact
visible anchor over bounded late geometry updates. Numeric `scrollTop` is kept
as a fallback for messages removed from history. Auto-follow remains active only
for bottom-owned positions, and user wheel/pointer input interrupts restoration.

State is saved after reader scrolling, before switching sessions, and on reload.
Pi `get_state` now precedes the history request during resynchronization so
history cannot restore using a previous session's key.


## November 11, 2026: keeping the bottom while composing

The normal-flow composer may grow as a draft wraps to additional lines. This
shortens the transcript grid row without changing its `scrollHeight`. Browsers
keep the old `scrollTop`, which moves a manually reached bottom out of view even
though the reader did not scroll upward. It was most visible when manual
bottom-follow had not yet re-armed, because the existing composer ResizeObserver
only corrected positions owned by active follow or an explicit reader lock.

Composer still owns textarea measurement and draft state. It calls one stable
App callback around the **synchronous height write**. The scroll controller
captures the bottom distance before the write and measures again afterward.
When the viewport was physically at bottom (within the existing 2px tolerance),
it corrects only **downward** to the new legal bottom and marks the write as
programmatic. Reader-owned mid-chat positions are left alone. No React state
updates, auto-follow rearming, extra scroll anchor, or new scroll writer are
introduced on each keystroke. The same callback handles pane-induced textarea
resize.

Regression: `src/core/chat-autoscroll.test.ts` tests the production target
function. `tests/composer-typing-scroll.browser.py` exercises the production CSS
and compiled core helper, verifying one-line typing, multiline growth,
contraction and preserving a mid-chat reader position in both themes.

## November 19, 2026: foreground recovery in a short chat

A chat containing only the first prompt can be much shorter than the transcript
viewport. The blank area below the prompt does **not** mean the reader is
away from the bottom: when `scrollHeight <= clientHeight`, the legal bottom is
`scrollTop = 0`. Stable scrollbar gutters can still receive pointer events
when no scrollbar is usable.

Do not freeze the visible Pi transcript for wheel/Up/scrollbar-gutter input
unless the outer transcript has a meaningful scroll range (>2px). When the
window returns to the foreground or Settings is dismissed during an active
Pi run, recover live following if a frozen snapshot is physically at bottom,
or a non-scrollable short chat lost following before a snapshot existed.
Remeasure TanStack's virtualized rows on return, then let the existing bottom
controller settle. Never steal the viewport from a reader with a scrollable
history who deliberately moved above the bottom. The 2px resume threshold
is not widened; no separate auto-follow scroll writer is introduced.

## Conversation search

Ctrl+F searches transcript records rather than DOM elements, including collapsed
and virtualized activity. Results are one per matching message/activity block;
the preview contains the first match. Enter / Shift+Enter and navigation buttons
move between results. Navigating to a result explicitly takes reader ownership
of scroll; only the target turn temporarily uses Full display, and only its
matching tool/Thinking block is forced open. The saved display mode and manual
disclosure preferences are not changed. Search does not persist session data.

Composer/transcript resize notifications with unchanged dimensions must not
trigger forced bottom writes. Explicit landings retain their existing behavior;
real dock/viewport resizes use the single normal bottom-follow controller.

### Stable multiline composer measurement (November 27, 2026)

Never reset the live textarea height to `auto` to measure a draft. Even if
its final height is unchanged, the temporary grid-row contraction can clamp
the transcript scroll position (reproduced as a 25px upward jump for a
two-line draft). Measure a hidden, out-of-flow copy at the same width instead,
then call the existing scroll controller only if the requested editor height
actually changes. Ordinary typing and deletion on the same visual line must
not cause a scroll write or restart bottom following. The browser fixture
covers real keystrokes, explicit and wrapped lines, capped drafts, contraction,
and manual-reader positions in both themes.

### In-flow virtual transcript rows (November 27, 2026)

Mounted turns occupy their actual document-flow heights. TanStack Virtual
continues to determine the visible range and estimate unmounted space.
A row's leading margin represents only omitted rows and inter-turn gaps;
a trailing spacer represents the remaining unmounted suffix. No fixed
list height or absolute row offsets are used. This prevents a new user
message from overlapping an assistant response while row measurements
are stale. The existing scroll ownership rules and composer measurement
remain unchanged.

### Nested flow and bounded short history (December 1, 2026)

Both virtualization layers now use in-flow mounted content, with estimates
only for omitted items. Long Markdown no longer imposes a fixed estimated
container height or absolute block offsets: a growing editor or Markdown block
moves subsequent text and turns immediately, before observer measurements.

For up to 24 conversation turns, all turns are mounted in ordinary flow; no
estimated spacers or virtualizer scroll correction are needed. Longer histories
still use TanStack ranges and retain the final turn while bottom-follow is
armed. Manual reading does not pin distant turns. Invalidation explicitly
remeasures mounted turns instead of assuming that clearing the measurement
cache will trigger a new ResizeObserver notification.

This addresses concrete layout risks but is not a confirmed reproduction of the
intermittent Windows/WebView2 painting failure. The composer and edge fade are
unchanged.

### Retry recovery (December 1, 2026)

Removing an active provider retry notice also checks for a stale frozen
visual snapshot at the physical bottom using the existing foreground recovery
rule. This is a lifecycle transition, not a timer or a token-driven scroll.
Do not release a snapshot while a reader anchor or recent manual gesture is
active, or while the reader is above the bottom. No additional scroll writer
is introduced. A genuine manual-reader snapshot still flushes at settlement.


### Read-only saved conversation navigation (December 3, 2026)

The read-only preview uses the same per-(project, session) viewport snapshots
and shared one-shot restoration as edit mode. Restore a saved logical message
anchor first, falling back to the saved numeric offset if the anchor is absent.
Persisted history rows use stable Pi entry IDs (with content-kind prefixes),
so their anchors survive an independent history load. Old snapshots and live
rows without persisted IDs may still require numeric fallback. An unvisited
populated conversation opens at the bottom; empty/error/loading views have no
bottom control. The existing 120px visibility threshold applies to a reader-local
bottom arrow, positioned 16px above the read-only status bar. Explicit bottom
landings settle through real virtual-list geometry; wheel, pointer, or keyboard
scrolling can cancel restoration. Preview scrolling and final navigation save
only the preview's own session, never the still-mounted live transcript.
The storage lifetime/size limits and incognito live-history policy are unchanged.
