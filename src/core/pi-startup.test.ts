import { describe, expect, it } from "vitest";
import type { CommandInfo } from "./chat-logic";
import { formatPiStartupVersion, piStartupSections, parsePiReleaseStatus, piUpdateAvailable } from "./pi-startup";

describe("Pi startup welcome", () => {
  it("formats the detected runtime like Pi's interactive header", () => {
    expect(formatPiStartupVersion("0.87.1")).toBe("pi v0.87.1");
    expect(formatPiStartupVersion("v0.87.1")).toBe("pi v0.87.1");
    expect(formatPiStartupVersion("pi v0.87.1")).toBe("pi v0.87.1");
    expect(formatPiStartupVersion("Pi detected")).toBe("pi");
    expect(formatPiStartupVersion(null)).toBe("pi");
  });

  it("mirrors Pi's compact loaded-resource sections from RPC-discoverable commands", () => {
    const commands: CommandInfo[] = [
      { name: "skill:slides-for-telegram", source: "skill" },
      { name: "skill:find-skills", source: "skill" },
      { name: "cover", source: "prompt" },
      {
        name: "calc",
        source: "extension",
        sourceInfo: { path: "C:\\Users\\Acer\\.pi\\agent\\extensions\\calculator-tool\\index.ts" },
      },
      {
        name: "calc-more",
        source: "extension",
        sourceInfo: { path: "C:\\Users\\Acer\\.pi\\agent\\extensions\\calculator-tool\\index.ts" },
      },
    ];

    expect(piStartupSections(commands)).toEqual([
      { title: "Skills", items: ["find-skills", "slides-for-telegram"] },
      { title: "Prompts", items: ["/cover"] },
      { title: "Extensions", items: ["calculator-tool"] },
    ]);
  });

  it("falls back to the command name when RPC provenance has no extension path", () => {
    expect(piStartupSections([{ name: "hello", source: "extension" }])).toEqual([
      { title: "Extensions", items: ["hello"] },
    ]);
  });
});

describe("Pi release notice", () => {
  it("shows only newer stable releases", () => {
    const release = { version: "1.7.0" };
    expect(piUpdateAvailable("1.6.0", release)).toEqual(release);
    expect(piUpdateAvailable("pi v1.7.0-rc.1", release)).toEqual(release);
    expect(piUpdateAvailable("1.7.0", release)).toBeNull();
    expect(piUpdateAvailable("1.7.1", release)).toBeNull();
    expect(piUpdateAvailable("Pi detected", release)).toBeNull();
    expect(piUpdateAvailable("1.6.0", { version: "1.7.0-beta.1" })).toBeNull();
    expect(piUpdateAvailable("1.9.0", { version: "1.10.0" })).toEqual({ version: "1.10.0" });
  });
  it("rejects invalid release metadata", () => {
    for (const text of [null, "invalid", "{}", '{"version":"garbage"}', '{"version":42}']) expect(parsePiReleaseStatus(text)).toBeNull();
    expect(parsePiReleaseStatus('{"version":"1.7.0","note":" Notice "}')).toEqual({ version: "1.7.0", note: "Notice" });
  });
});
