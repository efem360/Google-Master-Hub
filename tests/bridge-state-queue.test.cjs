const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('src/bridge.js','utf8');
const flush=()=>new Promise(r=>setImmediate(r));
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject};}
function fixture(respond){
 const messages=[];
 const api={runtime:{sendMessage:async message=>{
   const snapshot=JSON.parse(JSON.stringify(message));
   messages.push(snapshot);
   return respond(snapshot,messages.length);
 }}};
 const context={chrome:api,URL};vm.createContext(context);
 vm.runInContext(source+'\nglobalThis.bridge=GMH;',context);
 return {bridge:context.bridge,messages};
}
test('queued tab state captures nested data at invocation and writes in order',async()=>{
 const first=deferred();
 const started=deferred();
 const f=fixture((m,index)=>{if(index===1){started.resolve();return first.promise;}return {ok:true};});
 const mutable={q:'one',history:[{label:'first'}],filters:['pws=0']};
 const a=f.bridge.saveState(mutable);
 await started.promise;
 mutable.q='two';mutable.history[0].label='second';
 const b=f.bridge.saveState(mutable);
 mutable.q='three';mutable.history[0].label='third';mutable.filters.push('tbs=li:1');
 const c=f.bridge.saveState(mutable);
 mutable.q='after enqueue';mutable.history[0].label='uncommitted';mutable.filters.length=0;
 await flush();
 const beforeRelease=f.messages.slice();
 first.resolve({ok:true});
 await Promise.all([a,b,c]);
 assert.equal(beforeRelease.length,1,'later state must wait for the first acknowledged send');
 assert.deepEqual(f.messages,[
  {type:'GMH_STATE',state:{q:'one',history:[{label:'first'}],filters:['pws=0']}},
  {type:'GMH_STATE',state:{q:'two',history:[{label:'second'}],filters:['pws=0']}},
  {type:'GMH_STATE',state:{q:'three',history:[{label:'third'}],filters:['pws=0','tbs=li:1']}}
 ]);
});
test('a rejected runtime state send does not prevent a subsequent state save',async()=>{
 const f=fixture((m,index)=>{if(index===1)throw Error('synthetic disconnect');return {ok:true};});
 await Promise.all([f.bridge.saveState({q:'first'}),f.bridge.saveState({q:'second'})]);
 assert.deepEqual(f.messages.map(m=>m.state.q),['first','second']);
 await f.bridge.saveState({q:'third'});
 assert.equal(f.messages.at(-1).state.q,'third');
});
test('initialization imports acknowledged preferences and returns the state without mutation or network',async()=>{
 const payload={ok:true,preferences:{goai_ui_language:'en',goai_ui_pack_en:'{"test":"fixture"}'},state:{q:'stored',history:[{label:'fixture'}]}};
 const f=fixture(()=>payload);
 assert.deepEqual(JSON.parse(JSON.stringify(await f.bridge.initialize())),payload);
 assert.equal(f.bridge.getPreference('goai_ui_language','tr'),'en');
 assert.equal(f.bridge.getPreference('goai_ui_pack_en',''),'{"test":"fixture"}');
 assert.equal(f.bridge.getPreference('missing','fallback'),'fallback');
 assert.deepEqual(f.messages,[{type:'GMH_INIT'}]);
});
test('failed or denied initialization returns null and does not import unacknowledged preferences',async()=>{
 for(const respond of [()=>{throw Error('synthetic disconnect');},()=>({ok:false,preferences:{goai_ui_language:'en'}}),()=>undefined]){
  const f=fixture(respond);
  assert.equal(await f.bridge.initialize(),null);
  assert.equal(f.bridge.getPreference('goai_ui_language','tr'),'tr');
  assert.deepEqual(f.messages,[{type:'GMH_INIT'}]);
 }
});
