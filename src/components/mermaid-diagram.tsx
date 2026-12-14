import { useEffect, useId, useState } from "react";

/** Mermaid is deliberately only loaded when a diagram preview is visible.
 * Render calls are serialized because initialize() is process-global and a
 * theme switch must not race another diagram's async render. */
let mermaidPromise: Promise<typeof import("mermaid")> | null = null;
let renderQueue: Promise<unknown> = Promise.resolve();
let nextMermaidRenderId = 0;

function loadMermaid() {
  mermaidPromise ??= import("mermaid");
  return mermaidPromise;
}

async function renderDiagram(id: string, source: string, light: boolean): Promise<string> {
  const job = renderQueue.catch(() => undefined).then(async () => {
    const { default: mermaid } = await loadMermaid();
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      suppressErrorRendering: true,
      maxTextSize: 60000,
      theme: light ? "default" : "dark",
    });
    const { svg } = await mermaid.render(id, source);
    return svg;
  });
  renderQueue = job.catch(() => undefined);
  return job;
}

function useLightTheme(): boolean {
  const [light, setLight] = useState(() =>
    typeof document !== "undefined" && document.documentElement.dataset.theme === "light",
  );
  useEffect(() => {
    const root = document.documentElement;
    const observe = () => setLight(root.dataset.theme === "light");
    const observer = new MutationObserver(observe);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    observe();
    return () => observer.disconnect();
  }, []);
  return light;
}

export function MermaidDiagram({ source }: { source: string }) {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, "-");
  const light = useLightTheme();
  const [result, setResult] = useState<{ svg: string; error: string; source: string; light: boolean }>({
    svg: "", error: "", source: "", light,
  });

  useEffect(() => {
    let cancelled = false;
    if (!source.trim()) return;
    // Streamed Markdown can be incomplete for many frames. Do not ask Mermaid
    // to parse it on every token, or flash error screens while it grows.
    const timer = window.setTimeout(() => {
      if (source.length > 60000) {
        setResult({ svg: "", error: "Diagram is too large to preview.", source, light });
        return;
      }
      void renderDiagram(`mf-mermaid-${reactId}-${++nextMermaidRenderId}`, source, light)
        .then((svg) => { if (!cancelled) setResult({ svg, error: "", source, light }); })
        .catch((error: unknown) => {
          if (!cancelled) setResult({
            svg: "",
            error: error instanceof Error ? error.message : "Could not render diagram.",
            source,
            light,
          });
        });
    }, 300);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [reactId, source, light]);

  const valid = result.source === source && result.light === light;
  if (!source.trim()) return <div className="mermaid-preview-status">Empty Mermaid diagram.</div>;
  if (!valid) return <div className="mermaid-preview-status" role="status">Rendering diagram…</div>;
  if (result.error) return (
    <div className="mermaid-preview-status mermaid-preview-error" role="status">
      Diagram preview unavailable. Switch to Source to inspect the Mermaid code.
      <span className="mermaid-preview-error-detail">{result.error}</span>
    </div>
  );
  // Mermaid strict security escapes HTML labels and disables node click scripts.
  return <div className="mermaid-preview" aria-label="Mermaid diagram" dangerouslySetInnerHTML={{ __html: result.svg }} />;
}
