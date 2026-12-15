import { describe, expect, it } from "vitest";
import {
  APP_FONT_FAMILY_STORAGE_KEY,
  APP_FONT_SIZE_STORAGE_KEY,
  APP_UI_SCALE_STORAGE_KEY,
  normalizeFontSize,
  readAppFontSizes,
  writeAppFontSizes,
  normalizeUiScale,
  readUiScale,
  writeUiScale,
  APP_LETTER_SPACING_STORAGE_KEY,
  normalizeLetterSpacing,
  readAppLetterSpacing,
  writeAppLetterSpacing,
  normalizeAppFontFamily,
  readAppFontFamily,
  writeAppFontFamily,
} from "./ui-preferences";

describe("UI preferences", () => {
  it("normalizes the app font family to the supported choices", () => {
    expect(normalizeAppFontFamily("mono")).toBe("mono");
    expect(normalizeAppFontFamily("sans")).toBe("sans");
    expect(normalizeAppFontFamily("computer-modern")).toBe("miracode");
    expect(normalizeAppFontFamily("monocraft")).toBe("miracode");
    expect(normalizeAppFontFamily("miracode")).toBe("miracode");
    expect(normalizeAppFontFamily("system")).toBe("system");
    expect(normalizeAppFontFamily("unknown")).toBe("mono");
    expect(normalizeAppFontFamily(null)).toBe("mono");
  });

  it("reads and writes the font preference without depending on browser storage", () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
    };

    expect(readAppFontFamily(storage)).toBe("mono");
    writeAppFontFamily(storage, "sans");
    expect(readAppFontFamily(storage)).toBe("sans");
    writeAppFontFamily(storage, "mono");
    expect(values.get(APP_FONT_FAMILY_STORAGE_KEY)).toBe("mono");
    expect(readAppFontFamily(storage)).toBe("mono");
    writeAppFontFamily(storage, "miracode");
    expect(values.get(APP_FONT_FAMILY_STORAGE_KEY)).toBe("miracode");
    expect(readAppFontFamily(storage)).toBe("miracode");
    writeAppFontFamily(storage, "system");
    expect(readAppFontFamily(storage)).toBe("system");
    values.set(APP_FONT_FAMILY_STORAGE_KEY, "computer-modern");
    expect(readAppFontFamily(storage)).toBe("miracode");
    values.set(APP_FONT_FAMILY_STORAGE_KEY, "monocraft");
    expect(readAppFontFamily(storage)).toBe("miracode");
  });
});


describe("per-font letter spacing", () => {
  it("defaults independently and bounds values to tenths of a pixel", () => {
    const storage = { getItem: () => null };
    expect(readAppLetterSpacing(storage)).toEqual({ sans: 0, mono: -0.5, miracode: 0, system: 0 });
    expect(normalizeLetterSpacing(-2)).toBe(-1);
    expect(normalizeLetterSpacing(2)).toBe(1);
    expect(normalizeLetterSpacing(-0.47)).toBe(-0.5);
    expect(normalizeLetterSpacing("0.3")).toBe(0.3);
    expect(normalizeLetterSpacing(null, -0.5)).toBe(-0.5);
    expect(normalizeLetterSpacing(" ", -0.5)).toBe(-0.5);
    expect(normalizeLetterSpacing(true, -0.5)).toBe(-0.5);
  });

  it("keeps independent values across reloads and preserves explicit zero", () => {
    let saved: string | null = null;
    const storage = {
      getItem: (key: string) => key === APP_LETTER_SPACING_STORAGE_KEY ? saved : null,
      setItem: (key: string, value: string) => { if (key === APP_LETTER_SPACING_STORAGE_KEY) saved = value; },
    };
    writeAppLetterSpacing(storage, { sans: 0.2, mono: 0, miracode: -0.7, system: 0.3 });
    expect(readAppLetterSpacing(storage)).toEqual({ sans: 0.2, mono: 0, miracode: -0.7, system: 0.3 });
    saved = '{"sans":0.4,"mono":"invalid"}';
    expect(readAppLetterSpacing(storage)).toEqual({ sans: 0.4, mono: -0.5, miracode: 0, system: 0 });
    saved = "not json";
    expect(readAppLetterSpacing(storage)).toEqual({ sans: 0, mono: -0.5, miracode: 0, system: 0 });
  });

  it("tolerates unavailable storage", () => {
    const storage = { getItem: () => { throw Error("unavailable"); }, setItem: () => { throw Error("unavailable"); } };
    expect(readAppLetterSpacing(storage)).toEqual({ sans: 0, mono: -0.5, miracode: 0, system: 0 });
    expect(() => writeAppLetterSpacing(storage, { sans: 0, mono: 0, miracode: 0, system: 0 })).not.toThrow();
  });
});


describe("chat font size and UI scale", () => {
  function createStorage() {
    const values = new Map<string, string>();
    return { values, getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value) };
  }
  it("defaults Mono to 15px and leaves the other fonts at 16px", () => {
    expect(readAppFontSizes(createStorage())).toEqual({ sans: 16, mono: 15, miracode: 16, system: 16 });
    expect(normalizeFontSize(10)).toBe(12);
    expect(normalizeFontSize(100)).toBe(20);
    expect(normalizeFontSize(15.6)).toBe(16);
    expect(normalizeFontSize(null, 15)).toBe(15);
  });
  it("persists font sizes independently and repairs malformed settings", () => {
    const storage = createStorage();
    writeAppFontSizes(storage, { sans: 18, mono: 14, miracode: 13, system: 17 });
    expect(readAppFontSizes(storage)).toEqual({ sans: 18, mono: 14, miracode: 13, system: 17 });
    storage.values.set(APP_FONT_SIZE_STORAGE_KEY, '{"sans":19,"mono":"bad"}');
    expect(readAppFontSizes(storage)).toEqual({ sans: 19, mono: 15, miracode: 16, system: 16 });
    storage.values.set(APP_FONT_SIZE_STORAGE_KEY, 'bad json');
    expect(readAppFontSizes(storage)).toEqual({ sans: 16, mono: 15, miracode: 16, system: 16 });
  });
  it("persists global zoom independently and bounds it to five percent steps", () => {
    const storage = createStorage();
    expect(readUiScale(storage)).toBe(100);
    expect(normalizeUiScale(10)).toBe(80);
    expect(normalizeUiScale(200)).toBe(120);
    expect(normalizeUiScale(92)).toBe(90);
    expect(normalizeUiScale(false)).toBe(100);
    writeUiScale(storage, 110);
    expect(storage.values.get(APP_UI_SCALE_STORAGE_KEY)).toBe("110");
    expect(readUiScale(storage)).toBe(110);
    expect(readAppFontSizes(storage).mono).toBe(15);
  });
  it("continues to work without storage", () => {
    const storage = { getItem: () => { throw Error("unavailable"); }, setItem: () => { throw Error("unavailable"); } };
    expect(readAppFontFamily(storage)).toBe("mono");
    expect(readAppFontSizes(storage).mono).toBe(15);
    expect(readUiScale(storage)).toBe(100);
    expect(() => writeUiScale(storage, 100)).not.toThrow();
    expect(() => writeAppFontSizes(storage, { sans: 16, mono: 15, miracode: 16, system: 16 })).not.toThrow();
  });
});
