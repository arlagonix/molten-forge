import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ExtensionPromptPanel } from "./extension-prompt-panel";
import { parseExtensionPrompt } from "../core/extension-prompts";

const render = (record: Record<string, unknown>, onStop?: () => void) => renderToStaticMarkup(createElement(ExtensionPromptPanel, {
  prompt: parseExtensionPrompt({ id: "request", ...record })!, active: true, onAnswer: () => {}, onStop,
}));

describe("inline extension prompt panel", () => {
  it("renders exact options as accessible buttons and preserves line breaks without ANSI codes", () => {
    const html = render({ method: "select", title: "Question\nChoose one", options: ["\u001b[31mYes\u001b[0m", "Type something."] });
    expect(html).toContain("Question\nChoose one");
    expect(html).toContain("Yes");
    expect(html).toContain("Type something.");
    expect(html).not.toContain("\u001b");
    expect(html).not.toContain("modal-backdrop");
    expect(html).toContain("Cancel");
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(2);
    expect(html).toMatch(/<button[^>]*class="primary"[^>]*disabled[^>]*>Submit<\/button>/);
  });
  it("displays descriptive select labels on separate lines and retains ordinary options", () => {
    const html = render({ method: "select", options: ["1. Python — Data science", "Type something."] });
    expect(html).toContain('<span class="extension-option-label">1. Python</span>');
    expect(html).toContain('<span class="extension-option-description">Data science</span>');
    expect(html).toContain('<span class="extension-option-label">Type something.</span>');
  });
  it("keeps Submit disabled for a select request without options", () => {
    const html = render({ method: "select", options: [] });
    expect(html).toMatch(/<button[^>]*class="primary"[^>]*disabled[^>]*>Submit<\/button>/);
  });
  it("provides a separate Stop action when supplied", () => {
    const html = render({ method: "confirm", message: "Proceed?" }, () => {});
    expect(html).toContain('<button class="extension-prompt-stop" type="button">Stop</button>');
  });
  it("provides a multiline answer form and submit action for input", () => {
    const html = render({ method: "input", placeholder: "Your answer" });
    expect(html).toContain('<textarea');
    expect(html).toContain('aria-label="Your answer"');
    expect(html).toContain('placeholder="Your answer"');
    expect(html).toContain('form="extension-answer-request"');
    expect(html).toContain("Submit");
  });
  it("provides multiline editing with the original prefill", () => {
    const html = render({ method: "editor", prefill: "Original draft" });
    expect(html).toContain("<textarea");
    expect(html).toContain("Original draft");
  });
  it("renders explicit confirmation and cancellation buttons", () => {
    const html = render({ method: "confirm", message: "Proceed?" });
    expect(html).toContain("Proceed?");
    expect(html).toContain(">No</button>");
    expect(html).toContain(">Yes</button>");
    expect(html).toContain(">Cancel</button>");
  });
});
