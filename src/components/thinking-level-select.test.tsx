import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ThinkingLevelSelect } from "./thinking-level-select";
import { parseThinkingLevels, canDisplayThinkingPicker } from "../core/thinking-levels";

describe("Pi thinking level selector", () => {
  it("uses Pi's levels and current selection without inventing capabilities", () => {
    expect(parseThinkingLevels(["off", "high", "max", "high", null, 1, ""])).toEqual(["off", "high", "max"]);
    expect(parseThinkingLevels(undefined)).toEqual([]);
    expect(canDisplayThinkingPicker(["off"], "off")).toBe(false);
    expect(canDisplayThinkingPicker(["off", "high"], "low")).toBe(false);
    expect(canDisplayThinkingPicker(["off", "high"], null)).toBe(false);
    expect(canDisplayThinkingPicker(["off", "high"], "off")).toBe(true);
  });
  it("shares the Steer trigger, with no brain icon, and hides unsupported models", () => {
    const html = renderToStaticMarkup(<ThinkingLevelSelect levels={["off", "high", "xhigh", "max"]} value="xhigh" disabled={false} onChange={() => {}} />);
    expect(html).toContain('aria-label="Thinking level: Extra high"');
    expect(html).toContain("composer-delivery-trigger");
    expect(html).not.toContain("lucide-brain");
    expect(renderToStaticMarkup(<ThinkingLevelSelect levels={["off"]} value="off" disabled={false} onChange={() => {}} />)).toBe("");
    expect(renderToStaticMarkup(<ThinkingLevelSelect levels={["off", "high"]} value="high" disabled onChange={() => {}} />)).toContain('disabled=""');
  });
});
