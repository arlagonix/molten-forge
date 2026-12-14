import { describe, expect, it } from "vitest";
import { isCompletionForeground, requestBackgroundCompletionAttention, shouldNotifyForSettledRun, shouldPlayCompletionSound } from "./response-notifications";

const baseline = { enabled: true, started: true, interrupted: false, providerAborted: false, focused: false };

describe("background completion notifications", () => {
  it("notifies for an enabled completed background run", () => {
    expect(shouldNotifyForSettledRun(baseline)).toBe(true);
  });
  for (const [name, field] of [
    ["disabled", "enabled"], ["no run", "started"],
  ] as const) {
    it(`does not notify for ${name}`, () => {
      expect(shouldNotifyForSettledRun({ ...baseline, [field]: false })).toBe(false);
    });
  }
  for (const field of ["focused", "interrupted", "providerAborted"] as const) {
    it(`does not notify when ${field}`, () => {
      expect(shouldNotifyForSettledRun({ ...baseline, [field]: true })).toBe(false);
    });
  }
});


describe("background completion sound eligibility", () => {
  it("plays when an enabled Pi run settles while Molten Forge is unfocused", () => {
    expect(shouldPlayCompletionSound(baseline)).toBe(true);
  });

  it("is independent of the desktop toast preference", () => {
    expect(shouldPlayCompletionSound({ ...baseline, enabled: false })).toBe(false);
    expect(shouldNotifyForSettledRun({ ...baseline, enabled: true })).toBe(true);
    expect(shouldPlayCompletionSound({ ...baseline, enabled: true })).toBe(true);
    expect(shouldNotifyForSettledRun({ ...baseline, enabled: false })).toBe(false);
  });

  it.each([
    ["sound disabled", { enabled: false }],
    ["no agent start", { started: false }],
    ["window focused", { focused: true }],
    ["interrupted", { interrupted: true }],
    ["provider aborted", { providerAborted: true }],
  ])("stays silent when %s", (_reason, overrides) => {
    expect(shouldPlayCompletionSound({ ...baseline, ...overrides })).toBe(false);
  });
});


describe("foreground detection for completion alerts", () => {
  it.each([[true, false], [false, true], [true, true], [false, false]])(
    "native focus %s, WebView focus %s", async (native, webview) => {
      const focused = await isCompletionForeground(async () => native, () => webview);
      expect(focused).toBe(native || webview);
      expect(shouldPlayCompletionSound({ ...baseline, focused })).toBe(!native && !webview);
      expect(shouldNotifyForSettledRun({ ...baseline, focused })).toBe(!native && !webview);
    },
  );

  it("suppresses alerts when focus returns during the native query", async () => {
    let webview = false;
    const focused = await isCompletionForeground(async () => {
      webview = true;
      return false;
    }, () => webview);
    expect(focused).toBe(true);
  });

  it("does not alert if native focus is unavailable", async () => {
    await expect(isCompletionForeground(async () => { throw new Error("unavailable"); }, () => false)).rejects.toThrow("unavailable");
  });
});


describe("taskbar completion attention", () => {
  it("requests native attention only for completed, unfocused, idle work", async () => {
    for (const [eligible, foreground, idle, expected] of [
      [true, false, true, true], [false, false, true, false],
      [true, true, true, false], [true, false, false, false],
    ] as const) {
      let requests = 0;
      const result = await requestBackgroundCompletionAttention(eligible, async () => foreground, () => idle, async () => { requests++; });
      expect(result).toBe(expected);
      expect(requests).toBe(Number(expected));
    }
  });
  it("ignores a completion if another run starts during focus detection", async () => {
    let idle = true;
    const result = await requestBackgroundCompletionAttention(true, async () => { idle = false; return false; }, () => idle, async () => { throw new Error("unexpected attention"); });
    expect(result).toBe(false);
  });
});
