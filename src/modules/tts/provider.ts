import { invoke } from "@tauri-apps/api/core";
import { parseSpeechCatalog, type SpeechSettings } from "./core";
import type { PlayingPart, SpeechOutput } from "./playback";

export async function loadSpeechCatalog(baseUrl: string, apiKey: string, kind: "models" | "voices", model = "") {
  const raw = await invoke<unknown>("tts_catalog", { baseUrl, apiKey, kind, model });
  return parseSpeechCatalog(raw, kind);
}

async function playAudio(text: string, settings: SpeechSettings, apiKey: string, signal: AbortSignal): Promise<PlayingPart> {
  const bytes = await invoke<ArrayBuffer>("tts_speech", {
    baseUrl: settings.baseUrl, apiKey, apiFormat: settings.apiFormat, model: settings.model.trim(), voice: settings.voice.trim(), input: text,
  });
  if (signal.aborted) throw new Error("Playback cancelled.");
  const url = URL.createObjectURL(new Blob([bytes], { type: settings.apiFormat === "form" ? "audio/wav" : "audio/mpeg" }));
  const audio = new Audio(url);
  audio.volume = settings.volume / 100;
  audio.playbackRate = settings.speed;
  let finished = false;
  let resolveDone!: () => void;
  let rejectDone!: (error: Error) => void;
  const done = new Promise<void>((resolve, reject) => { resolveDone = resolve; rejectDone = reject; });
  // Playback can fail before play() has resolved; attach a handler immediately.
  void done.catch(() => {});
  const finish = (error?: Error) => {
    if (finished) return;
    finished = true;
    signal.removeEventListener("abort", stop);
    audio.onended = null; audio.onerror = null;
    audio.pause(); audio.removeAttribute("src"); audio.load(); URL.revokeObjectURL(url);
    if (error) rejectDone(error); else resolveDone();
  };
  const stop = () => finish();
  audio.onended = () => finish();
  audio.onerror = () => finish(new Error("The speech response could not be decoded as audio."));
  signal.addEventListener("abort", stop, { once: true });
  try { await audio.play(); } catch (error) { finish(); throw error; }
  return { done, pause: () => audio.pause(), resume: () => audio.play(), stop,
    setVolume: volume => { audio.volume = volume / 100; } };
}

function playSystem(text: string, settings: SpeechSettings, signal: AbortSignal): PlayingPart {
  const synth = window.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance === "undefined") throw new Error("System speech is unavailable in this WebView.");
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = synth.getVoices().find(v => v.voiceURI === settings.systemVoice);
  if (settings.systemVoice && !voice) throw new Error("The selected system voice is unavailable. Refresh the voice list.");
  if (voice) { utterance.voice = voice; utterance.lang = voice.lang; }
  utterance.rate = settings.speed;
  utterance.volume = settings.volume / 100;
  let finished = false;
  let resolveDone!: () => void;
  let rejectDone!: (error: Error) => void;
  const done = new Promise<void>((resolve, reject) => { resolveDone = resolve; rejectDone = reject; });
  void done.catch(() => {});
  const finish = (error?: Error) => {
    if (finished) return;
    finished = true;
    signal.removeEventListener("abort", stop);
    utterance.onend = null; utterance.onerror = null;
    if (error) rejectDone(error); else resolveDone();
  };
  const stop = () => { if (!finished) { finish(); synth.cancel(); } };
  utterance.onend = () => finish();
  utterance.onerror = event => finish(new Error(`System speech failed: ${event.error}`));
  signal.addEventListener("abort", stop, { once: true });
  try { synth.speak(utterance); } catch (error) { stop(); throw error; }
  return { done, pause: () => synth.pause(), resume: async () => { synth.resume(); }, stop,
    setVolume: volume => { utterance.volume = volume / 100; } };
}

export const outputSpeech: SpeechOutput = async (text, settings, apiKey, signal) => {
  if (signal.aborted) throw new Error("Playback cancelled.");
  return settings.engine === "system" ? playSystem(text, settings, signal) : playAudio(text, settings, apiKey, signal);
};
