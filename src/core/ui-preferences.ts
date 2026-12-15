export type AppFontFamily = "sans" | "mono" | "miracode" | "system";

export const APP_FONT_FAMILY_STORAGE_KEY = "molten-forge-pi-font-family";

export function normalizeAppFontFamily(value: unknown): AppFontFamily {
  // Upgrade both retired choices to Miracode without resetting user preferences.
  if (value === "computer-modern" || value === "monocraft") return "miracode";
  return value === "sans" || value === "miracode" || value === "system" ? value : "mono";
}

export function readAppFontFamily(storage: Pick<Storage, "getItem">): AppFontFamily {
  try {
    return normalizeAppFontFamily(storage.getItem(APP_FONT_FAMILY_STORAGE_KEY));
  } catch {
    return "mono";
  }
}

export function writeAppFontFamily(
  storage: Pick<Storage, "setItem">,
  value: AppFontFamily,
): void {
  try {
    storage.setItem(APP_FONT_FAMILY_STORAGE_KEY, normalizeAppFontFamily(value));
  } catch {
    // UI persistence is optional; the current session can still use the value.
  }
}


export type AppLetterSpacing = Record<AppFontFamily, number>;
export const APP_LETTER_SPACING_STORAGE_KEY = "molten-forge-pi-letter-spacing";
export const MIN_LETTER_SPACING = -1;
export const MAX_LETTER_SPACING = 1;
export const LETTER_SPACING_STEP = 0.1;
export const DEFAULT_APP_LETTER_SPACING: Readonly<AppLetterSpacing> = { sans: 0, mono: -0.5, miracode: 0, system: 0 };

export function normalizeLetterSpacing(value: unknown, fallback = 0): number {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return fallback;
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.round(Math.min(MAX_LETTER_SPACING, Math.max(MIN_LETTER_SPACING, number)) * 10) / 10 || 0;
}

function normalizeAppLetterSpacing(value: unknown): AppLetterSpacing {
  const record = value && typeof value === "object" ? value as Partial<Record<AppFontFamily, unknown>> : {};
  return {
    sans: normalizeLetterSpacing(record.sans, DEFAULT_APP_LETTER_SPACING.sans),
    mono: normalizeLetterSpacing(record.mono, DEFAULT_APP_LETTER_SPACING.mono),
    miracode: normalizeLetterSpacing(record.miracode, DEFAULT_APP_LETTER_SPACING.miracode),
    system: normalizeLetterSpacing(record.system, DEFAULT_APP_LETTER_SPACING.system),
  };
}

export function readAppLetterSpacing(storage: Pick<Storage, "getItem">): AppLetterSpacing {
  try {
    return normalizeAppLetterSpacing(JSON.parse(storage.getItem(APP_LETTER_SPACING_STORAGE_KEY) ?? "null"));
  } catch {
    return { ...DEFAULT_APP_LETTER_SPACING };
  }
}

export function writeAppLetterSpacing(storage: Pick<Storage, "setItem">, value: AppLetterSpacing): void {
  try {
    storage.setItem(APP_LETTER_SPACING_STORAGE_KEY, JSON.stringify(normalizeAppLetterSpacing(value)));
  } catch {
    // Persistence is optional; keep the current UI preference in memory.
  }
}

// Text size is independent of the overall WebView scale, just like tracking.
export type AppFontSizes = Record<AppFontFamily, number>;
export const APP_FONT_SIZE_STORAGE_KEY = "molten-forge-pi-font-size";
export const APP_UI_SCALE_STORAGE_KEY = "molten-forge-pi-ui-scale";
export const MIN_FONT_SIZE = 12;
export const MAX_FONT_SIZE = 20;
export const MIN_UI_SCALE = 80;
export const MAX_UI_SCALE = 120;
export const UI_SCALE_STEP = 5;
export const DEFAULT_UI_SCALE = 100;
export const DEFAULT_APP_FONT_SIZES: Readonly<AppFontSizes> = { sans: 16, mono: 15, miracode: 16, system: 16 };

function normalizeBoundedNumber(value: unknown, fallback: number, min: number, max: number, step: number): number {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return fallback;
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number / step) * step));
}

export function normalizeFontSize(value: unknown, fallback = 16): number {
  return normalizeBoundedNumber(value, fallback, MIN_FONT_SIZE, MAX_FONT_SIZE, 1);
}

function normalizeAppFontSizes(value: unknown): AppFontSizes {
  const record = value && typeof value === "object" ? value as Partial<Record<AppFontFamily, unknown>> : {};
  return {
    sans: normalizeFontSize(record.sans, DEFAULT_APP_FONT_SIZES.sans),
    mono: normalizeFontSize(record.mono, DEFAULT_APP_FONT_SIZES.mono),
    miracode: normalizeFontSize(record.miracode, DEFAULT_APP_FONT_SIZES.miracode),
    system: normalizeFontSize(record.system, DEFAULT_APP_FONT_SIZES.system),
  };
}

export function readAppFontSizes(storage: Pick<Storage, "getItem">): AppFontSizes {
  try {
    return normalizeAppFontSizes(JSON.parse(storage.getItem(APP_FONT_SIZE_STORAGE_KEY) ?? "null"));
  } catch {
    return { ...DEFAULT_APP_FONT_SIZES };
  }
}

export function writeAppFontSizes(storage: Pick<Storage, "setItem">, value: AppFontSizes): void {
  try { storage.setItem(APP_FONT_SIZE_STORAGE_KEY, JSON.stringify(normalizeAppFontSizes(value))); } catch {}
}

export function normalizeUiScale(value: unknown): number {
  return normalizeBoundedNumber(value, DEFAULT_UI_SCALE, MIN_UI_SCALE, MAX_UI_SCALE, UI_SCALE_STEP);
}

export function readUiScale(storage: Pick<Storage, "getItem">): number {
  try { return normalizeUiScale(storage.getItem(APP_UI_SCALE_STORAGE_KEY)); } catch { return DEFAULT_UI_SCALE; }
}

export function writeUiScale(storage: Pick<Storage, "setItem">, value: number): void {
  try { storage.setItem(APP_UI_SCALE_STORAGE_KEY, String(normalizeUiScale(value))); } catch {}
}
