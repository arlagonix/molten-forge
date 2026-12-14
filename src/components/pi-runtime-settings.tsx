import { useEffect, useMemo, useState } from "react";
import { Check, Copy, RefreshCw, Search } from "lucide-react";
import { filterModels, groupModelsByProvider, isSameModel, modelKey, type ModelOption } from "../core/model-switcher";

type Snapshot<T> = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; value: T };

function useSnapshot<T>(load: () => Promise<T>, unavailable: string | null) {
  const [revision, setRevision] = useState(0);
  const [snapshot, setSnapshot] = useState<Snapshot<T>>({ status: "loading" });
  useEffect(() => {
    if (unavailable) return;
    let cancelled = false;
    setSnapshot({ status: "loading" });
    // Defer the request so StrictMode's throwaway mount can cancel before RPC.
    void Promise.resolve().then(async () => {
      if (cancelled) return;
      try {
        const value = await load();
        if (!cancelled) setSnapshot({ status: "ready", value });
      } catch (error) {
        if (!cancelled) setSnapshot({ status: "error", message: error instanceof Error ? error.message : String(error) });
      }
    });
    return () => { cancelled = true; };
  }, [load, unavailable, revision]);
  return { snapshot, refresh: () => setRevision(value => value + 1) };
}

function SnapshotStatus<T>({ snapshot, unavailable }: { snapshot: Snapshot<T>; unavailable: string | null }) {
  if (unavailable) return <p className="settings-resource-status" role="status">{unavailable}</p>;
  if (snapshot.status === "error") return <p className="settings-resource-status error" role="alert">{snapshot.message}</p>;
  if (snapshot.status === "loading") return <p className="settings-resource-status" role="status">Loading from Pi…</p>;
  return null;
}

export function PiSystemPromptSettings({ load, unavailable, cwd }: { load: () => Promise<string>; unavailable: string | null; cwd: string }) {
  const { snapshot, refresh } = useSnapshot(load, unavailable);
  const [copyStatus, setCopyStatus] = useState("");
  const prompt = !unavailable && snapshot.status === "ready" ? snapshot.value : null;
  useEffect(() => setCopyStatus(""), [prompt]);
  return <div className="settings-page-scroll"><div className="settings-page-content"><section className="settings-section">
    <div className="settings-resource-section-title">
      <h2>System prompt</h2>
      <div className="settings-runtime-actions">
        <button type="button" className="settings-text-button settings-resource-refresh" disabled={prompt === null} onClick={async () => {
          if (prompt === null) return;
          try { await navigator.clipboard.writeText(prompt); setCopyStatus("Copied"); }
          catch { setCopyStatus("Could not copy the prompt."); }
        }}><Copy size={15} /> Copy</button>
        <button type="button" className="settings-text-button settings-resource-refresh" disabled={!!unavailable || snapshot.status === "loading"} onClick={refresh}><RefreshCw size={15} /> Refresh</button>
      </div>
    </div>
    <p className="settings-resource-caption">Current system prompt reported by the active Pi runtime. Turn-specific extensions and provider payload rewrites may change what is ultimately sent to the model.</p>
    {cwd && <p className="settings-resource-caption settings-runtime-path">Project: {cwd}</p>}
    <div className="settings-panel settings-runtime-prompt">
      {prompt !== null ? <pre aria-label="Current Pi system prompt" tabIndex={0}>{prompt || "(Empty system prompt)"}</pre> : <SnapshotStatus snapshot={snapshot} unavailable={unavailable} />}
    </div>
    {copyStatus && <p className="settings-resource-caption" role="status">{copyStatus}</p>}
  </section></div></div>;
}

export function PiModelsSettings({ load, unavailable, currentModel }: { load: () => Promise<ModelOption[]>; unavailable: string | null; currentModel: ModelOption | null }) {
  const { snapshot, refresh } = useSnapshot(load, unavailable);
  const [query, setQuery] = useState("");
  const groups = useMemo(() => snapshot.status === "ready" ? groupModelsByProvider(filterModels(snapshot.value, query)) : [], [snapshot, query]);
  const total = groups.reduce((count, group) => count + group.models.length, 0);
  return <div className="settings-page-scroll"><div className="settings-page-content"><section className="settings-section">
    <div className="settings-resource-section-title"><h2>Models &amp; providers</h2><button type="button" className="settings-text-button settings-resource-refresh" disabled={!!unavailable || snapshot.status === "loading"} onClick={refresh}><RefreshCw size={15} /> Refresh</button></div>
    <p className="settings-resource-caption">Models available to the active Pi runtime, grouped by provider. Read-only; use Pi configuration to manage providers.</p>
    {currentModel && !unavailable && <p className="settings-resource-caption settings-runtime-path">Active model: {modelKey(currentModel)}</p>}
    <div className="settings-resource-search settings-panel"><Search size={17} aria-hidden="true"/><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search models or providers…" aria-label="Search models or providers" /></div>
    {unavailable || snapshot.status !== "ready" ? <div className="settings-panel"><SnapshotStatus snapshot={snapshot} unavailable={unavailable} /></div> : <>
      <p className="settings-resource-count" role="status">{total} {total === 1 ? "model" : "models"} · {groups.length} {groups.length === 1 ? "provider" : "providers"}</p>
      {groups.map(group => <section className="settings-resource-group" key={group.provider}>
        <h2 className="settings-runtime-provider">{group.provider} <small>{group.models.length}</small></h2>
        <div className="settings-panel settings-resource-list">{group.models.map(model => <div className="settings-resource-row settings-runtime-model" key={modelKey(model)}>
          <div className="settings-resource-content"><div className="settings-resource-heading"><strong>{model.id}</strong>{isSameModel(model, currentModel) && <span className="settings-runtime-active"><Check size={14} /> Active</span>}</div>
          {model.name && model.name !== model.id && <div className="settings-resource-caption">{model.name}</div>}
          <div className="settings-resource-caption">{[typeof model.contextWindow === "number" && Number.isFinite(model.contextWindow) && model.contextWindow > 0 ? `${model.contextWindow.toLocaleString()} context tokens` : "", model.reasoning ? "Reasoning" : "", model.input?.includes("image") ? "Image input" : ""].filter(Boolean).join(" · ")}</div></div>
        </div>)}</div>
      </section>)}
      {!groups.length && <div className="settings-panel"><p className="settings-resource-status">{query.trim() ? "No matching models or providers." : "Pi returned no available models."}</p></div>}
    </>}
  </section></div></div>;
}
