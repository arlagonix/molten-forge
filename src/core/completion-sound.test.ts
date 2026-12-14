import { describe, expect, it, vi } from "vitest";
import { playCompletionSound } from "./completion-sound";

describe("completion sound playback", () => {
  it("uses a successful OS alert without playing a second browser tone", async () => {
    const native = vi.fn(async () => true);
    const fallback = vi.fn(async () => {});
    await expect(playCompletionSound(native, fallback)).resolves.toBe("native");
    expect(native).toHaveBeenCalledOnce();
    expect(fallback).not.toHaveBeenCalled();
  });

  it("falls back when there is no native alert backend", async () => {
    const fallback = vi.fn(async () => {});
    await expect(playCompletionSound(async () => false, fallback)).resolves.toBe("fallback");
    expect(fallback).toHaveBeenCalledOnce();
  });

  it("falls back when the native invoke rejects", async () => {
    const fallback = vi.fn(async () => {});
    await expect(playCompletionSound(async () => { throw new Error("no native audio"); }, fallback)).resolves.toBe("fallback");
    expect(fallback).toHaveBeenCalledOnce();
  });

  it("propagates failures when both playback methods fail", async () => {
    await expect(playCompletionSound(async () => false, async () => { throw new Error("no audio"); }))
      .rejects.toThrow("no audio");
  });
});
