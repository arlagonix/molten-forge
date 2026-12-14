import { describe, expect, it } from "vitest";
import { buildTranscriptTurns, withAgentRunDuration, turnResponseDurationMs, type TranscriptItem } from "./chat-logic";
import { completedWorkDisclosure, isLiveActivityTurn, lastTurnIndexByRun } from "./timeline-detail";
import { historyRecordsFromSessionEntries } from "./session-history";
import { historyAssistantErrorMessage } from "./pi-assistant-errors";
const item = (id: string, kind: TranscriptItem["kind"], runId?: string | null): TranscriptItem => ({id,kind,text:id,runId});
const event = (id: string, runId?: string | null): TranscriptItem => ({...item(id,"system",runId),extensionMessage:true});
const ids = (turns: ReturnType<typeof buildTranscriptTurns>) => turns.map(t => [...t.userItems,...t.agentItems].map(i=>i.id));
describe("Pi lifecycle grouping", () => {
  it("splits separate runs without another user prompt, preserving the first turn key and answer", () => {
    const first = [item("user","user"),item("tool","tool","r1"),item("answer","assistant","r1")];
    const before = buildTranscriptTurns(first);
    const after = buildTranscriptTurns([...first,event("completion",null),item("thinking","thinking","r2"),item("answer2","assistant","r2")]);
    expect(ids(after)).toEqual([["user","tool","answer"],["completion"],["thinking","answer2"]]);
    expect(after[0].key).toBe(before[0].key);
    expect(after[1].independentEvent).toBe(true);
    expect(after.map(t=>isLiveActivityTurn(t,"r2",true))).toEqual([false,false,true]);
    expect(completedWorkDisclosure(after[0].agentItems,"compact",false)?.visible[0].id).toBe("answer");
  });
  it("handles extension-triggered agent_start before the triggering custom message", () => {
    const turns=buildTranscriptTurns([item("a","assistant","r1"),event("trigger","r2"),item("b","thinking","r2"),item("c","assistant","r2")]);
    expect(ids(turns)).toEqual([["a"],["trigger","b","c"]]);
    expect(turns[1].runId).toBe("r2");
    expect(turns[1].independentEvent).toBeUndefined();
  });
  it("keeps in-run events chronological and never folds them into prior work", () => {
    const turns=buildTranscriptTurns([item("u","user"),item("tool","tool","r1"),event("e","r1"),item("answer","assistant","r1")]);
    expect(ids(turns)).toEqual([["u","tool","e","answer"]]);
    expect(completedWorkDisclosure(turns[0].agentItems,"compact",false)?.visible.map(i=>i.id)).toEqual(["answer"]);
  });
  it("keeps multiple idle events independent without opening an agent group", () => {
    const turns=buildTranscriptTurns([item("a","assistant","r1"),event("one",null),event("two",null)]);
    expect(ids(turns)).toEqual([["a"],["one"],["two"]]);
    expect(turns.map(t=>isLiveActivityTurn(t,null,false))).toEqual([false,false,false]);
  });
  it("only the current run is live during Steer, and only its final segment owns the run duration", () => {
    const turns=buildTranscriptTurns([item("u","user"),item("old","assistant","old"),item("u2","user"),item("t","tool","run"),item("steer","user"),item("a","assistant","run")]);
    expect(turns.map(t=>isLiveActivityTurn(t,"run",true))).toEqual([false,true,true]);
    expect(lastTurnIndexByRun(turns).get("run")).toBe(2);
    expect(isLiveActivityTurn(turns[0],null,true)).toBe(false);
  });
  it("does not merge adjacent runs without an event, or attach an empty run's duration to an old answer", () => {
    const a=item("a","assistant","r1"), b=item("b","assistant","r2");
    const items=[a,b];
    expect(ids(buildTranscriptTurns(items))).toEqual([["a"],["b"]]);
    expect(withAgentRunDuration(items,"missing",100)).toBe(items);
    const patched=withAgentRunDuration(withAgentRunDuration(items,"r1",1000),"r2",2000);
    expect(buildTranscriptTurns(patched).map(turnResponseDurationMs)).toEqual([1000,2000]);
  });
  it("uses a conservative legacy split after terminal prose and leaves tool-phase extension events in place", () => {
    const terminal={...item("a","assistant"),modelStopReason:"stop"};
    expect(ids(buildTranscriptTurns([terminal,event("idle"),item("b","assistant")]))).toEqual([["a"],["idle"],["b"]]);
    expect(ids(buildTranscriptTurns([item("t","tool"),event("during"),item("a","assistant")]))).toEqual([["t","during","a"]]);
  });
  it("restores markers only on the active branch, does not expose arbitrary custom state, and preserves errors from prior runs", () => {
    const marker=(id:string,parentId:string|null,phase:string,run:string)=>({id,parentId,type:"custom",customType:"molten-forge.agent-run.v1",data:{phase,id:run,timestamp:123}});
    const records=historyRecordsFromSessionEntries([
      marker("start",null,"start","r1"),
      {type:"message",id:"err",parentId:"start",message:{role:"assistant",stopReason:"error",errorMessage:"failed"}},
      marker("end","err","settled","r1"),
      marker("abandoned","err","start","wrong"),
      {type:"custom",id:"private",parentId:"end",customType:"other",data:{secret:"private"}},
      marker("next","private","start","r2"),
      {type:"message",id:"done",parentId:"next",message:{role:"assistant",stopReason:"stop",content:"done"}},
    ],"done") as Record<string,unknown>[];
    expect(records.map(r=>r.role)).toEqual(["__moltenForgeAgentRun","assistant","__moltenForgeAgentRun","__moltenForgeAgentRun","assistant"]);
    expect(records.filter(r=>r.role==="__moltenForgeAgentRun").map(r=>r.id)).toEqual(["r1","r1","r2"]);
    expect(historyAssistantErrorMessage(records,1)).toBe("failed");
  });
});
