const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('src/background.js','utf8');
const PREF='gmh.preferences';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function deferred(){let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};}

// Isolate storage snapshots exactly as serialized browser storage does: two reads
// never share a mutable object. A blocked first set models an async storage write.
function fixture({failFirst=false}={}){
 const storage={[PREF]:{goai_ui_language:'tr'}},session={},events=[];
 const started=deferred(),release=deferred();let writes=0,listener;
 const local={
  get:async key=>{events.push('get');return {[key]:structuredClone(storage[key])};},
  set:async values=>{
   const id=++writes;
   events.push('set:'+id);
   if(id===1){started.resolve();await release.promise;if(failFirst)throw Error('simulated storage write failure');}
   Object.assign(storage,structuredClone(values));
  }
 };
 const sessionApi={get:async k=>({[k]:structuredClone(session[k])}),set:async o=>Object.assign(session,structuredClone(o)),remove:async k=>delete session[k]};
 const api={runtime:{id:'gmh-test',onMessage:{addListener:f=>listener=f}},storage:{local,session:sessionApi},tabs:{onRemoved:{addListener:()=>{}},sendMessage:async()=>{}},action:{onClicked:{addListener:()=>{}}}};
 const context={chrome:api,URL,AbortController,setTimeout,clearTimeout,fetch:async()=>{throw Error('unexpected network')}};
 vm.createContext(context);vm.runInContext(source,context);
 const call=(message,tab=7)=>new Promise(resolve=>listener(message,{id:'gmh-test',url:'https://www.google.com/',tab:{id:tab},frameId:0},resolve));
 const pref=(key,value,tab)=>call({type:'GMH_PREF',key,value},tab);
 return {pref,call,events,started,release,storage};
}
test('concurrent global language and package preferences from independent tabs keep both values',async()=>{
 const f=fixture();
 const first=f.pref('goai_ui_language','en',7);
 await f.started.promise;
 const second=f.pref('goai_ui_pack_en','{"fixture":"translation"}',8);
 await flush();
 const eventsBeforeRelease=f.events.slice();
 f.release.resolve();
 const results=await Promise.all([first,second]);
 assert.deepEqual(eventsBeforeRelease,['get','set:1'],'second write must wait for acknowledged first storage mutation');
 assert.ok(results.every(r=>r.ok));
 const saved=(await f.call({type:'GMH_INIT'},9)).preferences;
 assert.equal(saved.goai_ui_language,'en');
 assert.equal(saved.goai_ui_pack_en,'{"fixture":"translation"}');
});
test('concurrent preference changes to the same key persist in request order',async()=>{
 const f=fixture();
 const first=f.pref('goai_ui_language','en',7);
 await f.started.promise;
 const second=f.pref('goai_ui_language','de',8);
 await flush();
 f.release.resolve();
 assert.ok((await Promise.all([first,second])).every(r=>r.ok));
 assert.equal((await f.call({type:'GMH_INIT'},9)).preferences.goai_ui_language,'de');
});
test('a failed preference write does not poison the queue or overwrite stored value',async()=>{
 const f=fixture({failFirst:true});
 const first=f.pref('goai_ui_language','en',7);
 await f.started.promise;
 const second=f.pref('goai_ui_pack_de','{"fixture":"translation"}',8);
 await flush();
 f.release.resolve();
 const [failed,success]=await Promise.all([first,second]);
 assert.equal(failed.ok,false);assert.equal(failed.error,'internal-error');assert.equal(success.ok,true);
 const saved=(await f.call({type:'GMH_INIT'},9)).preferences;
 assert.equal(saved.goai_ui_language,'tr');
 assert.equal(saved.goai_ui_pack_de,'{"fixture":"translation"}');
 assert.equal((await f.pref('goai_ui_language','de',9)).ok,true);
 assert.equal((await f.call({type:'GMH_INIT'},7)).preferences.goai_ui_language,'de');
});
