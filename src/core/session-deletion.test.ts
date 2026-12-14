import { describe, expect, it, vi } from "vitest";
import { deleteIdleSession } from "./session-deletion";

const target = { path: "C:/pi/old.jsonl", id: "old" };
const old = { sessionFile: "c:\\PI\\OLD.jsonl", sessionId: "old", isStreaming: false };
const fresh = { sessionFile: "C:/pi/new.jsonl", sessionId: "new", isStreaming: false };
function setup(states: unknown[], created = true) {
  const getState = vi.fn(async () => states.shift());
  const createFreshSession = vi.fn(async () => created);
  const remove = vi.fn(async (_activePath: string | null) => {});
  return { getState, createFreshSession, remove };
}

describe("idle session deletion", () => {
  it("switches to a new session before deleting the current one", async () => {
    const ops = setup([old, fresh]);
    expect(await deleteIdleSession(target, ops)).toBe(true);
    expect(ops.createFreshSession).toHaveBeenCalledOnce();
    expect(ops.remove).toHaveBeenCalledWith(fresh.sessionFile);
    expect(ops.createFreshSession.mock.invocationCallOrder[0]).toBeLessThan(ops.remove.mock.invocationCallOrder[0]);
    expect(ops.getState).toHaveBeenCalledTimes(2);
  });
  it("deletes inactive sessions without switching", async () => {
    const ops = setup([fresh]);
    expect(await deleteIdleSession(target, ops)).toBe(true);
    expect(ops.createFreshSession).not.toHaveBeenCalled();
    expect(ops.remove).toHaveBeenCalledWith(fresh.sessionFile);
  });
  it("leaves the original session intact if Pi cancels the switch", async () => {
    const ops = setup([old], false);
    expect(await deleteIdleSession(target, ops)).toBe(false);
    expect(ops.remove).not.toHaveBeenCalled();
  });
  it.each([old, {...fresh, sessionId: "old"}, {...fresh, isCompacting: true}, {...fresh, pendingMessageCount: 1}, undefined])("refuses unsafe post-switch state %j", async state => {
    const ops = setup([old, state]);
    await expect(deleteIdleSession(target, ops)).rejects.toThrow();
    expect(ops.remove).not.toHaveBeenCalled();
  });
  it("never switches or deletes while busy", async () => {
    const ops = setup([{...old, isStreaming: true}]);
    await expect(deleteIdleSession(target, ops)).rejects.toThrow();
    expect(ops.createFreshSession).not.toHaveBeenCalled();
    expect(ops.remove).not.toHaveBeenCalled();
  });
  it("does not delete when switching or synchronizing fails", async () => {
    const ops = setup([old, fresh]);
    ops.createFreshSession.mockRejectedValueOnce(new Error("sync failed"));
    await expect(deleteIdleSession(target, ops)).rejects.toThrow("sync failed");
    expect(ops.remove).not.toHaveBeenCalled();
  });
});
