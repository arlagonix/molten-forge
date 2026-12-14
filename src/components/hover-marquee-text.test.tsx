import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HoverMarqueeText } from "./hover-marquee-text";

describe("HoverMarqueeText", () => {
  it("reuses the existing measured marquee for a project name without introducing extra controls", () => {
    const html = renderToStaticMarkup(<HoverMarqueeText text="a-really-long-project-name" className="project-session-name" motion="reveal" />);
    expect(html).toContain("project-path-viewport project-session-name");
    expect(html).toContain('class="project-path-runner" aria-hidden="true"');
  });

  it("keeps an ellipsized accessible copy and a separate animation runner", () => {
    const html = renderToStaticMarkup(<HoverMarqueeText text="C:\\Prime\\projects\\summary-burakov" />);
    expect(html).toContain('class="project-path-viewport"');
    expect(html).toContain('class="project-path-static"');
    expect(html).toContain('class="project-path-runner"');
    expect(html).toContain('aria-hidden="true"');
  });
});
