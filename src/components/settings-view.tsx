import { useState, type CSSProperties } from "react";
import { invoke } from "@tauri-apps/api/core";
import { FolderIcon } from "./folder-icon";
import { SpeechSettingsPanel } from "../modules/tts/ui";
import {
  ArrowLeft,
  Bell,
  Volume2,
  Brain,
  Image as ImageIcon,
  Moon,
  Settings2,
  Puzzle,
  BookOpen,
  Sun,
  Type as TypeIcon,
  Wrench,
  ListTree,
  FileText,
  Layers,
} from "lucide-react";
import { MAX_SURFACE_BLUR, normalizeSurfaceBlur, normalizeBackgroundHorizontalAlignment, normalizeBackgroundVerticalAlignment, type BackgroundHorizontalAlignment, type BackgroundVerticalAlignment, normalizeBackgroundFit, normalizeBackgroundVolume, normalizeBackgroundPlaybackSpeed, type BackgroundFit, type BackgroundPlaybackSpeed, type BackgroundTheme, type ThemePreference } from "../core/appearance";
import { MIN_LETTER_SPACING, MAX_LETTER_SPACING, LETTER_SPACING_STEP, MIN_FONT_SIZE, MAX_FONT_SIZE, MIN_UI_SCALE, MAX_UI_SCALE, UI_SCALE_STEP, type AppFontFamily } from "../core/ui-preferences";
import type { CommandInfo, TranscriptItem } from "../core/chat-logic";
import { PiResourcesSettings } from "./pi-resources-settings";
import type { TimelineMode } from "../core/timeline-detail";
import { PiSkillsSettings } from "./pi-skills-settings";
import { PiToolsSettings } from "./pi-tools-settings";
import { PiModelsSettings, PiSystemPromptSettings } from "./pi-runtime-settings";
import type { ModelOption } from "../core/model-switcher";
import { SettingsInlineSelect } from "./settings-inline-select";

type BackgroundView = { name: string; url: string };
type BackgroundViews = Partial<Record<BackgroundTheme, BackgroundView>>;

export type SettingsSection = "general" | "skills" | "tools" | "extensions" | "system-prompt" | "models" | "tool-descriptions" | "tts";

type SettingsEntry = { id: SettingsSection; label: string };

export const SETTINGS_GROUPS: ReadonlyArray<{ label: string; sections: readonly SettingsEntry[] }> = [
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
];

const SETTINGS_SECTIONS = SETTINGS_GROUPS.flatMap(group => group.sections);
const SETTINGS_ICONS = {
  general: Settings2,
  skills: BookOpen,
  tools: Wrench,
  extensions: Puzzle,
  "system-prompt": FileText,
  models: Layers,
  "tool-descriptions": ListTree,
  tts: Volume2,
};

type SettingsViewProps = {
  activeSection: SettingsSection;
  runtimeKey: string;
  loadSystemPrompt: () => Promise<string>;
  loadModels: () => Promise<ModelOption[]>;
  promptUnavailable: string | null;
  modelsUnavailable: string | null;
  currentModel: ModelOption | null;
  cwd: string;
  commands: readonly CommandInfo[];
  transcriptItems: readonly TranscriptItem[];
  onReloadSkills: () => Promise<void>;
  reloadDisabled: boolean;
  sidebarWidth: number;
  contentWidth: number;
  resolvedTheme: BackgroundTheme;
  themePreference: ThemePreference;
  appFontFamily: AppFontFamily;
  fontSize: number;
  onFontSizeChange: (value: number) => void;
  uiScale: number;
  uiScaleError: string | null;
  onUiScaleChange: (value: number) => void;
  letterSpacing: number;
  onLetterSpacingChange: (value: number) => void;
  autoExpandThinking: boolean;
  timelineMode: TimelineMode;
  sessionView?: "threaded" | "flat";
  onSessionViewChange?: (value: "threaded" | "flat") => void;
  autoExpandTools: boolean;
  preferToolDescriptions: boolean;
  toolDescriptionsReloadDisabled: boolean;
  onPreferToolDescriptionsChange: (value: boolean) => void;
  notifyWhenBackground: boolean;
  soundWhenBackground: boolean;
  notificationError: string | null;
  backgroundImagesEnabled: boolean;
  /* MF appearance settings: phase 2 */
  surfaceBlur: number;
  onSurfaceBlurChange: (value: number) => void;
  wallpaperOverlayPercent: number;
  onWallpaperOverlayPercentChange: (value: number) => void;
  backgroundPlaybackSpeed: BackgroundPlaybackSpeed;
  onBackgroundPlaybackSpeedChange: (value: BackgroundPlaybackSpeed) => void;
  backgroundFit: BackgroundFit;
  onBackgroundFitChange: (value: BackgroundFit) => void;
  backgroundHorizontalAlignment: BackgroundHorizontalAlignment;
  onBackgroundHorizontalAlignmentChange: (value: BackgroundHorizontalAlignment) => void;
  backgroundVerticalAlignment: BackgroundVerticalAlignment;
  onBackgroundVerticalAlignmentChange: (value: BackgroundVerticalAlignment) => void;
  backgroundAudioEnabled: boolean;
  onBackgroundAudioEnabledChange: (value: boolean) => void;
  backgroundVolume: number;
  onBackgroundVolumeChange: (value: number) => void;
  backgroundPauseInactive: boolean;
  onBackgroundPauseInactiveChange: (value: boolean) => void;
  customBackgrounds: BackgroundViews;
  backgroundPickerTheme: BackgroundTheme | null;
  backgroundError: string | null;
  onSectionChange: (section: SettingsSection) => void;
  onBackToChat: () => void;
  onThemePreferenceChange: (theme: ThemePreference) => void;
  onAppFontFamilyChange: (font: AppFontFamily) => void;
  onAutoExpandThinkingChange: (value: boolean) => void;
  onTimelineModeChange: (value: TimelineMode) => void;
  onAutoExpandToolsChange: (value: boolean) => void;
  onNotifyWhenBackgroundChange: (value: boolean) => void;
  onSoundWhenBackgroundChange: (value: boolean) => void;
  onBackgroundImagesEnabledChange: (value: boolean) => void;
  onChooseBackgroundImage: (theme: BackgroundTheme) => void;
  onClearBackgroundImage: (theme: BackgroundTheme) => void;
};

function GeneralSettingsHeading() {
  const [error, setError] = useState<string | null>(null);
  const open = async () => {
    setError(null);
    try { await invoke("open_pi_folder"); }
    catch (reason) { setError(String(reason)); }
  };
  return <>
    <div className="settings-section-heading">
      <h2>General</h2>
      <button type="button" className="icon-button tiny" title="Open Pi folder" aria-label="Open Pi folder" onClick={() => void open()}><FolderIcon size={15} /></button>
    </div>
    {error && <p className="settings-inline-error" role="alert">{error}</p>}
  </>;
}

function ToolDescriptionsSettings({
  preferToolDescriptions,
  toolDescriptionsReloadDisabled,
  onPreferToolDescriptionsChange,
}: Pick<SettingsViewProps, "preferToolDescriptions" | "toolDescriptionsReloadDisabled" | "onPreferToolDescriptionsChange">) {
  return (
    <div className="settings-page-scroll">
      <div className="settings-page-content">
        <section className="settings-section">
          <h2>Tool descriptions</h2>
          <div className="settings-panel">
            <label className="settings-switch-row">
              <span className="settings-row-icon"><ListTree size={16} /></span>
              <span className="settings-row-copy">
                <strong>Human-readable tool descriptions</strong>
                <small>Optional module, off by default. Require descriptions for native coding tools and compatible extension tools. Prefer available descriptions over raw arguments. Changing this setting reloads Pi automatically when idle.</small>
              </span>
              <input type="checkbox" checked={preferToolDescriptions} disabled={toolDescriptionsReloadDisabled} onChange={(event) => onPreferToolDescriptionsChange(event.target.checked)} />
              <span className="settings-switch" aria-hidden="true" />
            </label>
          </div>
        </section>
      </div>
    </div>
  );
}

function GeneralSettings({
  resolvedTheme,
  themePreference,
  appFontFamily,
  fontSize,
  onFontSizeChange,
  uiScale,
  uiScaleError,
  onUiScaleChange,
  letterSpacing,
  onLetterSpacingChange,
  autoExpandThinking,
  timelineMode,
  sessionView = "threaded",
  onSessionViewChange,
  autoExpandTools,
  notifyWhenBackground,
  soundWhenBackground,
  notificationError,
  backgroundImagesEnabled,
  surfaceBlur,
  onSurfaceBlurChange,
  wallpaperOverlayPercent,
  onWallpaperOverlayPercentChange,
  backgroundPlaybackSpeed,
  onBackgroundPlaybackSpeedChange,
  backgroundFit,
  onBackgroundFitChange,
  backgroundHorizontalAlignment,
  onBackgroundHorizontalAlignmentChange,
  backgroundVerticalAlignment,
  onBackgroundVerticalAlignmentChange,
  backgroundAudioEnabled,
  onBackgroundAudioEnabledChange,
  backgroundVolume,
  onBackgroundVolumeChange,
  backgroundPauseInactive,
  onBackgroundPauseInactiveChange,
  customBackgrounds,
  backgroundPickerTheme,
  backgroundError,
  onThemePreferenceChange,
  onAppFontFamilyChange,
  onAutoExpandThinkingChange,
  onTimelineModeChange,
  onAutoExpandToolsChange,
  onNotifyWhenBackgroundChange,
  onSoundWhenBackgroundChange,
  onBackgroundImagesEnabledChange,
  onChooseBackgroundImage,
  onClearBackgroundImage,
}: Omit<
  SettingsViewProps,
  "runtimeKey" | "loadSystemPrompt" | "loadModels" | "promptUnavailable" | "modelsUnavailable" | "currentModel" | "activeSection" | "cwd" | "commands" | "transcriptItems" | "onReloadSkills" | "reloadDisabled" | "sidebarWidth" | "contentWidth" | "onSectionChange" | "onBackToChat" | "preferToolDescriptions" | "toolDescriptionsReloadDisabled" | "onPreferToolDescriptionsChange"
>) {
  return (
    <div className="settings-page-scroll">
      <div className="settings-page-content">
        <section className="settings-section">
          <GeneralSettingsHeading />
          <div className="settings-panel">
            <div className="settings-control-row">
              <span className="settings-row-icon">
                {resolvedTheme === "light" ? <Sun size={16} /> : <Moon size={16} />}
              </span>
              <span className="settings-row-copy">
                <strong>Theme</strong>
                <small>Choose the app appearance, or follow your system.</small>
              </span>
              <SettingsInlineSelect label="Theme" value={themePreference} options={[{ value: "system", label: "System" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "chatgpt", label: "ChatGPT Light" }, { value: "chatgpt-dark", label: "ChatGPT Dark" }]} onChange={(value) => onThemePreferenceChange(value as ThemePreference)} />
            </div>

            <div className="settings-control-row">
              <span className="settings-row-icon"><TypeIcon size={16} /></span>
              <span className="settings-row-copy">
                <strong>Font</strong>
                <small>Choose IBM Plex Sans, JetBrains Mono, Miracode, or the native system font (ChatGPT-style).</small>
              </span>
              <SettingsInlineSelect label="Font" value={appFontFamily} options={[{ value: "sans", label: "Sans" }, { value: "mono", label: "Mono" }, { value: "miracode", label: "Miracode" }, { value: "system", label: "System" }]} onChange={(value) => onAppFontFamilyChange(value as AppFontFamily)} />
            </div>

            <div className="settings-control-row settings-wallpaper-overlay-row settings-letter-spacing-row">
              <span className="settings-row-icon"><TypeIcon size={16} /></span>
              <span className="settings-row-copy">
                <strong>Font size</strong>
                <small>Chat text and composer size. Each font remembers its own value.</small>
              </span>
              <input className="settings-wallpaper-overlay-slider" type="range"
                min={MIN_FONT_SIZE} max={MAX_FONT_SIZE} step={1}
                value={fontSize} onChange={(event) => onFontSizeChange(Number(event.target.value))}
                aria-label="Font size" aria-valuetext={`${fontSize} px`} />
              <output className="settings-wallpaper-overlay-value">{fontSize} px</output>
            </div>

            <div className="settings-control-row settings-wallpaper-overlay-row settings-letter-spacing-row">
              <span className="settings-row-icon"><TypeIcon size={16} /></span>
              <span className="settings-row-copy">
                <strong>Letter spacing</strong>
                <small>Adjust character spacing for the selected font. Each font remembers its own value.</small>
              </span>
              <input className="settings-wallpaper-overlay-slider" type="range"
                min={MIN_LETTER_SPACING} max={MAX_LETTER_SPACING} step={LETTER_SPACING_STEP}
                value={letterSpacing} onChange={(event) => onLetterSpacingChange(Number(event.target.value))}
                aria-label="Letter spacing" aria-valuetext={`${letterSpacing.toFixed(1)} px`} />
              <output className="settings-wallpaper-overlay-value">{letterSpacing.toFixed(1)} px</output>
            </div>

            <div className="settings-control-row settings-wallpaper-overlay-row settings-letter-spacing-row">
              <span className="settings-row-icon"><Settings2 size={16} /></span>
              <span className="settings-row-copy">
                <strong>UI size</strong>
                <small>Scale the entire interface, including icons, controls and chat.</small>
                {uiScaleError && <small role="status">{uiScaleError}</small>}
              </span>
              <input className="settings-wallpaper-overlay-slider" type="range"
                min={MIN_UI_SCALE} max={MAX_UI_SCALE} step={UI_SCALE_STEP}
                value={uiScale} onChange={(event) => onUiScaleChange(Number(event.target.value))}
                aria-label="UI size" aria-valuetext={`${uiScale}%`} />
              <output className="settings-wallpaper-overlay-value">{uiScale}%</output>
            </div>

            <div className="settings-control-row">
              <span className="settings-row-icon"><ListTree size={16} /></span>
              <span className="settings-row-copy"><strong>Conversation view</strong><small>Threaded groups forks beneath their parent; Flat sorts conversations by recent activity.</small></span>
              <SettingsInlineSelect label="Conversation view" value={sessionView} options={[{ value: "threaded", label: "Threaded" }, { value: "flat", label: "Flat" }]} onChange={value => onSessionViewChange?.(value === "flat" ? "flat" : "threaded")} />
            </div>

            <div className="settings-control-row">
              <span className="settings-row-icon"><Wrench size={16} /></span>
              <span className="settings-row-copy">
                <strong>Timeline detail</strong>
                <small>Compact summarizes activity; Semi Compact shows the current activity in Full while Pi works; Full shows all calls.</small>
              </span>
              <SettingsInlineSelect label="Timeline detail" value={timelineMode} options={[{ value: "compact", label: "Compact" }, { value: "semi-compact", label: "Semi Compact" }, { value: "full", label: "Full" }]} onChange={(value) => onTimelineModeChange(value as TimelineMode)} />
            </div>

            <label className="settings-switch-row">
              <span className="settings-row-icon"><Brain size={16} /></span>
              <span className="settings-row-copy">
                <strong>Auto-expand thinking</strong>
                <small>In Full and Semi Compact, open active thinking while the model is reasoning. Completed thinking collapses automatically.</small>
              </span>
              <input
                type="checkbox"
                checked={autoExpandThinking}
                onChange={(event) => onAutoExpandThinkingChange(event.target.checked)}
              />
              <span className="settings-switch" aria-hidden="true" />
            </label>

            <label className="settings-switch-row">
              <span className="settings-row-icon"><Wrench size={16} /></span>
              <span className="settings-row-copy">
                <strong>Auto-expand tool calls</strong>
                <small>In Full and Semi Compact, open tool details while a call is active. Completed calls collapse automatically.</small>
              </span>
              <input
                type="checkbox"
                checked={autoExpandTools}
                onChange={(event) => onAutoExpandToolsChange(event.target.checked)}
              />
              <span className="settings-switch" aria-hidden="true" />
            </label>

            <label className="settings-switch-row">
              <span className="settings-row-icon"><Volume2 size={16} /></span>
              <span className="settings-row-copy">
                <strong>Play sound when background work finishes</strong>
                <small>Play a short system sound when Pi finishes in the background. Turn this off to silence completion sounds without disabling system notifications.</small>
              </span>
              <input
                type="checkbox"
                checked={soundWhenBackground}
                onChange={(event) => onSoundWhenBackgroundChange(event.target.checked)}
              />
              <span className="settings-switch" aria-hidden="true" />
            </label>

            <label className="settings-switch-row">
              <span className="settings-row-icon"><Bell size={16} /></span>
              <span className="settings-row-copy">
                <strong>Notify when a response finishes in the background</strong>
                <small>Show a system notification only if Molten Forge is not focused when Pi completes its response.</small>
              </span>
              <input
                type="checkbox"
                checked={notifyWhenBackground}
                onChange={(event) => onNotifyWhenBackgroundChange(event.target.checked)}
              />
              <span className="settings-switch" aria-hidden="true" />
            </label>
            {notificationError && <div className="settings-inline-error" role="alert">{notificationError}</div>}
          </div>
        </section>

        <section className="settings-section">
          <h2>Background</h2>
          <div className="settings-panel">
            <label className="settings-switch-row">
              <span className="settings-row-icon"><ImageIcon size={16} /></span>
              <span className="settings-row-copy">
                <strong>Show background</strong>
                <small>Display a static image, GIF or video throughout the app.</small>
              </span>
              <input
                type="checkbox"
                checked={backgroundImagesEnabled}
                onChange={(event) => onBackgroundImagesEnabledChange(event.target.checked)}
              />
              <span className="settings-switch" aria-hidden="true" />
            </label>

            <div className="settings-control-row settings-wallpaper-overlay-row">
              <span className="settings-row-icon"><ImageIcon size={16} /></span>
              <span className="settings-row-copy">
                <strong>Wallpaper overlay</strong>
                <small>Adjust wallpaper visibility throughout the app. 0% hides it.</small>
              </span>
              <input
                className="settings-wallpaper-overlay-slider"
                type="range" min={0} max={25} step={1}
                value={wallpaperOverlayPercent}
                onChange={(event) => onWallpaperOverlayPercentChange(Number(event.target.value))}
                disabled={!backgroundImagesEnabled}
                aria-label="Wallpaper overlay opacity"
              />
              <output className="settings-wallpaper-overlay-value">{wallpaperOverlayPercent}%</output>
            </div>
            <div className="settings-control-row settings-wallpaper-overlay-row">
              <span className="settings-row-icon"><Layers size={16} /></span>
              <span className="settings-row-copy">
                <strong>Surface blur</strong>
                <small>Blur the backdrop of interface surfaces. 0 px turns it off.</small>
              </span>
              <input className="settings-wallpaper-overlay-slider" type="range" min={0} max={MAX_SURFACE_BLUR} step={1}
                value={surfaceBlur} onChange={(event) => onSurfaceBlurChange(normalizeSurfaceBlur(event.target.value))}
                aria-label="Surface blur" aria-valuetext={`${surfaceBlur} px`} />
              <output className="settings-wallpaper-overlay-value">{surfaceBlur} px</output>
            </div>
            <div className="settings-control-row">
              <span className="settings-row-icon"><ImageIcon size={16} /></span>
              <span className="settings-row-copy">
                <strong>Background sizing</strong>
                <small>Fit shows the entire media; Cover crops; Stretch fills without preserving proportions.</small>
              </span>
              <SettingsInlineSelect label="Background sizing" value={backgroundFit} options={[{ value: "contain", label: "Fit" }, { value: "cover", label: "Cover" }, { value: "fill", label: "Stretch" }]} onChange={(value) => onBackgroundFitChange(normalizeBackgroundFit(value))} />
            </div>
            <div className="settings-control-row">
              <span className="settings-row-icon"><ImageIcon size={16} /></span>
              <span className="settings-row-copy">
                <strong>Horizontal alignment</strong>
                <small>Position the background horizontally in Fit or Cover mode.</small>
              </span>
              <SettingsInlineSelect label="Horizontal alignment" value={backgroundHorizontalAlignment} options={[{ value: "left", label: "Left" }, { value: "center", label: "Center" }, { value: "right", label: "Right" }]} onChange={(value) => onBackgroundHorizontalAlignmentChange(normalizeBackgroundHorizontalAlignment(value))} />
            </div>
            <div className="settings-control-row">
              <span className="settings-row-icon"><ImageIcon size={16} /></span>
              <span className="settings-row-copy">
                <strong>Vertical alignment</strong>
                <small>Position the background vertically in Fit or Cover mode.</small>
              </span>
              <SettingsInlineSelect label="Vertical alignment" value={backgroundVerticalAlignment} options={[{ value: "top", label: "Top" }, { value: "center", label: "Center" }, { value: "bottom", label: "Bottom" }]} onChange={(value) => onBackgroundVerticalAlignmentChange(normalizeBackgroundVerticalAlignment(value))} />
            </div>
            <div className="settings-control-row">
              <span className="settings-row-icon"><ImageIcon size={16} /></span>
              <span className="settings-row-copy">
                <strong>Video playback speed</strong>
                <small>Adjust the speed of looping MP4 and WebM backgrounds.</small>
              </span>
              <SettingsInlineSelect label="Video playback speed" value={String(backgroundPlaybackSpeed)} options={[{ value: "0.5", label: "0.5×" }, { value: "1", label: "1×" }, { value: "2", label: "2×" }]} onChange={(value) => onBackgroundPlaybackSpeedChange(normalizeBackgroundPlaybackSpeed(value))} />
            </div>
            <label className="settings-switch-row">
              <span className="settings-row-icon"><Volume2 size={16} /></span>
              <span className="settings-row-copy">
                <strong>Background audio</strong>
                <small>Play sound from video backgrounds when playback is active.</small>
              </span>
              <input type="checkbox" checked={backgroundAudioEnabled} onChange={(event) => onBackgroundAudioEnabledChange(event.target.checked)} />
              <span className="settings-switch" aria-hidden="true" />
            </label>
            <div className="settings-control-row settings-wallpaper-overlay-row">
              <span className="settings-row-icon"><Volume2 size={16} /></span>
              <span className="settings-row-copy">
                <strong>Background volume</strong>
                <small>Adjust video audio independently of notification sounds.</small>
              </span>
              <input className="settings-wallpaper-overlay-slider" type="range" min={0} max={100} step={1}
                value={backgroundVolume} onChange={(event) => onBackgroundVolumeChange(normalizeBackgroundVolume(event.target.value))}
                disabled={!backgroundAudioEnabled || !backgroundImagesEnabled} aria-label="Background volume" />
              <output className="settings-wallpaper-overlay-value">{backgroundVolume}%</output>
            </div>
            <label className="settings-switch-row">
              <span className="settings-row-icon"><ImageIcon size={16} /></span>
              <span className="settings-row-copy">
                <strong>Pause animated backgrounds when inactive</strong>
                <small>Pause videos and hide GIFs when Molten Forge loses focus or is minimized.</small>
              </span>
              <input type="checkbox" checked={backgroundPauseInactive} onChange={(event) => onBackgroundPauseInactiveChange(event.target.checked)} />
              <span className="settings-switch" aria-hidden="true" />
            </label>
            {(["light", "dark"] as const).map((backgroundTheme) => {
              const customBackground = customBackgrounds[backgroundTheme];
              const label = `${backgroundTheme === "light" ? "Light" : "Dark"} background`;
              return (
                <div className="settings-background-row" key={backgroundTheme}>
                  <span className="settings-row-icon"><ImageIcon size={16} /></span>
                  <span className="settings-row-copy">
                    <strong>{label}</strong>
                    <small title={customBackground?.name}>{customBackground?.name ?? "Default image"}</small>
                  </span>
                  <div className="settings-background-actions">
                    {customBackground && (
                      <button
                        className="settings-text-button"
                        type="button"
                        onClick={() => onClearBackgroundImage(backgroundTheme)}
                        disabled={backgroundPickerTheme !== null}
                      >
                        Clear
                      </button>
                    )}
                    <button
                      className="settings-choose-button"
                      title="Choose JPEG, PNG, WebP, AVIF, GIF, MP4 or WebM"
                      type="button"
                      onClick={() => onChooseBackgroundImage(backgroundTheme)}
                      disabled={backgroundPickerTheme !== null}
                    >
                      {backgroundPickerTheme === backgroundTheme ? "Choosing…" : "Choose…"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {backgroundError && <div className="settings-inline-error" role="alert">{backgroundError}</div>}
        </section>
      </div>
    </div>
  );
}

export function SettingsView({
  activeSection,
  runtimeKey, loadSystemPrompt, loadModels, promptUnavailable, modelsUnavailable, currentModel,
  cwd,
  commands,
  transcriptItems,
  onReloadSkills,
  reloadDisabled,
  sidebarWidth,
  contentWidth,
  onSectionChange,
  onBackToChat,
  ...generalProps
}: SettingsViewProps) {
  return (
    <div
      className="settings-workspace"
      style={{
        "--settings-sidebar-width": `${sidebarWidth}px`,
        "--chat-width": `${contentWidth}px`,
      } as CSSProperties}
    >
      <aside className="settings-sidebar">
        <div className="settings-sidebar-titlebar" data-tauri-drag-region>
          <strong className="molten-forge-title">Molten Forge</strong>
        </div>

        <nav className="settings-sidebar-nav" aria-label="Settings sections">
          {SETTINGS_GROUPS.map(group => (
            <div className="settings-sidebar-group" key={group.label} role="group" aria-label={group.label}>
              <div className="settings-sidebar-group-label" aria-hidden="true">{group.label}</div>
              {group.sections.map(section => {
                const Icon = SETTINGS_ICONS[section.id];
                return (
                  <button
                    key={section.id}
                    type="button"
                    className={`settings-sidebar-row ${activeSection === section.id ? "active" : ""}`}
                    onClick={() => onSectionChange(section.id)}
                    aria-current={activeSection === section.id ? "page" : undefined}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span>{section.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <button className="settings-back-to-chat" type="button" onClick={onBackToChat}>
          <ArrowLeft size={15} />
          <span>Back to chat</span>
        </button>
      </aside>

      <section className="settings-main">
        <header className="settings-main-titlebar" data-tauri-drag-region>
          <strong>{SETTINGS_SECTIONS.find((section) => section.id === activeSection)?.label ?? "General"}</strong>
        </header>
        {activeSection === "general" ? <GeneralSettings {...generalProps} /> :
          activeSection === "tool-descriptions" ? <ToolDescriptionsSettings
            preferToolDescriptions={generalProps.preferToolDescriptions}
            toolDescriptionsReloadDisabled={generalProps.toolDescriptionsReloadDisabled}
            onPreferToolDescriptionsChange={generalProps.onPreferToolDescriptionsChange}
          /> :
          activeSection === "tts" ? <SpeechSettingsPanel /> :
          activeSection === "system-prompt" ? <PiSystemPromptSettings key={runtimeKey} load={loadSystemPrompt} unavailable={promptUnavailable} cwd={cwd} /> :
          activeSection === "models" ? <PiModelsSettings key={runtimeKey} load={loadModels} unavailable={modelsUnavailable} currentModel={currentModel} /> :
          activeSection === "tools" ? <PiToolsSettings items={transcriptItems} /> :
          activeSection === "skills" ? <PiSkillsSettings cwd={cwd} commands={commands} onReloadSkills={onReloadSkills} reloadDisabled={reloadDisabled} /> :
          <PiResourcesSettings cwd={cwd} commands={commands} />}
      </section>
    </div>
  );
}
