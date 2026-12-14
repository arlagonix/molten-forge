# Composer dock + scroll restoration — November 8, 2026

Based on the user's full-source archive `molten-forge_2026-11-08_04-42-56.zip`.
Application version remains **2.1.1**.

## Implemented

- A single bottom-anchored `.composer-dock` owns the footer, extension widgets,
  message queue, and scroll-to-bottom button. The arrow sits exactly 16px above
  the dock (34px button + 16px gap) without depending on JS-calculated mask
  offsets.
- The transcript and dock now occupy distinct CSS grid rows, instead of an
  overlapping frame and absolute footer. The persistent `.transcript-frame`
  ends at the dock's top and applies a fixed 20px cosmetic fade. Removed both
  the theme-driven workaround and measured CSS mask/scroll-clearance offsets.
- Save per-(project,session) viewport state to `sessionStorage`, retaining
  both numeric position and logical visible-message anchoring.
- On Ctrl+R or returning to an existing conversation, restore its anchor once
  Pi history and TanStack Virtual are present. Fall back to numeric offset when
  messages were removed. Allow the reader to interrupt restoration.
- Stop marking a reader-scrolled conversation as 'at bottom' immediately before
  switching sessions. Capture state before project/session/new/fork/clone/restart
  operations. Request Pi state before history during resynchronization to avoid
  restoring against the previous session's path.
- Preserve normal follow-bottom behavior and existing scroll-reader rules.

## Checks run

- Chromium `tests/composer-layout.browser.py` — PASS, dark/light, extras and
  resize loops.
- Chromium `tests/composer-mask.browser.py` — PASS, visual pixel comparison.
- Chromium `tests/composer-dock.browser.py` — PASS (five geometry states).
- Node built-in release/lock/font verification scripts — 9/9 PASS.
- Independent TypeScript strict check of `src/core/reload-state.ts` — PASS.
- TypeScript parser checks of the changed TS/TSX files — PASS.
- Core session snapshot behavior — 7 standalone assertions PASS.

The full npm/Vitest/Tauri build was not executable in the sandbox: required npm
packages were unavailable offline and the npm registry could not be reached.
Run `npm ci`, `npm test`, and `npm run build` in the Windows repository and
verify Ctrl+R with a scrolled, long transcript. A Tauri/WebView2 runtime check
is still recommended because the browser tests use Chromium on Linux.

## Follow-up correction (November 8)

The first iteration still measured the mask/composer overlap and could expose
messages under the composer on `Ctrl+R`. The dock is now in the grid's second
row, the transcript is strictly clipped to the first row, and neither element
needs a runtime position calculation. The scroll-restoration implementation
was retained unchanged. The compositor can no longer expose transcript
content behind the composer if the WebView2 mask layer is dropped.

Regression checks: `tests/composer-dock.browser.py`,
`tests/composer-layout.browser.py`, `tests/composer-mask.browser.py`, and
`src/components/chat-scroll-integration.test.ts`.

### Follow-up checks

- `python tests/composer-dock.browser.py`: PASS — six states, including theme
  switching, transcript remounting, editor growth, queue growth and a short pane.
- `python tests/composer-layout.browser.py`: PASS — light/dark themes, 800/520/360px
  pane heights, crowded queue/widgets and textarea growth.
- `python tests/composer-mask.browser.py`: PASS — dark/light pixel fade, including
  verifying that even a disabled mask cannot reveal transcript pixels beneath
  the dock.
- Nine Node built-in release/lock/font checks: PASS.
- TypeScript syntax parser checks for changed TS/TSX: PASS.
- Full Vitest and build validation: unavailable in this environment because
  npm dependency installation failed; confirm on the Windows/Tauri target.

## Composer reload stabilization — November 8 (follow-up)

The previous dock refactor still positioned the jump arrow relative to the **dock**
while the actual form was a later child of the footer, after Pi queue and extension
widgets. A late widget/queue update could change the dock's intrinsic height and
detach the button from the composer. The old browser tests used a hard-coded
105px mock composer, and a transcript-only remount rather than real editor
controls. That did not validate the state transitions seen on application reload.

A `.composer-surface-slot` now wraps the form and scroll-to-bottom button.
It is a non-shrinking flex item: optional queue/status/widgets before the form
scroll/shrink before the form does. The single-row textarea starts at 42px and
the actions row is 45px regardless of font loading; React still adjusts the
textarea inline height for multiline drafts. The arrow is positioned 16px above
**the form itself**, never above the whole dock.

New `tests/composer-reload-stability.browser.py` loads the shipping CSS and a
realistic one-row composer, then checks fixed geometry across three full-document
remounts at 125% device pixel scale, late Pi queue/status hydration, theme
switching, and growing/reducing a draft. This does not emulate the native
Windows/WebView2 viewport or Pi RPC lifecycle. The exact trigger of the user's
6px reported displacement cannot be established from cropped screenshots alone.
Do not claim the native reload case verified until Windows testing.
