import { describe, expect, it } from "vitest";
import { ExtensionPromptQueue, extensionOptionDisplay, parseExtensionPrompt } from "./extension-prompts";

const select = (id: string, title = "Question") => parseExtensionPrompt({ id, method: "select", title, options: ["First", "\u001b[32mType something.\u001b[0m"] })!;
const input = (id: string, title = "Type your answer") => parseExtensionPrompt({ id, method: "input", title, placeholder: "Your answer" })!;
const end = (kind: string, title: string) => ({ kind, title });

describe("extension UI request lifecycle", () => {
  it("keeps the follow-up input when Pi sends it before the previous native write completes", () => {
    const queue = new ExtensionPromptQueue();
    const first = select("a");
    const next = input("b");
    queue.add(first);
    const sending = queue.beginReply("a")!;
    queue.add(next);
    queue.finishReply(sending, true);
    expect(queue.current).toBe(next);
    queue.end(end("select", "Question"));
    expect(queue.current).toBe(next);
  });
  it("keeps the next same-title question when an old lifecycle end arrives", () => {
    const queue = new ExtensionPromptQueue();
    queue.add(select("a"));
    const sending = queue.beginReply("a")!;
    const next = select("b");
    queue.add(next);
    queue.end(end("select", "Question"));
    queue.finishReply(sending, true);
    expect(queue.current).toBe(next);
  });
  it("clears only the matching unanswered prompt on timeout or cancellation", () => {
    const queue = new ExtensionPromptQueue();
    queue.add(select("a"));
    queue.end(end("custom", "Question"));
    expect(queue.current?.id).toBe("a");
    queue.end(end("select", "Question"));
    expect(queue.current).toBeNull();
  });
  it("preserves an unanswered prompt after a failed native write and blocks duplicate replies", () => {
    const queue = new ExtensionPromptQueue();
    queue.add(select("a"));
    const sending = queue.beginReply("a")!;
    expect(queue.beginReply("a")).toBeNull();
    expect(queue.ids).toEqual([]);
    queue.finishReply(sending, false);
    expect(queue.current?.sending).toBe(false);
    expect(queue.ids).toEqual(["a"]);
  });
  it("keeps parallel requests and preserves original option values", () => {
    const queue = new ExtensionPromptQueue();
    const first = select("a");
    queue.add(first);
    queue.add(input("b"));
    expect(queue.add(first)).toBe(false);
    expect(queue.current?.options?.[1]).toBe("\u001b[32mType something.\u001b[0m");
    expect(queue.ids).toEqual(["a", "b"]);
    queue.finishReply(queue.beginReply("b")!, true);
    expect(queue.current).toBe(first);
  });
  it("expires requests using Pi's supplied timeout", () => {
    const queue = new ExtensionPromptQueue();
    queue.add(parseExtensionPrompt({ id: "a", method: "confirm", title: "Continue?", timeout: 100 }, 500)!);
    queue.expire(599);
    expect(queue.current?.id).toBe("a");
    queue.expire(600);
    expect(queue.current).toBeNull();
  });
  it("does not let a delayed end for an expired question erase a newer same-title question", () => {
    const queue = new ExtensionPromptQueue();
    queue.add(parseExtensionPrompt({ id: "a", method: "select", title: "Question", options: ["Yes"], timeout: 100 }, 500)!);
    queue.expire(600);
    const next = select("b");
    queue.add(next);
    queue.end(end("select", "Question"));
    expect(queue.current).toBe(next);
  });
  it("ignores a delayed native write after process reset", () => {
    const queue = new ExtensionPromptQueue();
    queue.add(select("a"));
    const sending = queue.beginReply("a")!;
    queue.clear();
    const next = select("b");
    queue.add(next);
    queue.finishReply(sending, false);
    expect(queue.current).toBe(next);
  });
  it("accepts only standard blocking request methods and valid options", () => {
    expect(parseExtensionPrompt({ id: "a", method: "notify" })).toBeNull();
    expect(parseExtensionPrompt({ id: "a", method: "select", options: [42] })).toBeNull();
    expect(parseExtensionPrompt({ method: "input" })).toBeNull();
    expect(parseExtensionPrompt({ id: "a", method: "editor", prefill: "Draft" })?.prefill).toBe("Draft");
  });
});


describe("extension option presentation", () => {
  it("splits a conventional description without changing the RPC value", () => {
    const option = "\u001b[32m1. Python\u001b[0m — Data science — automation";
    const prompt = parseExtensionPrompt({ id: "a", method: "select", options: [option] })!;
    expect(extensionOptionDisplay(prompt.options![0])).toEqual({ label: "1. Python", description: "Data science — automation" });
    expect(prompt.options![0]).toBe(option);
  });
  it("preserves plain, multiline and ambiguous options", () => {
    for (const label of ["Type something.", "foo-bar", "first\nsecond", " — empty label", "Label — "]) {
      expect(extensionOptionDisplay(label)).toEqual({ label });
    }
  });
});
