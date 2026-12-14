import { test } from 'node:test';
import assert from 'node:assert/strict';
import extension, { forkAtAssistantEntry, hasUnfinishedToolsAt } from '../src/pi/molten-forge-diff-extension.js';

const user = { type:'message', id:'user', message:{ role:'user', content:'Run tests' } };
const assistant = { type:'message', id:'assistant', message:{ role:'assistant', content:[{type:'text', text:'Started'}], stopReason:'stop' } };
const call = { type:'message', id:'call', message:{ role:'assistant', stopReason:'toolUse', content:[{ type:'toolCall', id:'c1' }, { type:'toolCall', id:'c2' }] } };
const result = id => ({ type:'message', id:`result-${id}`, message:{role:'toolResult',toolCallId:id} });
const event = { type:'custom_message', id:'event', display:true, customType:'example', content:'Done' };
async function invoke(branch, entry='event', options={}) {
  const forks=[], notices=[];
  await forkAtAssistantEntry(entry, { sessionManager:{getBranch:()=>branch}, ui:{notify:(...args)=>notices.push(args)}, isIdle:()=>true, fork:async(...args)=>forks.push(args), ...options });
  return {forks,notices};
}
test('native extension fork reuses existing command and includes the selected event', async()=>{
  const commands=new Map();
  extension({on:()=>{}, registerCommand:(name,cmd)=>commands.set(name,cmd)});
  assert.equal(commands.get('mf-fork-at').handler,forkAtAssistantEntry);
  assert.deepEqual(await invoke([user,assistant,event]),{forks:[['event',{position:'at'}]],notices:[]});
  assert.deepEqual(await invoke([user,assistant,event],'assistant'),{forks:[['assistant',{position:'at'}]],notices:[]});
});
test('fork rejects hidden, missing, malformed and non-message entries',async()=>{
  for(const [branch,id] of [[[user,{...event,display:false}],'event'],[[user,event],'missing'],[[user,event],'event injected'],[[user,event],'user'],[[user,{...event,type:'custom'}],'event']]){
    const {forks,notices}=await invoke(branch,id);assert.equal(forks.length,0);assert.equal(notices.length,1);
  }
});
test('fork rejects pending calls at the selected event even if they finished later',async()=>{
  const branch=[user,call,result('c1'),event,result('c2'),assistant];
  assert.equal(hasUnfinishedToolsAt(branch,'event'),true);
  const {forks,notices}=await invoke(branch);assert.equal(forks.length,0);assert.equal(notices.length,1);
  assert.equal(hasUnfinishedToolsAt(branch,'absent'),true);
});
test('fork allows an extension event after every parallel tool result',async()=>{
  const branch=[user,call,result('c1'),result('c2'),event];
  assert.equal(hasUnfinishedToolsAt(branch,'event'),false);
  assert.deepEqual(await invoke(branch),{forks:[['event',{position:'at'}]],notices:[]});
});
test('fork rejects a busy agent, unsupported native API and incomplete assistant',async()=>{
  for(const [id,options] of [['event',{isIdle:()=>false}],['event',{fork:undefined}],['call',{}]]){
    const {forks,notices}=await invoke([user,call,result('c1'),result('c2'),event],id,options);assert.equal(forks.length,0);assert.equal(notices.length,1);
  }
});
