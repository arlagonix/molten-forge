# Retry, project-name reveal, Mermaid, and fullscreen polish (Nov 10, 2026)

- Keep one monotonic live `agent_start` timestamp until Pi emits `agent_settled`, even if an automatic retry starts another model attempt. This timing is a UI measurement; historical reconstructions still depend on Pi's recorded timestamps.
- Retry notices have consistent padding, rounded chrome, an error edge, wrapped details, and light/dark compatible tokens. This supersedes the earlier CSS override that removed padding and borders.
- Long project titles reveal at approximately 55 CSS pixels per second with gentle easing instead of the old 1.8-second maximum.
- `mermaid` and `mmd` fenced blocks default to a rendered preview and have a Source toggle. Mermaid loads on demand, debounces streaming updates, uses strict security mode, and falls back to readable source when requested. The preview works in fullscreen.
- Fullscreen code frame and CodeMirror gutter now use a translucent workspace tint instead of hiding the wallpaper behind an opaque panel.
- Steering/"Worked for" segmentation was deliberately not changed: separate sub-run timers require a product decision and Pi event-boundary testing.

## Dependency setup

The Mermaid renderer requires `mermaid@^11.17.2`. The execution environment cannot access the npm registry, so `package-lock.json` could not be resolved here. On a machine with npm access, run `npm install` once to regenerate the lock and fetch Mermaid before `npm test` and `npm run build`. Afterwards commit both package files together. Do not run `npm ci` before refreshing the lock.

## Tests and limitations

New regression tests cover retry start preservation, name reveal duration, Mermaid fence controls, and fullscreen CSS. No full Windows WebView2 verification was possible in this environment. The old Electron branch was not available to inspect here; Mermaid behavior is integrated with the current code-block framework rather than claimed as a direct legacy source port.

## Fullscreen Mermaid fit (Nov 10 follow-up)

The fullscreen Mermaid preview expands to use the available viewport width and height, preserving its SVG viewBox aspect ratio (centered with empty margins in the unused dimension). The fullscreen frame bypasses the regular code-viewer's 1400px width cap only while a Mermaid diagram preview is open. Some Mermaid SVGs include an inline max-width; the fullscreen-only rule overrides that constraint. Ordinary chat previews and fullscreen source/code remain unchanged.
