import { speechChunks, spokenText, type SpeechCandidate, type SpeechSettings } from "./core";
export type PlaybackState = { id: string | null; phase: "idle" | "loading" | "playing" | "paused" | "error"; error?: string };
export type PlayingPart = { done: Promise<void>; pause(): void; resume(): Promise<void>; stop(): void; setVolume(volume: number): void };
export type SpeechOutput = (text: string, settings: SpeechSettings, key: string, signal: AbortSignal) => Promise<PlayingPart>;
type Job = { candidate: SpeechCandidate; settings: SpeechSettings; key: string; automatic: boolean };
/** One player for the whole application, independent of transcript mount/unmount. */
export class SpeechPlayback {
  private state: PlaybackState = { id: null, phase: "idle" };
  private listeners = new Set<() => void>();
  private controller: AbortController | null = null;
  private part: PlayingPart | null = null;
  private queue: Job[] = [];
  private automatic = false;
  private volume = 80;
  constructor(private readonly output: SpeechOutput) {}
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private publish(state: PlaybackState) { this.state = state; for (const listener of this.listeners) listener(); }
  stop = () => {
    this.queue = [];
    this.controller?.abort(); this.controller = null;
    this.part?.stop(); this.part = null;
    this.publish({ id: null, phase: "idle" });
  };
  stopAutomatic = () => { this.queue = []; if (this.automatic && this.controller) this.stop(); };
  setVolume = (volume: number) => { this.volume = volume; this.part?.setVolume(volume); };
  play(candidate: SpeechCandidate, settings: SpeechSettings, key: string, automatic = false) {
    if (!spokenText(candidate.text, settings.skipCode)) return;
    const job = { candidate, settings: { ...settings }, key, automatic };
    if (automatic && this.controller) {
      // Never interrupt manually selected playback. Automatic jobs serialize.
      if (this.automatic && this.queue.length < 30) this.queue.push(job);
      return;
    }
    this.stop(); this.volume = settings.volume;
    void this.run(job);
  }
  private async run(job: Job) {
    const controller = new AbortController();
    this.controller = controller;
    this.automatic = job.automatic;
    const id = job.candidate.id;
    try {
      for (const chunk of speechChunks(spokenText(job.candidate.text, job.settings.skipCode), job.settings.engine === "system" ? 300 : 3000)) {
        if (controller.signal.aborted) return;
        this.publish({ id, phase: "loading" });
        const part = await this.output(chunk, { ...job.settings, volume: this.volume }, job.key, controller.signal);
        if (controller.signal.aborted) { part.stop(); return; }
        this.part = part;
        part.setVolume(this.volume);
        this.publish({ id, phase: "playing" });
        await part.done;
        if (controller.signal.aborted) return;
        this.part = null;
      }
      if (this.controller === controller) {
        this.controller = null;
        this.publish({ id: null, phase: "idle" });
        const next = this.queue.shift(); if (next) void this.run(next);
      }
    } catch (error) {
      if (this.controller !== controller) return;
      this.part?.stop(); this.part = null;
      this.controller = null; this.queue = [];
      this.publish({ id, phase: "error", error: error instanceof Error ? error.message : String(error) });
    }
  }
  toggle = async () => {
    const part = this.part;
    if (!part) return;
    const before = this.state;
    if (before.phase === "playing") { part.pause(); this.publish({ ...before, phase: "paused" }); }
    else if (before.phase === "paused") {
      try { await part.resume(); if (this.part === part) this.publish({ ...before, phase: "playing" }); }
      catch { if (this.part === part) { this.stop(); this.publish({ id: before.id, phase: "error", error: "Could not resume audio." }); } }
    }
  };
}
