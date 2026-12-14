import { describe, expect, it } from "vitest";
import { hasSystemPromptCommand, parseSystemPromptReply, SystemPromptRequests } from "./pi-system-prompt";

const reply = (id: string, prompt: string) => ({ method: "setStatus", statusKey: `mf-system-prompt:${id}`, statusText: JSON.stringify({ prompt }) });
describe("system prompt inspection", () => {
  it("only invokes a discovered bundled extension command", () => {
    expect(hasSystemPromptCommand([])).toBe(false);
    expect(hasSystemPromptCommand([{name:"mf-system-prompt", source:"prompt"}])).toBe(false);
    expect(hasSystemPromptCommand([{name:"mf-system-prompt", source:"extension", sourceInfo:{path:"C:/tmp/other.js"}}])).toBe(false);
    expect(hasSystemPromptCommand([{name:"mf-system-prompt", source:"extension", sourceInfo:{path:"C:\\Temp\\molten-forge-pi\\molten-forge-diff-extension-2.1.1.js"}}])).toBe(true);
  });
  it("preserves exact prompt content including empty strings and line breaks", () => {
    for (const prompt of ["", "hello\n\n世界\r\n"]) expect(parseSystemPromptReply(JSON.stringify({prompt}))).toEqual({prompt});
    expect(parseSystemPromptReply("invalid")).toHaveProperty("error");
  });
  it("correlates the event arriving before the RPC acknowledgement", async () => {
    const requests = new SystemPromptRequests();
    const text = await requests.request("id1", async message => {
      expect(message).toBe("/mf-system-prompt id1");
      expect(requests.capture(reply("unrelated", "wrong"))).toBe(true);
      expect(requests.capture(reply("id1", "actual"))).toBe(true);
      return {success:true, data:{disposition:"handled"}};
    });
    expect(text).toBe("actual");
    expect(requests.capture({method:"setStatus",statusKey:"custom",statusText:"normal"})).toBe(false);
  });
  it("waits for the event arriving after acknowledgement", async () => {
    const requests = new SystemPromptRequests();
    const promise = requests.request("id2", async () => ({success:true, data:{disposition:"handled"}}));
    await Promise.resolve();
    requests.capture(reply("id2", "late"));
    expect(await promise).toBe("late");
  });
  it("rejects unsupported responses, missing replies and disconnects", async () => {
    const requests = new SystemPromptRequests();
    await expect(requests.request("id3", async () => ({success:false,error:"missing command"}))).rejects.toThrow("missing command");
    await expect(requests.request("id4", async () => ({success:true,data:{disposition:"started"}}))).rejects.toThrow("did not handle");
    await expect(requests.request("id5", async () => ({success:true}), 1)).rejects.toThrow("Timed out");
    const pending = requests.request("id6", async () => ({success:true}));
    requests.cancelAll();
    await expect(pending).rejects.toThrow("disconnected");
  });
});
