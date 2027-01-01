const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const src=fs.readFileSync('src/panel.js','utf8');
const start=src.indexOf('let systemInfoPromise=null;');
const end=src.indexOf('\ninput.value=state.q;',start);
assert.ok(start>0&&end>start);
function fixture(){
 const calls=[],confirmations=[];
 let response='unavailable',allow=true,waiter=null;
 let elems=Object.fromEntries(['ip','browser','platform','screen','language','timezone'].map(k=>['#goai-'+k,{textContent:k==='ip'?'İsteğe bağlı':''}]));
 const sandbox={
   $:key=>elems[key]||null,detectBrowser:()=> 'fixture browser',detectPlatform:()=> 'fixture platform',
   screen:{width:100,height:200},navigator:{language:'tr'},Intl,
   confirm:()=>{confirmations.push(true);return allow;},
   GMH:{remote:async url=>{
     calls.push(url);
     if(waiter)await waiter;
     if(response==='unavailable')throw Error('network unavailable');
     return {status:200,responseText:JSON.stringify({ip:response})};
   }}
 };
 vm.createContext(sandbox);
 vm.runInContext(src.slice(start,end)+'\nglobalThis.load=loadSystemInfo; globalThis.pending=()=>systemInfoPromise;',sandbox);
 async function finish(){const p=sandbox.pending();if(p)await p;await Promise.resolve();await Promise.resolve();}
 return {calls,confirmations,sandbox,finish,show:()=>elems['#goai-ip'].textContent,
   response:s=>response=s,allow:s=>allow=s,wait:promise=>waiter=promise,
   rerender(){elems['#goai-ip']={textContent:'İsteğe bağlı'};sandbox.load(false);}};
}
test('passive panel render never requests public IP',async()=>{
 const f=fixture();f.sandbox.load(false);await f.finish();
 assert.equal(f.calls.length,0);assert.equal(f.confirmations.length,0);assert.equal(f.show(),'İsteğe bağlı');
});
test('failed lookup can be retried after explicit renewed consent',async()=>{
 const f=fixture();f.sandbox.load(true);await f.finish();
 assert.equal(f.calls.length,3);assert.equal(f.show(),'Gösterilemiyor');
 f.response('203.0.113.5');f.sandbox.load(true);await f.finish();
 assert.equal(f.calls.length,4);assert.equal(f.confirmations.length,2);assert.equal(f.show(),'203.0.113.5');
});
test('explicit refresh obtains the current IP rather than reusing a settled result',async()=>{
 const f=fixture();f.response('203.0.113.5');f.sandbox.load(true);await f.finish();
 f.response('203.0.113.6');f.sandbox.load(true);await f.finish();
 assert.equal(f.confirmations.length,2);assert.equal(f.calls.length,2);assert.equal(f.show(),'203.0.113.6');
});
test('declining renewed consent does not make a request or clear the last value',async()=>{
 const f=fixture();f.response('203.0.113.5');f.sandbox.load(true);await f.finish();
 f.allow(false);f.sandbox.load(true);await f.finish();
 assert.equal(f.confirmations.length,2);assert.equal(f.calls.length,1);assert.equal(f.show(),'203.0.113.5');
});
test('duplicate clicks while one lookup is pending do not send another request',async()=>{
 const f=fixture();f.response('203.0.113.5');let resolve;f.wait(new Promise(r=>resolve=r));
 f.sandbox.load(true);f.sandbox.load(true);f.rerender();
 assert.equal(f.confirmations.length,1);assert.equal(f.calls.length,1);
 resolve();await f.finish();assert.equal(f.show(),'203.0.113.5');
});
test('passive rerender after a result displays the cached value without transmitting',async()=>{
 const f=fixture();f.response('203.0.113.5');f.sandbox.load(true);await f.finish();f.rerender();await f.finish();
 assert.equal(f.show(),'203.0.113.5');assert.equal(f.calls.length,1);assert.equal(f.confirmations.length,1);
});
