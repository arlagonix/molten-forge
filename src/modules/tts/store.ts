import { DEFAULT_SPEECH_SETTINGS, normalizeSpeechSettings, SPEECH_SETTINGS_KEY, SPEECH_AUTO_KEY, speechBaseUrl, speechConfigured, type SpeechSettings, type SpeechCandidate } from "./core";
import { SpeechPlayback } from "./playback";
import { outputSpeech } from "./provider";

function load(key: string): unknown {
  try { return JSON.parse(window.localStorage.getItem(key) ?? "null"); } catch { return null; }
}
function save(key: string, value: unknown) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* Preferences are best effort. */ }
}
let settings = normalizeSpeechSettings(load(SPEECH_SETTINGS_KEY) ?? DEFAULT_SPEECH_SETTINGS);
let apiKey = ""; // Never put credentials into localStorage, Pi or the transcript.
const savedAuto = load(SPEECH_AUTO_KEY);
const autoChats = new Set<string>(Array.isArray(savedAuto) ? savedAuto.filter((v): v is string => typeof v === "string") : []);
const listeners = new Set<() => void>();
function notify() { for (const listener of listeners) listener(); }
export const speechPlayer = new SpeechPlayback(outputSpeech);
export const speechModule = {
  subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  getSettings: () => settings,
  getApiKey: () => apiKey,
  update(patch: Partial<SpeechSettings>) {
    const next = normalizeSpeechSettings({ ...settings, ...patch });
    if (next.baseUrl !== settings.baseUrl || next.apiFormat !== settings.apiFormat) {
      // Preserve the entered credential; require fresh model/voice selection.
      next.model = ""; next.voice = "";
    } else if (next.model !== settings.model) {
      next.voice = "";
    }
    if (!next.enabled || next.engine !== settings.engine || next.apiFormat !== settings.apiFormat || next.baseUrl !== settings.baseUrl || next.model !== settings.model || next.voice !== settings.voice || next.systemVoice !== settings.systemVoice) speechPlayer.stop();
    else if (next.scope !== settings.scope) speechPlayer.stopAutomatic();
    settings = next;
    speechPlayer.setVolume(settings.volume);
    save(SPEECH_SETTINGS_KEY, { ...settings, baseUrl: speechBaseUrl(settings.baseUrl) ? (settings.apiFormat === "form" ? settings.baseUrl.trim() : speechBaseUrl(settings.baseUrl)) : "" });
    notify();
  },
  setApiKey(value: string) {
    if (value === apiKey) return;
    apiKey = value; speechPlayer.stop(); notify();
  },
  autoEnabled: (chatId: string | null) => Boolean(chatId && autoChats.has(chatId)),
  toggleAuto(chatId: string) {
    if (autoChats.has(chatId)) { autoChats.delete(chatId); speechPlayer.stopAutomatic(); }
    else autoChats.add(chatId);
    // Bound storage; never save incognito IDs (the shell does not pass them).
    while (autoChats.size > 2000) autoChats.delete(autoChats.values().next().value!);
    save(SPEECH_AUTO_KEY, [...autoChats]); notify();
  },
  play(candidate: SpeechCandidate) {
    if (speechConfigured(settings)) speechPlayer.play(candidate, settings, apiKey);
  },
  autoPlay(candidate: SpeechCandidate, chatId: string | null, intermediate = false) {
    if (speechConfigured(settings) && chatId && autoChats.has(chatId) && (!intermediate || settings.scope === "all")) {
      speechPlayer.play(candidate, settings, apiKey, true);
    }
  },
};
