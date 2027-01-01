const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync('src/background.js','utf8');
const endpoint='https://www.piyasadoviz.com/eklenti/veri.json';
function fixture(fetcher){
 const timers=new Map(), requests=[], cleared=[];let listener, sequence=0;
 const api={runtime:{id:'controlled',onMessage:{addListener(fn){listener=fn;}}},tabs:{onRemoved:{addListener(){}},sendMessage:async()=>{}},action:{onClicked:{addListener(){}}}};
 const context={chrome:api,URL,AbortController,
  setTimeout(fn,delay){const id=++sequence;timers.set(id,{fn,delay});return id;},
  clearTimeout(id){cleared.push(id);timers.delete(id);},
  fetch(url,options){requests.push({url,options});return fetcher(url,options);}};
 vm.runInNewContext(source,context);
 const call=(timeout)=>new Promise(resolve=>listener({type:'GMH_REMOTE',url:endpoint,timeout},{id:'controlled',tab:{id:1},frameId:0,url:'https://www.google.com/'},resolve));
 return {call,timers,requests,cleared,expire(){const [entry]=timers.values();assert.ok(entry);entry.fn();}};
}
test('remote network rejection returns explicit error and releases timer',async()=>{
 const f=fixture(async()=>{throw new Error('synthetic offline');});
 const result=await f.call(5000);
 assert.equal(result.ok,false);assert.equal(result.error,'network-error');
 assert.equal(f.requests.length,1);assert.equal(f.timers.size,0);assert.equal(f.cleared.length,1);
});
test('remote deadline aborts pending synthetic fetch and reports timeout',async()=>{
 for(const [timeout,expected] of [[1,1000],[50000,30000],[undefined,15000]]){
  const f=fixture((_url,{signal})=>new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(new Error('synthetic abort')),{once:true})));
  const pending=f.call(timeout);
  assert.equal([...f.timers.values()][0].delay,expected);
  f.expire();const result=await pending;
  assert.equal(result.ok,false);assert.equal(result.error,'timeout');assert.equal(f.requests[0].options.signal.aborted,true);
  assert.equal(f.timers.size,0);assert.equal(f.cleared.length,1);
 }
});
test('remote deadline also covers response-body reading',async()=>{
 let reading;const bodyStarted=new Promise(resolve=>{reading=resolve;});
 const f=fixture(async(_url,{signal})=>({status:200,text:()=>new Promise((_resolve,reject)=>{signal.addEventListener('abort',()=>reject(new Error('synthetic body abort')),{once:true});reading();})}));
 const pending=f.call(2000);await bodyStarted;f.expire();const result=await pending;
 assert.equal(result.error,'timeout');assert.equal(f.timers.size,0);
});
test('bounded response is returned, oversized synthetic response is rejected',async()=>{
 for(const size of [2000000,2000001]){
  const f=fixture(async()=>({status:200,text:async()=> 'x'.repeat(size)}));
  const result=await f.call(3000);
  if(size===2000000){assert.equal(result.ok,true);assert.equal(result.response.responseText.length,size);assert.equal(result.response.status,200);}
  else{assert.equal(result.ok,false);assert.equal(result.error,'response-size');assert.equal(result.response,undefined);}
  assert.equal(f.requests.length,1);assert.equal(f.timers.size,0);
 }
});
