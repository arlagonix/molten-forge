import type { CommandInfo } from "./chat-logic";

export type PiStartupSection = {
  title: "Skills" | "Prompts" | "Extensions";
  items: string[];
};

export function formatPiStartupVersion(version: string | null | undefined): string {
  const value = version?.trim() ?? "";
  if (!value || /^pi detected$/i.test(value) || /^not found:/i.test(value)) return "pi";

  const withoutName = value.replace(/^pi\s*/i, "").trim();
  const normalized = withoutName.startsWith("v") ? withoutName : `v${withoutName}`;
  return `pi ${normalized}`;
}

function extensionLabelFromPath(path: string | undefined, fallback: string): string {
  if (!path?.trim()) return fallback;

  const normalized = path.replace(/\\/g, "/").replace(/\/+$/, "");
  const parts = normalized.split("/").filter(Boolean);
  if (parts.length === 0) return fallback;

  let label = parts.at(-1) ?? fallback;
  if (/^index\.(?:[cm]?[jt]sx?)$/i.test(label) && parts.length > 1) {
    label = parts.at(-2) ?? label;
  }

  return label.replace(/\.(?:[cm]?[jt]sx?)$/i, "") || fallback;
}

function sortedUnique(items: string[]): string[] {
  return [...new Set(items.map((item) => item.trim()).filter(Boolean))]
    .sort((left, right) => left.localeCompare(right));
}

export function piStartupSections(commands: CommandInfo[]): PiStartupSection[] {
  const skills = sortedUnique(
    commands
      .filter((command) => command.source === "skill")
      .map((command) => command.name.replace(/^skill:/, "")),
  );
  const prompts = sortedUnique(
    commands
      .filter((command) => command.source === "prompt")
      .map((command) => `/${command.name}`),
  );
  const extensions = sortedUnique(
    commands
      .filter((command) => command.source === "extension")
      .map((command) => extensionLabelFromPath(command.sourceInfo?.path, command.name)),
  );

  return [
    ...(skills.length > 0 ? [{ title: "Skills" as const, items: skills }] : []),
    ...(prompts.length > 0 ? [{ title: "Prompts" as const, items: prompts }] : []),
    ...(extensions.length > 0 ? [{ title: "Extensions" as const, items: extensions }] : []),
  ];
}

export type PiRelease = { version: string; note?: string };
export const PI_RELEASE_STATUS_KEY = "molten-forge.pi-release";

export function parsePiReleaseStatus(text: unknown): PiRelease | null {
  if (typeof text !== "string") return null;
  try {
    const data = JSON.parse(text);
    if (!data || typeof data.version !== "string" || !parsePiVersion(data.version)) return null;
    return { version: data.version.trim(), ...(typeof data.note === "string" && data.note.trim() ? { note: data.note.trim() } : {}) };
  } catch { return null; }
}

function parsePiVersion(value: string | null | undefined) {
  const match = value?.trim().match(/^(?:pi\s+)?v?(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/i);
  return match ? { numbers: match.slice(1, 4).map(Number), prerelease: Boolean(match[4]) } : null;
}

/** Announce only a known newer stable release, not a downgrade or unknown version. */
export function piUpdateAvailable(installed: string | null | undefined, release: PiRelease | null | undefined): PiRelease | null {
  const current = parsePiVersion(installed), latest = parsePiVersion(release?.version);
  if (!release || !current || !latest || latest.prerelease) return null;
  for (let i = 0; i < 3; i++) {
    if (latest.numbers[i] !== current.numbers[i]) return latest.numbers[i] > current.numbers[i] ? release : null;
  }
  return current.prerelease ? release : null;
}
