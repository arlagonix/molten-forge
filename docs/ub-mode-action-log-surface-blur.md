# Surface blur implementation log

1. Restored the native-tool-descriptions source archive as the baseline; discarded the later description-priority change. Pi and Rust files are unchanged.
2. Added a failing appearance storage test, then implemented normalization, read/write, the live Settings slider and one shell CSS variable.
3. Added an opt-in CSS glass mode behind `@supports`, using the same wallpaper layer for static and animated media. Preserve the original opaque mode at 0 px.
4. Detected the transcript mask's backdrop-root constraint. In glass mode only, replaced it with a 20 px gradient over the clipped transcript edge; retained the original dock geometry and default mask.
5. Verified real pixel contrast for all main target surfaces at 1 and 17 px in dark and light Chromium fixtures; checked the animated layer stacking and exact 0 px restoration after transitions settle. Existing wallpaper-opacity, background-visibility, opaque-surfaces, composer-mask, settings-background-divider, monokai-shell, background-sizing and background-alignment browser regressions passed. Storage behavior passed with Node's native TypeScript stripping; existing Node suite passed 34/34. Updated the old no-blur assertions to constrain filters to the opt-in mode.
6. Full Vitest and TypeScript build could not complete because frontend dependencies are unavailable. Rust tests could not run because Cargo is unavailable. Windows WebView2 performance and full app interaction remain to be verified. No version bump or external dependency change.
