import { describe, it, expect } from "vitest";
import { buildSessionForest, sessionBranchNavigation } from "./session-tree";
describe("Pi session hierarchy", () => {
  it("sorts by descendant activity, supports deep forks and promotes orphans", () => {
    const forest = buildSessionForest([
      {path:"a", modifiedAt:1}, {path:"b", parentSessionPath:"a", modifiedAt:2},
      {path:"c", parentSessionPath:"b", modifiedAt:3}, {path:"d", parentSessionPath:"c", modifiedAt:9},
      {path:"other", modifiedAt:8}, {path:"orphan", parentSessionPath:"missing", modifiedAt:7},
    ]);
    expect(forest.map(n => n.session.path)).toEqual(["a","other","orphan"]);
    expect(forest[0].children[0].children[0].children[0].session.path).toBe("d");
  });
  it("handles Windows path case/separators and cycles", () => {
    expect(buildSessionForest([{path:"C:\\a.jsonl"},{path:"C:\\b.jsonl",parentSessionPath:"c:/A.jsonl"}])[0].children).toHaveLength(1);
    expect(buildSessionForest([{path:"a",parentSessionPath:"b"},{path:"b",parentSessionPath:"a"}])).toHaveLength(2);
  });
});
describe("Pi message branches", () => {
  it("uses native leaf IDs, including alternatives reached by replaying a prompt", () => {
    const entries = [
      {id:"u",parentId:null,type:"message",message:{role:"user"}},
      {id:"a",parentId:"u",type:"message",message:{role:"assistant",content:[]}},
      {id:"u2",parentId:null,type:"message",message:{role:"user"}},
      {id:"b",parentId:"u2",type:"message",message:{role:"assistant",content:[]}},
      {id:"pending",parentId:"u",type:"message",message:{role:"assistant",content:[{type:"toolCall",id:"tool"}]}},
    ];
    expect(sessionBranchNavigation(entries,"b")).toEqual({targets:["a","b"],index:1});
    expect(sessionBranchNavigation(entries,"a")).toEqual({targets:["a","b"],index:0});
    expect(sessionBranchNavigation(entries,"missing")?.index).toBe(-1);
    expect(sessionBranchNavigation(entries,null)).toEqual({targets:["a","b"],index:-1});
    expect(sessionBranchNavigation([...entries, {id:"name",parentId:"a",type:"session_info"}],"b")).toEqual({targets:["name","b"],index:1});
  });
});
