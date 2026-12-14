import { describe, expect, it } from "vitest";
import { displayedToolDescription, normalizeToolDescription, preserveToolDescriptionArgs, streamingToolDescription, toolDescriptionFromArgs, toolDescriptionEntry } from "./tool-description";

describe("tool descriptions", () => {
  it("uses model metadata in preference order without guessing from nested content", () => {
    expect(toolDescriptionFromArgs({ required_description: "New label", human_readable_description: "Old label", description: "Native label" })).toBe("New label");
    expect(toolDescriptionFromArgs({ required_description: " ", human_readable_description: "Old label" })).toBe("Old label");
    expect(toolDescriptionFromArgs({ description: " Run\n tests ", title: "Other" })).toBe("Run tests");
    expect(toolDescriptionFromArgs({ human_readable_description: "Human-readable label", description: "Native description", title: "Native title" })).toBe("Human-readable label");
    expect(toolDescriptionFromArgs({ human_readable_description: " ", description: "Native description" })).toBe("Native description");
    expect(toolDescriptionFromArgs({ description: " ", title: "Search references" })).toBe("Search references");
    expect(toolDescriptionFromArgs({ description: 42, intent: "Inspect config" })).toBe("Inspect config");
    expect(toolDescriptionFromArgs({ command: '{"description":"Not a label"}', nested: { description: "Not a label" } })).toBe("");
    expect(toolDescriptionFromArgs({ mf_description: "Ignored legacy argument", description: "Native description" })).toBe("Native description");
    expect(toolDescriptionFromArgs({ mf_description: "Ignored legacy argument" })).toBe("");
    expect(toolDescriptionFromArgs(undefined)).toBe("");
    expect(normalizeToolDescription("a".repeat(1000))).toHaveLength(240);
  });

  it("takes each progressive description from its own Pi tool-call snapshot", () => {
    const snapshot = (description: string) => ({ contentIndex: 1, partial: { content: [
      { type: "toolCall", arguments: { description: "Different tool" } },
      { type: "toolCall", arguments: { required_description: description, command: "npm test" } },
    ] } });
    expect(streamingToolDescription(snapshot("Run front"), null)).toBe("Run front");
    expect(streamingToolDescription(snapshot("Run frontend regression tests"), null)).toBe("Run frontend regression tests");
    expect(streamingToolDescription({ contentIndex: 0, delta: '"description":"Fake"' }, null)).toBe("");
    expect(streamingToolDescription({ contentIndex: 0 }, { content: [{ type: "toolCall", arguments: { title: "Search" } }] })).toBe("Search");
  });

  it("retains finalized model metadata when execution arguments omit it", () => {
    const original = { description: "Run tests", command: "npm test" };
    expect(preserveToolDescriptionArgs({ command: "npm test" }, original)).toEqual(original);
    expect(preserveToolDescriptionArgs(undefined, original)).toBe(original);
    expect(preserveToolDescriptionArgs({ description: "Other", command: "npm run build" }, original)).toEqual({ description: "Other", command: "npm run build" });
    expect(preserveToolDescriptionArgs({ command: "pwd" }, {})).toEqual({ command: "pwd" });
    expect(preserveToolDescriptionArgs({ command: "pwd", human_readable_description: "Legacy", title: "Native" }, { required_description: "Inspect directory" })).toEqual({ command: "pwd", human_readable_description: "Legacy", title: "Native", required_description: "Inspect directory" });
    expect(preserveToolDescriptionArgs({ command: "pwd", title: "Native" }, { human_readable_description: "Inspect directory" })).toEqual({ command: "pwd", title: "Native", human_readable_description: "Inspect directory" });
    expect(preserveToolDescriptionArgs({ human_readable_description: "Actual value" }, { human_readable_description: "Older" })).toEqual({ human_readable_description: "Actual value" });
  });

  it("reads only valid namespaced custom metadata", () => {
    expect(toolDescriptionEntry({ type: "custom", customType: "other", data: {} })).toBeUndefined();
    expect(toolDescriptionEntry({ type: "custom", customType: "molten-forge.tool-descriptions.v1", data: { timestamp: 1, calls: [{ id: "a", name: "bash", description: "Read file" }, { id: "b", name: "bash", description: 42 }] } })).toEqual({ timestamp: 1, calls: [{ id: "a", name: "bash", description: "Read file" }] });
  });

  it("uses partial labels only until final args arrive and honors the display preference", () => {
    expect(displayedToolDescription({ toolDescriptionPreview: "Read confi" }, true)).toBe("Read confi");
    expect(displayedToolDescription({ toolArgs: { description: "Read config" }, toolDescriptionPreview: "Read confi" }, true)).toBe("Read config");
    expect(displayedToolDescription({ toolArgs: { description: "Read config" } }, false)).toBe("");
    expect(displayedToolDescription({ toolArgs: { command: "ls" } }, true)).toBe("");
  });
});
