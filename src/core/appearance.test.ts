import { describe, expect, it } from "vitest";
import {
  BACKGROUND_IMAGES_ENABLED_STORAGE_KEY,
  DEFAULT_APPEARANCE_SETTINGS,
  THEME_STORAGE_KEY,
  DEFAULT_WALLPAPER_OVERLAY_PERCENT,
  readWallpaperOverlayPercent,
  SURFACE_BLUR_STORAGE_KEY,
  normalizeSurfaceBlur,
  readSurfaceBlur,
  writeSurfaceBlur,
  backgroundExtension,
  backgroundMediaKind,
  backgroundMediaBlob,
  readBackgroundPlaybackSettings,
  shouldPlayBackground,
  BACKGROUND_PLAYBACK_SPEED_KEY,
  BACKGROUND_PAUSE_INACTIVE_KEY,
  BACKGROUND_AUDIO_ENABLED_KEY,
  BACKGROUND_VOLUME_KEY,
  BACKGROUND_FIT_KEY,
  BACKGROUND_HORIZONTAL_ALIGNMENT_KEY,
  BACKGROUND_VERTICAL_ALIGNMENT_KEY,
  normalizeBackgroundHorizontalAlignment,
  normalizeBackgroundVerticalAlignment,
  backgroundPosition,
  DEFAULT_BACKGROUND_PLAYBACK_SETTINGS,
  normalizeBackgroundVolume,
  normalizeBackgroundFit,
  backgroundSizing,
  writeBackgroundPlaybackSettings,
  backgroundImageAcceptValue,
  isSupportedBackgroundImage,
  normalizeThemePreference,
  parseStoredBoolean,
  readAppearanceSettings,
  resolveThemePreference,
  selectActiveBackgroundUrl,
  writeBackgroundImagesEnabled,
  writeThemePreference,
} from "./appearance";

class MemoryStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
}

describe("appearance settings", () => {
  it("normalizes unknown themes to system", () => {
    expect(normalizeThemePreference("light")).toBe("light");
    expect(normalizeThemePreference("dark")).toBe("dark");
    expect(normalizeThemePreference("system")).toBe("system");
    expect(normalizeThemePreference("chatgpt")).toBe("chatgpt");
    expect(normalizeThemePreference("chatgpt-dark")).toBe("chatgpt-dark");
    expect(normalizeThemePreference("sepia")).toBe("system");
    expect(normalizeThemePreference(null)).toBe("system");
  });

  it("resolves system theme without changing explicit choices", () => {
    expect(resolveThemePreference("system", true)).toBe("dark");
    expect(resolveThemePreference("system", false)).toBe("light");
    expect(resolveThemePreference("light", true)).toBe("light");
    expect(resolveThemePreference("dark", false)).toBe("dark");
  });

  it("persists ChatGPT independently of system appearance", () => {
    const storage = new MemoryStorage();
    writeThemePreference(storage, "chatgpt");
    expect(readAppearanceSettings(storage).theme).toBe("chatgpt");
    expect(resolveThemePreference("chatgpt", false)).toBe("light");
    expect(resolveThemePreference("chatgpt", true)).toBe("light");
    writeThemePreference(storage, "chatgpt-dark");
    expect(readAppearanceSettings(storage).theme).toBe("chatgpt-dark");
    expect(resolveThemePreference("chatgpt-dark", false)).toBe("dark");
    expect(resolveThemePreference("chatgpt-dark", true)).toBe("dark");
    writeThemePreference(storage, "dark");
    expect(readAppearanceSettings(storage).theme).toBe("dark");
  });

  it("keeps background and blur settings independent of the selected theme", () => {
    const storage = new MemoryStorage();
    writeBackgroundImagesEnabled(storage, true);
    writeSurfaceBlur(storage, 15);
    for (const theme of ["system", "light", "dark", "chatgpt", "chatgpt-dark"] as const) {
      writeThemePreference(storage, theme);
      expect(readAppearanceSettings(storage).backgroundImagesEnabled).toBe(true);
      expect(readSurfaceBlur(storage)).toBe(15);
      expect(selectActiveBackgroundUrl(true, resolveThemePreference(theme, false), { light: "light-custom", dark: "dark-custom" }, { light: "light-default", dark: "dark-default" })).toBe(theme === "dark" || theme === "chatgpt-dark" ? "dark-custom" : "light-custom");
    }
    writeBackgroundImagesEnabled(storage, false);
    expect(readAppearanceSettings(storage).backgroundImagesEnabled).toBe(false);
    expect(readSurfaceBlur(storage)).toBe(15);
  });

  it("defaults background images to enabled", () => {
    const storage = new MemoryStorage();
    expect(readAppearanceSettings(storage)).toEqual(DEFAULT_APPEARANCE_SETTINGS);
  });

  it("restores persisted theme and background visibility", () => {
    const storage = new MemoryStorage();
    storage.setItem(THEME_STORAGE_KEY, "light");
    storage.setItem(BACKGROUND_IMAGES_ENABLED_STORAGE_KEY, "false");
    expect(readAppearanceSettings(storage)).toEqual({
      theme: "light",
      backgroundImagesEnabled: false,
    });
  });

  it("falls back safely for malformed persisted booleans", () => {
    expect(parseStoredBoolean("yes", true)).toBe(true);
    expect(parseStoredBoolean("yes", false)).toBe(false);
    expect(parseStoredBoolean("true", false)).toBe(true);
    expect(parseStoredBoolean("false", true)).toBe(false);
  });

  it("defaults wallpaper overlay to 10%, retaining saved 0–25% preferences", () => {
    const storage = new MemoryStorage();
    expect(DEFAULT_WALLPAPER_OVERLAY_PERCENT).toBe(10);
    expect(readWallpaperOverlayPercent(storage)).toBe(10);
    for (const [stored, expected] of [["0", 0], ["1", 1], ["12", 12], ["25", 25], ["7.6", 8]] as const) {
      storage.setItem("molten-forge-pi-wallpaper-overlay-percent", stored);
      expect(readWallpaperOverlayPercent(storage)).toBe(expected);
    }
    for (const invalid of ["", "abc", "-1", "26", "Infinity"]) {
      storage.setItem("molten-forge-pi-wallpaper-overlay-percent", invalid);
      expect(readWallpaperOverlayPercent(storage)).toBe(10);
    }
    expect(readWallpaperOverlayPercent({ getItem: () => { throw new Error("No storage"); } })).toBe(10);
  });

  it("defaults surface blur to off and restores valid pixel values", () => {
    const storage = new MemoryStorage();
    expect(readSurfaceBlur(storage)).toBe(0);
    for (const [value, expected] of [[0, 0], [17, 17], [30, 30], [7.6, 8]] as const) {
      writeSurfaceBlur(storage, value);
      expect(storage.getItem(SURFACE_BLUR_STORAGE_KEY)).toBe(String(expected));
      expect(readSurfaceBlur(storage)).toBe(expected);
    }
    for (const value of ["", "abc", "-1", "31", "Infinity", null, true]) {
      expect(normalizeSurfaceBlur(value)).toBe(0);
    }
    expect(readSurfaceBlur({ getItem: () => { throw new Error("No storage"); } })).toBe(0);
  });

  it("writes normalized appearance values", () => {
    const storage = new MemoryStorage();
    writeThemePreference(storage, "dark");
    writeBackgroundImagesEnabled(storage, false);
    expect(storage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(storage.getItem(BACKGROUND_IMAGES_ENABLED_STORAGE_KEY)).toBe("false");
  });
});

describe("background image selection", () => {
  it("accepts the old Molten Forge background formats", () => {
    for (const [name, type] of [
      ["mountains.jpg", "image/jpeg"],
      ["mountains.png", "image/png"],
      ["mountains.webp", "image/webp"],
      ["mountains.avif", "image/avif"],
    ]) {
      expect(isSupportedBackgroundImage({ name, type })).toBe(true);
    }
  });

  it("uses the file extension when the browser leaves MIME type empty", () => {
    expect(isSupportedBackgroundImage({ name: "scene.JPEG", type: "" })).toBe(true);
    expect(isSupportedBackgroundImage({ name: "scene.webp", type: "" })).toBe(true);
    expect(backgroundExtension("scene.WEBP")).toBe(".webp");
  });

  it("rejects unsupported custom background files", () => {
    expect(isSupportedBackgroundImage({ name: "scene.svg", type: "image/svg+xml" })).toBe(false);
    expect(isSupportedBackgroundImage({ name: "scene.mov", type: "video/quicktime" })).toBe(false);
    expect(isSupportedBackgroundImage({ name: "notes.txt", type: "" })).toBe(false);
  });

  it("advertises every supported format in the picker", () => {
    const accept = backgroundImageAcceptValue();
    for (const value of ["image/jpeg", "image/png", "image/webp", "image/avif", ".jpg", ".png", ".webp", ".avif", "image/gif", "video/mp4", "video/webm", ".gif", ".mp4", ".webm"]) {
      expect(accept).toContain(value);
    }
  });

  it("uses a custom image only for its matching resolved theme", () => {
    const defaults = { light: "default-light", dark: "default-dark" };
    const custom = { light: "custom-light" };
    expect(selectActiveBackgroundUrl(true, "light", custom, defaults)).toBe("custom-light");
    expect(selectActiveBackgroundUrl(true, "dark", custom, defaults)).toBe("default-dark");
  });

  it("returns no image when backgrounds are disabled", () => {
    expect(selectActiveBackgroundUrl(false, "dark", { dark: "custom" }, { light: "l", dark: "d" })).toBeNull();
  });
});


describe("animated background playback", () => {
  it("distinguishes GIF, video and static images, including missing or generic MIME types", () => {
    expect(backgroundMediaKind({ name: "loop.GIF", type: "" })).toBe("gif");
    expect(backgroundMediaKind({ name: "loop.mp4", type: "application/octet-stream" })).toBe("video");
    expect(backgroundMediaKind({ name: "loop.webm", type: "video/webm" })).toBe("video");
    expect(backgroundMediaKind({ name: "scene.png", type: "image/png" })).toBe("image");
    expect(backgroundMediaKind({ name: "loop.mov", type: "video/quicktime" })).toBeNull();
  });
  it("normalizes blob types without reading the media contents into JavaScript", () => {
    const blob = new Blob(["video"]);
    const result = backgroundMediaBlob({ name: "loop.mp4", type: "" }, blob);
    expect(result.type).toBe("video/mp4");
    expect(result.size).toBe(blob.size);
    expect(backgroundMediaBlob({ name: "loop.mp4", type: "video/mp4" }, result)).toBe(result);
  });
  it("restores playback preferences with safe defaults", () => {
    const storage = new MemoryStorage();
    expect(readBackgroundPlaybackSettings(storage)).toEqual(DEFAULT_BACKGROUND_PLAYBACK_SETTINGS);
    storage.setItem(BACKGROUND_PLAYBACK_SPEED_KEY, "0.5");
    storage.setItem(BACKGROUND_PAUSE_INACTIVE_KEY, "false");
    expect(readBackgroundPlaybackSettings(storage)).toEqual({ ...DEFAULT_BACKGROUND_PLAYBACK_SETTINGS, speed: 0.5, pauseInactive: false });
    storage.setItem(BACKGROUND_PLAYBACK_SPEED_KEY, "2");
    expect(readBackgroundPlaybackSettings(storage).speed).toBe(2);
    storage.setItem(BACKGROUND_PLAYBACK_SPEED_KEY, "100");
    expect(readBackgroundPlaybackSettings(storage).speed).toBe(1);
    expect(readBackgroundPlaybackSettings({ getItem: () => { throw Error("No storage"); } })).toEqual(DEFAULT_BACKGROUND_PLAYBACK_SETTINGS);
  });
  it("round-trips audio, volume and sizing independently of speed and pause", () => {
    const storage = new MemoryStorage();
    const preferences = { ...DEFAULT_BACKGROUND_PLAYBACK_SETTINGS, audioEnabled: true, volume: 37, fit: "contain" as const };
    writeBackgroundPlaybackSettings(storage, preferences);
    expect(readBackgroundPlaybackSettings(storage)).toEqual(preferences);
    writeBackgroundPlaybackSettings(storage, { ...preferences, audioEnabled: false });
    expect(readBackgroundPlaybackSettings(storage)).toEqual({ ...preferences, audioEnabled: false });
    storage.setItem(BACKGROUND_AUDIO_ENABLED_KEY, "invalid");
    storage.setItem(BACKGROUND_VOLUME_KEY, "NaN");
    storage.setItem(BACKGROUND_FIT_KEY, "invalid");
    expect(readBackgroundPlaybackSettings(storage)).toEqual(DEFAULT_BACKGROUND_PLAYBACK_SETTINGS);
  });
  it("normalizes volume and supports all three sizing modes", () => {
    for (const invalid of [null, undefined, "", " ", "garbage", NaN, Infinity, -1, 101, true]) {
      expect(normalizeBackgroundVolume(invalid)).toBe(DEFAULT_BACKGROUND_PLAYBACK_SETTINGS.volume);
    }
    expect(normalizeBackgroundVolume("0")).toBe(0);
    expect(normalizeBackgroundVolume(100)).toBe(100);
    expect(normalizeBackgroundVolume(45.6)).toBe(46);
    for (const [fit, cssSize] of [["contain", "contain"], ["cover", "cover"], ["fill", "100% 100%"]] as const) {
      expect(normalizeBackgroundFit(fit)).toBe(fit);
      expect(backgroundSizing(fit)).toEqual({ objectFit: fit, backgroundSize: cssSize });
    }
    expect(normalizeBackgroundFit("invalid")).toBe("cover");
  });
  it("round-trips every alignment pair globally and preserves other playback preferences", () => {
    const storage = new MemoryStorage();
    for (const horizontalAlignment of ["left", "center", "right"] as const) {
      for (const verticalAlignment of ["top", "center", "bottom"] as const) {
        const preferences = { ...DEFAULT_BACKGROUND_PLAYBACK_SETTINGS, horizontalAlignment, verticalAlignment, fit: "contain" as const, audioEnabled: true, volume: 25 };
        writeBackgroundPlaybackSettings(storage, preferences);
        expect(readBackgroundPlaybackSettings(storage)).toEqual(preferences);
        expect(backgroundPosition(horizontalAlignment, verticalAlignment)).toBe(`${horizontalAlignment} ${verticalAlignment}`);
        expect(normalizeBackgroundHorizontalAlignment(horizontalAlignment)).toBe(horizontalAlignment);
        expect(normalizeBackgroundVerticalAlignment(verticalAlignment)).toBe(verticalAlignment);
      }
    }
    storage.setItem(BACKGROUND_HORIZONTAL_ALIGNMENT_KEY, "top");
    storage.setItem(BACKGROUND_VERTICAL_ALIGNMENT_KEY, "right");
    expect(readBackgroundPlaybackSettings(storage)).toMatchObject({ horizontalAlignment: "center", verticalAlignment: "center", fit: "contain", audioEnabled: true, volume: 25 });
    for (const invalid of [null, undefined, "", 0, true, "invalid"]) {
      expect(normalizeBackgroundHorizontalAlignment(invalid)).toBe("center");
      expect(normalizeBackgroundVerticalAlignment(invalid)).toBe("center");
    }
  });
  it("pauses when unfocused or hidden unless explicitly allowed", () => {
    expect(shouldPlayBackground(true, true, true)).toBe(true);
    expect(shouldPlayBackground(true, false, true)).toBe(false);
    expect(shouldPlayBackground(true, true, false)).toBe(false);
    expect(shouldPlayBackground(false, false, false)).toBe(true);
  });
});
