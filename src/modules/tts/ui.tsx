import { memo, useEffect, useRef, useState, useSyncExternalStore as useReactExternalStore, type ReactNode } from "react";
import { Eye, EyeOff, Loader2, Pause, Play, RefreshCw, Square, Volume2, VolumeX } from "lucide-react";
import { speechBaseUrl, speechConfigured, spokenText, type CatalogEntry } from "./core";
import { loadSpeechCatalog } from "./provider";
import { speechModule, speechPlayer } from "./store";

function useSyncExternalStore<T>(subscribe: (listener: () => void) => () => void, getSnapshot: () => T): T {
  return useReactExternalStore(subscribe, getSnapshot, getSnapshot);
}
const useSettings = () => useSyncExternalStore(speechModule.subscribe, speechModule.getSettings);
const usePlayback = () => useSyncExternalStore(speechPlayer.subscribe, speechPlayer.getSnapshot);
const isActive = (phase: string) => phase === "loading" || phase === "playing" || phase === "paused";
const TEST_ID = "tts:voice-preview";

export function useWallpaperSpeechDucking(): boolean {
  const duck = useSyncExternalStore(speechModule.subscribe, () => speechModule.getSettings().duckWallpaper);
  const playing = useSyncExternalStore(speechPlayer.subscribe, () => speechPlayer.getSnapshot().phase === "playing");
  return duck && playing;
}
function IconButton({ label, onClick, children, disabled, pressed, header = false }: {
  label: string; onClick: () => void; children: ReactNode; disabled?: boolean; pressed?: boolean; header?: boolean;
}) {
  return <button type="button" className={header ? "icon-button tiny tts-icon" : "message-meta-action tts-icon"} title={label} aria-label={label}
    aria-pressed={pressed} disabled={disabled} onClick={onClick}>{children}</button>;
}

/** Subscribe to a primitive snapshot: playback elsewhere never re-renders this row. */
export const SpeechMessageAction = memo(function SpeechMessageAction({ id, text }: { id: string; text: string }) {
  const configured = useSyncExternalStore(speechModule.subscribe, () => speechConfigured(speechModule.getSettings()));
  const skipCode = useSyncExternalStore(speechModule.subscribe, () => speechModule.getSettings().skipCode);
  const phase = useSyncExternalStore(speechPlayer.subscribe, () => {
    const state = speechPlayer.getSnapshot(); return state.id === id ? state.phase : "idle";
  });
  if (!configured || !spokenText(text, skipCode)) return null;
  return <span className="tts-actions">
    <IconButton label={phase === "loading" ? "Cancel speech generation" : phase === "playing" ? "Pause speech" : phase === "paused" ? "Resume speech" : "Read aloud"}
      onClick={() => phase === "loading" ? speechPlayer.stop() : phase === "playing" || phase === "paused" ? void speechPlayer.toggle() : speechModule.play({ id, text })}>
      {phase === "loading" ? <Loader2 size={14} className="tts-spinner" /> : phase === "playing" ? <Pause size={14} /> : phase === "paused" ? <Play size={14} /> : <Volume2 size={14} />}
    </IconButton>
    {isActive(phase) && phase !== "loading" && <IconButton label="Stop speech" onClick={speechPlayer.stop}><Square size={14}/></IconButton>}
  </span>;
});

/** Global playback controls remain reachable even when the message row is virtualized away. */
export const SpeechHeaderActions = memo(function SpeechHeaderActions({ chatId }: { chatId: string | null }) {
  const enabled = useSyncExternalStore(speechModule.subscribe, () => speechModule.getSettings().enabled);
  const configured = useSyncExternalStore(speechModule.subscribe, () => speechConfigured(speechModule.getSettings()));
  const auto = useSyncExternalStore(speechModule.subscribe, () => speechModule.autoEnabled(chatId));
  const playback = usePlayback();
  if (!enabled) return null;
  return <div className="tts-header-actions">
    {chatId && <IconButton header label={auto ? "Disable automatic reading for this chat" : "Enable automatic reading for this chat"}
      pressed={auto} disabled={!configured} onClick={() => speechModule.toggleAuto(chatId)}>{auto ? <Volume2 size={16}/> : <VolumeX size={16}/>}</IconButton>}
    {isActive(playback.phase) && <>
      {playback.phase !== "loading" && <IconButton header label={playback.phase === "playing" ? "Pause speech" : "Resume speech"} onClick={() => void speechPlayer.toggle()}>{playback.phase === "playing" ? <Pause size={15}/> : <Play size={15}/>}</IconButton>}
      <IconButton header label="Stop speech" onClick={speechPlayer.stop}>{playback.phase === "loading" ? <Loader2 size={15} className="tts-spinner"/> : <Square size={15}/>}</IconButton>
    </>}
    {playback.phase === "error" && <button type="button" className="tts-error-badge" title={playback.error} onClick={speechPlayer.stop} aria-label={`Speech error: ${playback.error}. Dismiss.`}>Speech error ×</button>}
  </div>;
});

function CatalogPicker({ label, value, entries, disabled, onChange }: {
  label: string; value: string; entries: CatalogEntry[]; disabled: boolean; onChange: (value: string) => void;
}) {
  const [manual, setManual] = useState(false);
  const listed = entries.some(entry => entry.id === value);
  const useManual = manual || (Boolean(value) && !listed) || !entries.length;
  return <div className="tts-field">
    <label>{label}
      {useManual ? <input value={value} disabled={disabled} onChange={e => onChange(e.target.value)} placeholder={label === "Model" ? "Model ID" : "Voice ID"} autoComplete="off"/>
      : <select value={value} disabled={disabled} onChange={e => onChange(e.target.value)}>
        <option value="">Select {label.toLowerCase()}</option>
        {entries.map(entry => <option value={entry.id} key={entry.id}>{entry.label === entry.id ? entry.id : `${entry.label} (${entry.id})`}</option>)}
      </select>}
    </label>
    {entries.length > 0 && <button className="tts-button" disabled={disabled} type="button" onClick={() => {
      if (useManual) { setManual(false); if (!listed) onChange(""); } else setManual(true);
    }}>{useManual ? "Select from list" : "Enter custom ID"}</button>}
  </div>;
}
function Toggle({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="settings-switch-row">
    <span className="settings-row-icon"><Volume2 size={16}/></span>
    <span className="settings-row-copy"><strong>{label}</strong><small>{description}</small></span>
    <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)}/><span className="settings-switch" aria-hidden="true"/>
  </label>;
}
export function SpeechSettingsPanel() {
  const settings = useSettings();
  const apiKey = useSyncExternalStore(speechModule.subscribe, speechModule.getApiKey);
  const playback = usePlayback();
  const [showKey, setShowKey] = useState(false);
  const [catalog, setCatalog] = useState<{ models: CatalogEntry[]; voices: CatalogEntry[] }>({ models: [], voices: [] });
  const [catalogStatus, setCatalogStatus] = useState("");
  const [loading, setLoading] = useState<"models" | "voices" | null>(null);
  const [systemVoices, setSystemVoices] = useState<SpeechSynthesisVoice[]>([]);
  const requestId = useRef(0);
  const base = speechBaseUrl(settings.baseUrl);
  const formApi = settings.apiFormat === "form";
  // Never let stale requests populate a new endpoint or credential's catalog.
  useEffect(() => {
    ++requestId.current; setCatalog({ models: [], voices: [] }); setLoading(null); setCatalogStatus("");
    return () => { ++requestId.current; };
  }, [base, apiKey, settings.enabled, settings.engine, settings.apiFormat]);
  useEffect(() => {
    setCatalog(previous => ({ ...previous, voices: [] }));
  }, [settings.model]);
  useEffect(() => {
    if (!settings.enabled || settings.engine !== "system") return;
    const synth = window.speechSynthesis;
    if (!synth) return;
    const refresh = () => setSystemVoices(synth.getVoices());
    synth.addEventListener("voiceschanged", refresh); refresh();
    return () => synth.removeEventListener("voiceschanged", refresh);
  }, [settings.enabled, settings.engine]);
  const refreshCatalog = async (kind: "models" | "voices") => {
    if (!base || formApi || (kind === "voices" && !settings.model.trim())) return;
    const id = ++requestId.current;
    const currentKey = apiKey;
    const model = settings.model.trim();
    const current = () => {
      const now = speechModule.getSettings();
      return id === requestId.current && speechBaseUrl(now.baseUrl) === base && speechModule.getApiKey() === currentKey
        && now.enabled && now.engine === "api" && now.apiFormat === "openai" && (kind === "models" || now.model.trim() === model);
    };
    setLoading(kind); setCatalogStatus("");
    try {
      const entries = await loadSpeechCatalog(base, currentKey, kind, model);
      if (!current()) return;
      setCatalog(previous => ({ ...previous, [kind]: entries }));
      setCatalogStatus(`${entries.length} ${kind} found.${entries.length ? "" : " Enter an ID manually."}`);
      const now = speechModule.getSettings();
      if (entries.length === 1 && !(kind === "models" ? now.model : now.voice)) {
        speechModule.update(kind === "models" ? { model: entries[0].id } : { voice: entries[0].id });
      }
    } catch (error) {
      if (current()) {
        setCatalog(previous => ({ ...previous, [kind]: [] }));
        setCatalogStatus(`${kind === "models" ? "Models" : "Voices"}: ${String(error)} Enter an ID manually.`);
      }
    } finally {
      if (id === requestId.current) setLoading(null);
    }
  };
  return <div className="settings-page-scroll"><div className="settings-page-content tts-settings">
    <section className="settings-section">
      <h2>Text to speech</h2>
      <div className="settings-panel">
        <Toggle label="Text to speech" description="Optional module, off by default. Read AI-generated responses aloud without changing Pi." checked={settings.enabled} onChange={enabled => speechModule.update({ enabled })}/>
      </div>
    </section>
    {settings.enabled && <>
      <section className="settings-section">
        <h2>Voice provider</h2>
        <div className="settings-panel tts-fields">
          <label className="tts-field">Engine<select value={settings.engine} onChange={e => speechModule.update({ engine: e.target.value === "system" ? "system" : "api" })}>
            <option value="api">OpenAI-compatible API</option><option value="system">System voices</option>
          </select></label>
          {settings.engine === "api" ? <>
            <label className="tts-field">API format<select value={settings.apiFormat} onChange={e => speechModule.update({ apiFormat: e.target.value === "form" ? "form" : "openai" })}>
              <option value="openai">OpenAI-compatible (JSON)</option><option value="form">Form API (Api-Key, WAV)</option>
            </select></label>
            <label className="tts-field">{formApi ? "Speech endpoint URL" : "API base URL"}<input type="url" value={settings.baseUrl} placeholder={formApi ? "https://server/api/tts/v1" : "http://localhost:8880/v1"} autoComplete="off" onChange={e => speechModule.update({ baseUrl: e.target.value })}/></label>
            <label className="tts-field">API key (optional)<span className="tts-key-input"><input type={showKey ? "text" : "password"} value={apiKey} autoComplete="off" spellCheck={false} onChange={e => speechModule.setApiKey(e.target.value)} />
              <button className="icon-button" type="button" onClick={() => setShowKey(v => !v)} aria-label={showKey ? "Hide API key" : "Show API key"} title={showKey ? "Hide API key" : "Show API key"}>{showKey ? <EyeOff size={16}/> : <Eye size={16}/>}</button></span></label>
            <small>Key is kept for this app session, even when the URL changes. Check the destination before using the key. Speech sends message text to the configured server.</small>
            {settings.baseUrl && !base && <small role="alert">Enter a valid HTTP(S) URL.</small>}
            {formApi ? <>
              <CatalogPicker key={`form-voice:${base}`} label="Voice" value={settings.voice} entries={[]} disabled={!base} onChange={voice => speechModule.update({ voice })}/>
              <small>Enter the full speech endpoint and a voice ID from your provider. This format has no assumed model or voice catalog.</small>
            </> : <>
              <div className="tts-controls"><button className="tts-button" type="button" disabled={!base || loading !== null} onClick={() => void refreshCatalog("models")}><RefreshCw size={15} className={loading === "models" ? "tts-spinner" : undefined}/>{loading === "models" ? "Loading models…" : "Reload models"}</button></div>
              <CatalogPicker key={`model:${base}`} label="Model" value={settings.model} entries={catalog.models} disabled={!base || loading !== null} onChange={model => { setCatalogStatus(""); speechModule.update({ model }); }}/>
              <div className="tts-controls"><button className="tts-button" type="button" disabled={!base || !settings.model.trim() || loading !== null} onClick={() => void refreshCatalog("voices")}><RefreshCw size={15} className={loading === "voices" ? "tts-spinner" : undefined}/>{loading === "voices" ? "Loading voices…" : "Reload voices"}</button></div>
              <CatalogPicker key={`voice:${base}:${settings.model}`} label="Voice" value={settings.voice} entries={catalog.voices} disabled={!base || !settings.model.trim() || loading !== null} onChange={voice => speechModule.update({ voice })}/>
              {catalogStatus && <small role="status">{catalogStatus}</small>}
              <small>Choose a model first. Voice discovery is optional and provider-specific; enter IDs manually if unavailable.</small>
            </>}
          </> : <>
            <label className="tts-field">Voice<select value={settings.systemVoice} onChange={e => speechModule.update({ systemVoice: e.target.value })}>
              <option value="">System default</option>
              {settings.systemVoice && !systemVoices.some(v => v.voiceURI === settings.systemVoice) && <option value={settings.systemVoice}>Unavailable saved voice</option>}
              {systemVoices.map(v => <option value={v.voiceURI} key={v.voiceURI}>{v.name} ({v.lang})</option>)}
            </select></label>
            <button className="tts-button" type="button" onClick={() => setSystemVoices(window.speechSynthesis?.getVoices() ?? [])}><RefreshCw size={15}/>Reload voices</button>
            <small>Available voices depend on Windows and the WebView. Some system voices may use an online service.</small>
          </>}
          <div className="tts-controls">
            <button className="tts-button" disabled={!speechConfigured(settings)} type="button" onClick={() => isActive(playback.phase) && playback.id === TEST_ID ? speechPlayer.stop() : speechModule.play({ id: TEST_ID, text: settings.engine === "api" && formApi ? "Привет, мир!" : "Hello. This is a preview of your Molten Forge voice." })}>
              {isActive(playback.phase) && playback.id === TEST_ID ? <><Square size={15}/>Stop preview</> : <><Play size={15}/>Test voice</>}
            </button>
            {isActive(playback.phase) && playback.id !== TEST_ID && <button className="tts-button" type="button" onClick={speechPlayer.stop}>Stop speech</button>}
            {playback.phase === "loading" && <small role="status">Generating speech…</small>}
            {playback.phase === "error" && <small role="alert">{playback.error}</small>}
          </div>
        </div>
      </section>
      <section className="settings-section"><h2>Playback</h2>
        <div className="settings-panel">
          <div className="tts-fields">
            <label className="tts-field">Volume <output>{settings.volume}%</output><input type="range" min={0} max={100} step={5} value={settings.volume} onChange={e => speechModule.update({ volume: Number(e.target.value) })}/></label>
            <label className="tts-field">Speed <output>{settings.speed.toFixed(1)}×</output><input type="range" min={0.5} max={2} step={0.1} value={settings.speed} onChange={e => speechModule.update({ speed: Number(e.target.value) })}/></label>
            <label className="tts-field">Automatic reading scope<select value={settings.scope} onChange={e => speechModule.update({ scope: e.target.value === "all" ? "all" : "final" })}>
              <option value="final">Final answer only</option><option value="all">All completed assistant messages</option>
            </select></label>
            <small>Automatic reading is enabled per chat using the header speaker. It skips background and incognito chats; manual reading is available in saved chats.</small>
          </div>
          <Toggle label="Skip code blocks" description="Read prose rather than fenced code." checked={settings.skipCode} onChange={skipCode => speechModule.update({ skipCode })}/>
          <Toggle label="Lower wallpaper audio while speaking" description="Reduce video volume to 20% of its configured level during speech; restore it automatically." checked={settings.duckWallpaper} onChange={duckWallpaper => speechModule.update({ duckWallpaper })}/>
        </div>
      </section>
    </>}
  </div></div>;
}
