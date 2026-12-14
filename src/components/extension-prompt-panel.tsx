import { memo, useEffect, useRef, useState } from "react";
import { extensionUiPlainText } from "../core/pi-rpc-lifecycle";
import { extensionOptionDisplay, type ExtensionPrompt, type ExtensionPromptAnswer } from "../core/extension-prompts";

/** Only standard Pi RPC methods. Option values are sent verbatim, even when
 * the display removes terminal escape sequences. Text drafts stay local. */
export const ExtensionPromptPanel = memo(function ExtensionPromptPanel({ prompt, active, onAnswer, onStop }: {
  prompt: ExtensionPrompt;
  active: boolean;
  onAnswer: (id: string, answer: ExtensionPromptAnswer) => void;
  onStop?: () => void;
}) {
  const [value, setValue] = useState(prompt.prefill ?? "");
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const selectedOption = selectedIndex === null ? undefined : prompt.options?.[selectedIndex];
  const panelRef = useRef<HTMLElement>(null);
  const textEntry = prompt.method === "input" || prompt.method === "editor";
  const answer = (result: ExtensionPromptAnswer) => { if (!prompt.sending) onAnswer(prompt.id, result); };
  useEffect(() => {
    if (!active || prompt.sending) return;
    const target = panelRef.current?.querySelector<HTMLElement>("[data-prompt-focus]");
    target?.focus({ preventScroll: true });
    // Keep the focused answer visible inside the prompt's own bounded scroller,
    // without moving the conversation's saved viewport.
    const body = panelRef.current?.querySelector<HTMLElement>(".extension-prompt-body");
    if (body && target && body.contains(target)) {
      const bounds = body.getBoundingClientRect();
      const field = target.getBoundingClientRect();
      if (field.bottom > bounds.bottom) body.scrollTop += field.bottom - bounds.bottom;
      else if (field.top < bounds.top) body.scrollTop -= bounds.top - field.top;
    }
  }, [active, prompt.sending]);
  return (
    <section className="extension-prompt-panel" ref={panelRef} aria-label="Pi extension question"
      onKeyDown={event => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing) {
          event.preventDefault(); event.stopPropagation(); answer({ cancelled: true });
        }
      }}>
      <div className="extension-prompt-heading" role="status">{prompt.sending ? "Sending answer…" : "Waiting for your response"}</div>
      <div className="extension-prompt-body">
        <div className="extension-prompt-title">{extensionUiPlainText(prompt.title || "Pi extension")}</div>
        {prompt.message && <div className="extension-prompt-message">{extensionUiPlainText(prompt.message)}</div>}
        {prompt.method === "select" && <div className="extension-prompt-options" role="group" aria-label="Choose one option" onKeyDown={event => {
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
          const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
          const current = options.indexOf(event.target as HTMLButtonElement);
          if (current < 0 || !options.length) return;
          event.preventDefault();
          const next = options[(current + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length];
          next.focus({ preventScroll: true });
          next.scrollIntoView({ block: "nearest" });
        }}>
          {(prompt.options ?? []).map((option, index) => {
            const { label, description } = extensionOptionDisplay(option);
            return <button key={index} type="button" disabled={prompt.sending}
              data-prompt-focus={index === 0 ? "" : undefined} aria-pressed={selectedIndex === index}
              onClick={() => { if (!prompt.sending) setSelectedIndex(index); }}>
              <span className="extension-option-label">{label}</span>
              {description && <span className="extension-option-description">{description}</span>}
              {selectedIndex === index && <span className="extension-option-selected" aria-hidden="true">✓</span>}
            </button>;
          })}
        </div>}
        {textEntry && <form id={`extension-answer-${prompt.id}`} onSubmit={event => { event.preventDefault(); answer({ value }); }}>
          <textarea data-prompt-focus="" aria-label="Your answer" rows={3} disabled={prompt.sending}
            value={value} onChange={event => setValue(event.target.value)}
            placeholder={prompt.placeholder ? extensionUiPlainText(prompt.placeholder) : "Type your answer…"}
            onKeyDown={event => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) { event.preventDefault(); answer({ value }); } }} />
        </form>}
      </div>
      <div className="extension-prompt-actions">
        {onStop && <button className="extension-prompt-stop" type="button" onClick={onStop}>Stop</button>}
        <button type="button" disabled={prompt.sending} onClick={() => answer({ cancelled: true })}>Cancel</button>
        {prompt.method === "confirm" && <>
          <button type="button" disabled={prompt.sending} data-prompt-focus="" onClick={() => answer({ confirmed: false })}>No</button>
          <button className="primary" type="button" disabled={prompt.sending} onClick={() => answer({ confirmed: true })}>Yes</button>
        </>}
        {prompt.method === "select" && <button className="primary" type="button" disabled={prompt.sending || selectedOption === undefined}
          onClick={() => { if (selectedOption !== undefined) answer({ value: selectedOption }); }}>Submit</button>}
        {textEntry && <button className="primary" type="submit" disabled={prompt.sending} form={`extension-answer-${prompt.id}`}>Submit</button>}
      </div>
    </section>
  );
});
