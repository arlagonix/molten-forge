export type ThemePreference = "system" | "light" | "dark" | "chatgpt" | "chatgpt-dark";
export type ResolvedTheme = "light" | "dark";
export type BackgroundTheme = ResolvedTheme;

export type AppearanceSettings = {
  theme: ThemePreference;
  backgroundImagesEnabled: boolean;
};

export type BackgroundImageInfo = {
  name: string;
  type: string;
};

export const THEME_STORAGE_KEY = "molten-forge-pi-theme";
export const BACKGROUND_IMAGES_ENABLED_STORAGE_KEY = "molten-forge-pi-background-images-enabled";

export const WALLPAPER_OVERLAY_STORAGE_KEY = "molten-forge-pi-wallpaper-overlay-percent";
export const DEFAULT_WALLPAPER_OVERLAY_PERCENT = 10;

export function readWallpaperOverlayPercent(storage: Pick<Storage, "getItem">): number {
  try {
    const stored = storage.getItem(WALLPAPER_OVERLAY_STORAGE_KEY);
    if (stored === null || stored.trim() === "") return DEFAULT_WALLPAPER_OVERLAY_PERCENT;
    const value = Number(stored);
    return Number.isFinite(value) && value >= 0 && value <= 25
      ? Math.round(value)
      : DEFAULT_WALLPAPER_OVERLAY_PERCENT;
  } catch {
    return DEFAULT_WALLPAPER_OVERLAY_PERCENT;
  }
}

export const SURFACE_BLUR_STORAGE_KEY = "molten-forge-pi-surface-blur-px";
export const MAX_SURFACE_BLUR = 30;

export function normalizeSurfaceBlur(value: unknown): number {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return 0;
  const pixels = Number(value);
  return Number.isFinite(pixels) && pixels >= 0 && pixels <= MAX_SURFACE_BLUR
    ? Math.round(pixels) : 0;
}

export function readSurfaceBlur(storage: Pick<Storage, "getItem">): number {
  try { return normalizeSurfaceBlur(storage.getItem(SURFACE_BLUR_STORAGE_KEY)); }
  catch { return 0; }
}

export function writeSurfaceBlur(storage: Pick<Storage, "setItem">, value: number): void {
  storage.setItem(SURFACE_BLUR_STORAGE_KEY, String(normalizeSurfaceBlur(value)));
}

export const DEFAULT_APPEARANCE_SETTINGS: AppearanceSettings = {
  theme: "system",
  backgroundImagesEnabled: true,
};

// Preserve the existing image formats while allowing native WebView media.
const BACKGROUND_MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};
const SUPPORTED_BACKGROUND_MIME_TYPES = new Set(Object.values(BACKGROUND_MIME_BY_EXTENSION));

export type BackgroundMediaKind = "image" | "gif" | "video";
export type BackgroundPlaybackSpeed = 0.5 | 1 | 2;
export const BACKGROUND_PLAYBACK_SPEED_KEY = "molten-forge-pi-background-playback-speed";
export const BACKGROUND_PAUSE_INACTIVE_KEY = "molten-forge-pi-background-pause-inactive";

export function normalizeBackgroundPlaybackSpeed(value: unknown): BackgroundPlaybackSpeed {
  return value === 0.5 || value === "0.5" ? 0.5 : value === 2 || value === "2" ? 2 : 1;
}

export type BackgroundFit = "contain" | "cover" | "fill";
export type BackgroundHorizontalAlignment = "left" | "center" | "right";
export type BackgroundVerticalAlignment = "top" | "center" | "bottom";
export type BackgroundPlaybackSettings = {
  speed: BackgroundPlaybackSpeed;
  pauseInactive: boolean;
  audioEnabled: boolean;
  volume: number;
  fit: BackgroundFit;
  horizontalAlignment: BackgroundHorizontalAlignment;
  verticalAlignment: BackgroundVerticalAlignment;
};
export const BACKGROUND_AUDIO_ENABLED_KEY = "molten-forge-pi-background-audio-enabled";
export const BACKGROUND_VOLUME_KEY = "molten-forge-pi-background-volume";
export const BACKGROUND_FIT_KEY = "molten-forge-pi-background-fit";
export const BACKGROUND_HORIZONTAL_ALIGNMENT_KEY = "molten-forge-pi-background-horizontal-alignment";
export const BACKGROUND_VERTICAL_ALIGNMENT_KEY = "molten-forge-pi-background-vertical-alignment";
export const DEFAULT_BACKGROUND_PLAYBACK_SETTINGS: Readonly<BackgroundPlaybackSettings> = {
  speed: 1, pauseInactive: true, audioEnabled: false, volume: 50, fit: "cover",
  horizontalAlignment: "center", verticalAlignment: "center",
};

export function normalizeBackgroundVolume(value: unknown): number {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return DEFAULT_BACKGROUND_PLAYBACK_SETTINGS.volume;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 && number <= 100
    ? Math.round(number) : DEFAULT_BACKGROUND_PLAYBACK_SETTINGS.volume;
}

export function normalizeBackgroundFit(value: unknown): BackgroundFit {
  return value === "contain" || value === "fill" ? value : "cover";
}

export function normalizeBackgroundHorizontalAlignment(value: unknown): BackgroundHorizontalAlignment {
  return value === "left" || value === "right" ? value : "center";
}

export function normalizeBackgroundVerticalAlignment(value: unknown): BackgroundVerticalAlignment {
  return value === "top" || value === "bottom" ? value : "center";
}

export function backgroundPosition(horizontal: BackgroundHorizontalAlignment, vertical: BackgroundVerticalAlignment): string {
  return `${horizontal} ${vertical}`;
}

export function backgroundSizing(fit: BackgroundFit) {
  return { objectFit: fit, backgroundSize: fit === "fill" ? "100% 100%" : fit };
}

export function readBackgroundPlaybackSettings(storage: Pick<Storage, "getItem">): BackgroundPlaybackSettings {
  try {
    return {
      speed: normalizeBackgroundPlaybackSpeed(storage.getItem(BACKGROUND_PLAYBACK_SPEED_KEY)),
      pauseInactive: parseStoredBoolean(storage.getItem(BACKGROUND_PAUSE_INACTIVE_KEY), true),
      audioEnabled: parseStoredBoolean(storage.getItem(BACKGROUND_AUDIO_ENABLED_KEY), false),
      volume: normalizeBackgroundVolume(storage.getItem(BACKGROUND_VOLUME_KEY)),
      fit: normalizeBackgroundFit(storage.getItem(BACKGROUND_FIT_KEY)),
      horizontalAlignment: normalizeBackgroundHorizontalAlignment(storage.getItem(BACKGROUND_HORIZONTAL_ALIGNMENT_KEY)),
      verticalAlignment: normalizeBackgroundVerticalAlignment(storage.getItem(BACKGROUND_VERTICAL_ALIGNMENT_KEY)),
    };
  } catch {
    return { ...DEFAULT_BACKGROUND_PLAYBACK_SETTINGS };
  }
}

export function writeBackgroundPlaybackSettings(storage: Pick<Storage, "setItem">, settings: BackgroundPlaybackSettings): void {
  storage.setItem(BACKGROUND_PLAYBACK_SPEED_KEY, String(settings.speed));
  storage.setItem(BACKGROUND_PAUSE_INACTIVE_KEY, String(settings.pauseInactive));
  storage.setItem(BACKGROUND_AUDIO_ENABLED_KEY, String(settings.audioEnabled));
  storage.setItem(BACKGROUND_VOLUME_KEY, String(settings.volume));
  storage.setItem(BACKGROUND_FIT_KEY, settings.fit);
  storage.setItem(BACKGROUND_HORIZONTAL_ALIGNMENT_KEY, settings.horizontalAlignment);
  storage.setItem(BACKGROUND_VERTICAL_ALIGNMENT_KEY, settings.verticalAlignment);
}

export function shouldPlayBackground(pauseInactive: boolean, focused: boolean, visible: boolean): boolean {
  return !pauseInactive || (focused && visible);
}

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === "system" || value === "light" || value === "dark" || value === "chatgpt" || value === "chatgpt-dark";
}

export function normalizeThemePreference(value: unknown): ThemePreference {
  return isThemePreference(value) ? value : DEFAULT_APPEARANCE_SETTINGS.theme;
}

export function resolveThemePreference(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === "system") return systemPrefersDark ? "dark" : "light";
  // ChatGPT palettes reuse the matching semantic/editor and wallpaper mode.
  // Keep the existing stored "chatgpt" value for ChatGPT Light.
  if (preference === "chatgpt") return "light";
  if (preference === "chatgpt-dark") return "dark";
  return preference;
}

export function parseStoredBoolean(value: string | null, fallback: boolean): boolean {
  if (value === "true") return true;
  if (value === "false") return false;
  return fallback;
}

export function readAppearanceSettings(storage: Pick<Storage, "getItem">): AppearanceSettings {
  let theme: ThemePreference = DEFAULT_APPEARANCE_SETTINGS.theme;
  let backgroundImagesEnabled = DEFAULT_APPEARANCE_SETTINGS.backgroundImagesEnabled;

  try {
    theme = normalizeThemePreference(storage.getItem(THEME_STORAGE_KEY));
    backgroundImagesEnabled = parseStoredBoolean(
      storage.getItem(BACKGROUND_IMAGES_ENABLED_STORAGE_KEY),
      DEFAULT_APPEARANCE_SETTINGS.backgroundImagesEnabled,
    );
  } catch {
    // Browser storage is optional; defaults keep the UI usable.
  }

  return { theme, backgroundImagesEnabled };
}

export function writeThemePreference(
  storage: Pick<Storage, "setItem">,
  theme: ThemePreference,
): void {
  storage.setItem(THEME_STORAGE_KEY, normalizeThemePreference(theme));
}

export function writeBackgroundImagesEnabled(
  storage: Pick<Storage, "setItem">,
  enabled: boolean,
): void {
  storage.setItem(BACKGROUND_IMAGES_ENABLED_STORAGE_KEY, String(Boolean(enabled)));
}

export function backgroundExtension(name: string): string {
  const trimmed = name.trim().toLowerCase();
  const dot = trimmed.lastIndexOf(".");
  return dot >= 0 ? trimmed.slice(dot) : "";
}

export function backgroundMediaMime(info: BackgroundImageInfo): string | null {
  const mimeType = info.type.trim().toLowerCase();
  if (SUPPORTED_BACKGROUND_MIME_TYPES.has(mimeType)) return mimeType;
  if (mimeType === "" || mimeType === "application/octet-stream") {
    const extension = backgroundExtension(info.name);
    return Object.hasOwn(BACKGROUND_MIME_BY_EXTENSION, extension) ? BACKGROUND_MIME_BY_EXTENSION[extension] : null;
  }
  return null;
}

export function backgroundMediaKind(info: BackgroundImageInfo): BackgroundMediaKind | null {
  const mime = backgroundMediaMime(info);
  if (!mime) return null;
  if (mime === "image/gif") return "gif";
  return mime.startsWith("video/") ? "video" : "image";
}

export function isSupportedBackgroundImage(info: BackgroundImageInfo): boolean {
  return backgroundMediaMime(info) !== null;
}

export function backgroundImageAcceptValue(): string {
  return [...SUPPORTED_BACKGROUND_MIME_TYPES, ...Object.keys(BACKGROUND_MIME_BY_EXTENSION)].join(",");
}

/** An OS picker may omit the MIME type; use the resolved type for blob URLs. */
export function backgroundMediaBlob(info: BackgroundImageInfo, blob: Blob): Blob {
  const mime = backgroundMediaMime(info);
  return mime && mime !== blob.type ? blob.slice(0, blob.size, mime) : blob;
}

export function selectActiveBackgroundUrl(
  enabled: boolean,
  resolvedTheme: ResolvedTheme,
  customUrls: Partial<Record<BackgroundTheme, string>>,
  defaultUrls: Record<BackgroundTheme, string>,
): string | null {
  if (!enabled) return null;
  return customUrls[resolvedTheme] || defaultUrls[resolvedTheme];
}
