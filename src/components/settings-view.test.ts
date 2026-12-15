import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SETTINGS_GROUPS } from "./settings-view";

const source = fs.readFileSync(path.resolve("src/components/settings-view.tsx"), "utf8");
const css = fs.readFileSync(path.resolve("src/styles.css"), "utf8");

describe("settings workspace", () => {
  it("groups standard settings separately from optional modules", () => {
    expect(SETTINGS_GROUPS).toEqual([
      { label: "Settings", sections: [
        { id: "general", label: "General" },
        { id: "skills", label: "Skills" },
        { id: "tools", label: "Tools" },
        { id: "extensions", label: "Extensions" },
        { id: "system-prompt", label: "System prompt" },
        { id: "models", label: "Models & providers" },
      ] },
      { label: "Modules", sections: [
        { id: "tool-descriptions", label: "Tool descriptions" },
        { id: "tts", label: "Text to speech" },
      ] },
    ]);
    expect(source).toContain('aria-label="Settings sections"');
    expect(source).toContain("SETTINGS_GROUPS.map");
    expect(source).toContain('role="group"');
  });

  it("moves the tool-description toggle out of General without changing its wiring", () => {
    const general = source.slice(source.indexOf("function GeneralSettings("), source.indexOf("export function SettingsView("));
    expect(general).not.toContain("Human-readable tool descriptions");
    expect(source).toContain('activeSection === "tool-descriptions" ? <ToolDescriptionsSettings');
    expect(source).toContain('checked={preferToolDescriptions} disabled={toolDescriptionsReloadDisabled} onChange={(event) => onPreferToolDescriptionsChange(event.target.checked)}');
    expect(source).toContain('preferToolDescriptions={generalProps.preferToolDescriptions}');
    expect(source).toContain('toolDescriptionsReloadDisabled={generalProps.toolDescriptionsReloadDisabled}');
    expect(source).toContain('onPreferToolDescriptionsChange={generalProps.onPreferToolDescriptionsChange}');
  });

  it("uses the old split settings layout instead of a modal", () => {
    expect(source).toContain('className="settings-workspace"');
    expect(source).toContain('className="settings-sidebar"');
    expect(source).toContain('className="settings-main"');
    expect(source).toContain("Back to chat");
    expect(css).toContain(".settings-workspace");
    expect(css).toContain("grid-template-columns: var(--settings-sidebar-width, 260px) minmax(0, 1fr)");
    expect(source).toContain('"--chat-width": `${contentWidth}px`');
  });

  it("offers both ChatGPT palettes after Light and Dark without removing System", () => {
    expect(source).toMatch(/SettingsInlineSelect label="Theme"[^\n]+value: "system"[^\n]+value: "light"[^\n]+value: "dark"[^\n]+value: "chatgpt", label: "ChatGPT Light"[^\n]+value: "chatgpt-dark", label: "ChatGPT Dark"/);
  });

  it("exposes all four font choices in General", () => {
    expect(source).toContain('{ value: "sans", label: "Sans" }');
    expect(source).toContain('{ value: "mono", label: "Mono" }');
    expect(source).toContain('{ value: "miracode", label: "Miracode" }');
    expect(source).toContain('{ value: "system", label: "System" }');
  });

  it("exposes the selected font's letter spacing with an accessible range control", () => {
    expect(source).toContain('aria-label="Letter spacing"');
    expect(source).toContain('min={MIN_LETTER_SPACING} max={MAX_LETTER_SPACING} step={LETTER_SPACING_STEP}');
    expect(source).toContain('value={letterSpacing}');
    expect(source).toContain('onLetterSpacingChange(Number(event.target.value))');
  });

  it("exposes independent chat font size and whole-interface scale controls", () => {
    expect(source).toContain('aria-label="Font size"');
    expect(source).toContain('value={fontSize}');
    expect(source).toContain('onFontSizeChange(Number(event.target.value))');
    expect(source).toContain('aria-label="UI size"');
    expect(source).toContain('value={uiScale}');
    expect(source).toContain('onUiScaleChange(Number(event.target.value))');
  });

  it("exposes a global surface blur slider independent of background visibility", () => {
    expect(source).toMatch(/type="range"\s+min=\{0\}\s+max=\{MAX_SURFACE_BLUR\}\s+step=\{1\}/);
    expect(source).toContain('aria-label="Surface blur"');
    expect(source).toContain('value={surfaceBlur}');
    expect(source).toContain('onSurfaceBlurChange(normalizeSurfaceBlur(event.target.value))');
  });

  it("offers opt-in background completion notifications", () => {
    expect(source).toContain("Notify when a response finishes in the background");
    expect(source).toContain("onNotifyWhenBackgroundChange(event.target.checked)");
    expect(source).toContain("checked={notifyWhenBackground}");
  });

  it("offers an independent background completion sound switch", () => {
    expect(source).toContain("Play sound when background work finishes");
    expect(source).toContain("onSoundWhenBackgroundChange(event.target.checked)");
  });

  it("uses the app-wide 16px default for primary Settings controls", () => {
    expect(css).toMatch(/\.settings-row-copy strong\s*\{[\s\S]*?font-size:\s*16px;/);
    expect(css).toMatch(/\.settings-inline-trigger,[\s\S]*?font-size:\s*16px;/);
    expect(css).toMatch(/\.settings-sidebar-row,[\s\S]*?\.settings-back-to-chat\s*\{[\s\S]*?font-size:\s*16px;/);
  });

  it("owns select chevron placement instead of relying on the cramped native arrow", () => {
    expect(source).toContain('SettingsInlineSelect label="Theme"');
    expect(source).toContain('SettingsInlineSelect label="Font"');
    expect(source).toContain('SettingsInlineSelect label="Timeline detail"');
    expect(css).toMatch(/\.settings-inline-trigger,[\s\S]*?width:\s*max-content;/);
    expect(css).toMatch(/\.settings-inline-trigger,[\s\S]*?border:\s*0 !important;/);
  });
});
