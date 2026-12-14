import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MarkdownRenderer } from "./markdown-renderer";

describe("MarkdownRenderer contracts", () => {
  it("keeps GFM task checkboxes inside their list items", () => {
    const html = renderToStaticMarkup(
      <MarkdownRenderer content={"- [x] Completed task\n- [ ] Pending task\n- Ordinary bullet"} />,
    );
    expect(html).toContain('class="contains-task-list"');
    expect(html).toContain('class="task-list-item"');
    expect(html).toMatch(/<li class="task-list-item"><input[^>]*type="checkbox"[^>]*>\s*Completed task<\/li>/);
    expect(html).toMatch(/<li class="task-list-item"><input[^>]*type="checkbox"[^>]*>\s*Pending task<\/li>/);
    expect(html).toContain('<li>Ordinary bullet</li>');
  });

  it("wraps GFM tables in a dedicated horizontal scroll container", () => {
    const html = renderToStaticMarkup(
      <MarkdownRenderer content={"| A | B |\n| --- | --- |\n| one | two |"} />,
    );
    expect(html).toContain('class="markdown-table-scroll chat-message-scrollbar"');
    expect(html).toContain("<table>");
    expect(html).toContain("<th>A</th>");
    expect(html).not.toContain(' node="');
  });

  it("renders fenced code through the Molten Forge code-block frame", () => {
    const html = renderToStaticMarkup(
      <MarkdownRenderer content={"```ts\nconst answer: number = 42;\n```"} />,
    );
    expect(html).toContain('class="chat-code-block');
    expect(html).toContain('class="chat-code-header"');
    expect(html).toContain(">typescript<");
    expect(html).toContain('aria-label="Code block actions"');
    expect(html).toContain('aria-label="Disable line wrap"');
    expect(html).toContain('aria-pressed="false"');
    expect((html.match(/aria-label="Disable line wrap"/g) ?? [])).toHaveLength(1);
    expect(html).not.toContain('chat-code-action-active');
    expect(html).toContain('aria-label="Copy code"');
    expect(html).toContain('aria-label="Download file.ts"');
  });

  it("shows a safe Mermaid preview by default and lets the reader reveal its source", () => {
    const html = renderToStaticMarkup(<MarkdownRenderer content={"```mermaid\nflowchart TD\n A --> B\n```"} />);
    expect(html).toContain(">mermaid<");
    expect(html).toContain('aria-label="Show Mermaid source"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("Rendering diagram");
    expect(html).not.toContain('data-language="mermaid"');
  });

  it("recognizes mmd as Mermaid while leaving other fenced code unchanged", () => {
    const html = renderToStaticMarkup(<MarkdownRenderer content={"```mmd\ngraph LR\n A --> B\n```"} />);
    expect(html).toContain('aria-label="Show Mermaid source"');
    const codeHtml = renderToStaticMarkup(<MarkdownRenderer content={"```ts\nconst x = 1\n```"} />);
    expect(codeHtml).not.toContain('aria-label="Show Mermaid source"');
  });

  it("keeps unlabeled fences as text", () => {
    const html = renderToStaticMarkup(<MarkdownRenderer content={"```\nraw text\n```"} />);
    expect(html).toContain(">text<");
  });

  it("does not turn inline code into a framed code block", () => {
    const html = renderToStaticMarkup(<MarkdownRenderer content={"Use `npm run build`."} />);
    expect(html).toContain("<code>npm run build</code>");
    expect(html).not.toContain('class="chat-code-block');
  });
});
