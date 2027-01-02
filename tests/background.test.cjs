const {test}=require('node:test');const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync('src/background.js','utf8');
function fixture({firefox=false,permissions=[]}={}){
 const local={},session={},requests=[],listeners={},permissionChecks=[];
 const store=obj=>({get:async k=>({[k]:obj[k]}),set:async o=>Object.assign(obj,o),remove:async k=>delete obj[k]});
 const api={runtime:{id:'gmh-test',onMessage:{addListener:f=>listeners.message=f}},storage:{local:store(local),session:store(session)},tabs:{onRemoved:{addListener:f=>listeners.remove=f},sendMessage:async()=>{}},action:{onClicked:{addListener:()=>{}}}};
 const sandbox={chrome:api,URL,AbortController,setTimeout,clearTimeout,fetch:async(u,o)=>{requests.push({u,o});return {status:200,text:async()=>'{"ok":true}'};}};
 if(firefox){
  api.runtime.getBrowserInfo=async()=>({name:'Firefox',version:'140'});
  api.permissions={contains:async query=>{
   permissionChecks.push([...query.data_collection]);
   return query.data_collection.every(value=>permissions.includes(value));
  }};
  sandbox.browser=api;
 }
 vm.createContext(sandbox);vm.runInContext(src,sandbox);
 return {requests,local,session,listeners,permissionChecks,call:(m,s={id:'gmh-test',url:'https://www.google.com/',tab:{id:7},frameId:0})=>new Promise(r=>listeners.message(m,s,r))};
}
test('initialization does not use network',async()=>{const f=fixture();assert.equal((await f.call({type:'GMH_INIT'})).ok,true);assert.equal(f.requests.length,0)});
test('unknown sender and challenge denied',async()=>{const f=fixture();for(const url of ['https://evil.example/','https://www.google.com/sorry/','https://www.google.com/recaptcha/'])assert.equal((await f.call({type:'GMH_INIT'},{id:'gmh-test',url,tab:{id:7},frameId:0})).error,'sender-denied')});
test('subframe denied',async()=>{const f=fixture();assert.equal((await f.call({type:'GMH_INIT'},{id:'gmh-test',url:'https://www.google.com/',tab:{id:7},frameId:1})).error,'sender-denied')});
test('exact currency URL only',async()=>{const f=fixture();assert.ok((await f.call({type:'GMH_REMOTE',url:'https://www.piyasadoviz.com/eklenti/veri.json'})).ok);assert.equal((await f.call({type:'GMH_REMOTE',url:'https://www.piyasadoviz.com/eklenti/veri.json?history=secret'})).error,'endpoint-denied')});
test('cookie-free redirect-free remote',async()=>{const f=fixture();await f.call({type:'GMH_REMOTE',url:'https://api.ipify.org?format=json'});assert.equal(f.requests[0].o.credentials,'omit');assert.equal(f.requests[0].o.redirect,'error');assert.equal(f.requests[0].o.referrerPolicy,'no-referrer')});
test('translation parameter allowlist',async()=>{const f=fixture();const q='https://translate.googleapis.com/translate_a/single?client=gtx&sl=tr&tl=en&dt=t&q=fixture';assert.ok((await f.call({type:'GMH_REMOTE',url:q})).ok);for(const u of [q+'&history=s',q+'&q=again',q.replace('https:','http:'),q.replace('translate.googleapis.com','evil.example')])assert.equal((await f.call({type:'GMH_REMOTE',url:u})).error,'endpoint-denied')});
test('invalid IP URL denied',async()=>{const f=fixture();assert.equal((await f.call({type:'GMH_REMOTE',url:'https://ipwho.is/?q=history'})).error,'endpoint-denied')});
test('tab state persists and clears on closure',async()=>{const f=fixture();await f.call({type:'GMH_STATE',state:{q:'controlled',history:[]}});assert.equal((await f.call({type:'GMH_INIT'})).state.q,'controlled');await f.listeners.remove(7);assert.equal((await f.call({type:'GMH_INIT'})).state.q,undefined);assert.equal(Object.keys(f.local).length,0)});
test('preferences only approved keys and state not in local',async()=>{const f=fixture();assert.ok((await f.call({type:'GMH_PREF',key:'goai_ui_language',value:'tr'})).ok);assert.equal((await f.call({type:'GMH_PREF',key:'history',value:'secret'})).error,'invalid-preference');assert.equal((await f.call({type:'GMH_INIT'})).preferences.goai_ui_language,'tr')});
test('unknown message denied',async()=>{const f=fixture();assert.equal((await f.call({type:'ARBITRARY'})).error,'unknown-message')});

// Firefox's optional data collection grants must be checked independently,
// before an approved remote endpoint can perform any network request.
const translationFixture='https://translate.googleapis.com/translate_a/single?client=gtx&sl=tr&tl=en&dt=t&q=fixture';
const locationFixtures=['https://api.ipify.org?format=json','https://api64.ipify.org?format=json','https://ipwho.is/'];
test('Firefox denies ungranted optional remote data collection before fetch',async()=>{
 const f=fixture({firefox:true});
 for(const url of [translationFixture,...locationFixtures]){
  const result=await f.call({type:'GMH_REMOTE',url});
  assert.equal(result.ok,false);
  assert.match(result.error,/Enable optional permission/);
 }
 assert.equal(f.requests.length,0);
 assert.deepEqual(f.permissionChecks,[['websiteContent'],['locationInfo'],['locationInfo'],['locationInfo']]);
});
test('Firefox website-content permission does not authorize location lookups',async()=>{
 const f=fixture({firefox:true,permissions:['websiteContent']});
 assert.equal((await f.call({type:'GMH_REMOTE',url:translationFixture})).ok,true);
 for(const url of locationFixtures)assert.equal((await f.call({type:'GMH_REMOTE',url})).ok,false);
 assert.deepEqual(f.requests.map(r=>r.u),[translationFixture]);
});
test('Firefox location permission does not authorize translation',async()=>{
 const f=fixture({firefox:true,permissions:['locationInfo']});
 for(const url of locationFixtures)assert.equal((await f.call({type:'GMH_REMOTE',url})).ok,true);
 assert.equal((await f.call({type:'GMH_REMOTE',url:translationFixture})).ok,false);
 assert.deepEqual(f.requests.map(r=>r.u),locationFixtures);
 for(const request of f.requests){
  assert.equal(request.o.credentials,'omit');
  assert.equal(request.o.redirect,'error');
  assert.equal(request.o.referrerPolicy,'no-referrer');
 }
});

test('Firefox rechecks optional grants after revocation',async()=>{
 const permissions=['websiteContent','locationInfo'];
 const f=fixture({firefox:true,permissions});
 for(const url of [translationFixture,...locationFixtures])
  assert.equal((await f.call({type:'GMH_REMOTE',url})).ok,true);
 permissions.splice(0,permissions.length);
 for(const url of [translationFixture,...locationFixtures]){
  const result=await f.call({type:'GMH_REMOTE',url});
  assert.equal(result.ok,false);
  assert.match(result.error,/Enable optional permission/);
 }
 assert.deepEqual(f.requests.map(r=>r.u),[translationFixture,...locationFixtures]);
 assert.deepEqual(f.permissionChecks,[['websiteContent'],['locationInfo'],['locationInfo'],['locationInfo'],['websiteContent'],['locationInfo'],['locationInfo'],['locationInfo']]);
});
test('Firefox both grants preserve endpoint restrictions and private fetch options',async()=>{
 const f=fixture({firefox:true,permissions:['websiteContent','locationInfo']});
 for(const url of [translationFixture,...locationFixtures])
  assert.equal((await f.call({type:'GMH_REMOTE',url})).ok,true);
 for(const url of [translationFixture+'&history=secret','https://ipwho.is/?q=history'])
  assert.equal((await f.call({type:'GMH_REMOTE',url})).error,'endpoint-denied');
 assert.deepEqual(f.requests.map(r=>r.u),[translationFixture,...locationFixtures]);
 assert.equal(f.permissionChecks.length,4);
 for(const {o} of f.requests){
  assert.equal(o.credentials,'omit');
  assert.equal(o.redirect,'error');
  assert.equal(o.referrerPolicy,'no-referrer');
  assert.equal(o.cache,'no-store');
 }
});

// Exercise the real bridge and background together with synthetic text only.
function bridgeFixture(){
 const f=fixture();
 const sandbox={chrome:{runtime:{sendMessage:f.call}}};
 vm.createContext(sandbox);
 vm.runInContext(fs.readFileSync('src/bridge.js','utf8')+'\nglobalThis.bridge=GMH;',sandbox);
 return {...f,bridge:sandbox.bridge};
}
test('translation history budget preserves new entries and settings after reload',async()=>{
 const f=bridgeFixture();
 const old={q:'previous query',history:[]};
 assert.equal((await f.bridge.saveState(old)).ok,true);
 const text='a'.repeat(16000),translated='b'.repeat(16000);
 const history=Array.from({length:30},(_,i)=>({type:'translate',label:'Translation '+i,sourceText:text,translatedText:translated,copyText:translated}));
 const state={q:'current query',translateText:text,history};
 assert.ok(JSON.stringify(state).length>1_000_000);
 const saved=await f.bridge.saveState(state);
 assert.equal(saved.ok,true);
 const restored=(await f.bridge.initialize()).state;
 assert.equal(restored.q,'current query');
 assert.equal(restored.translateText,text);
 assert.ok(restored.history.length>0&&restored.history.length<30);
 assert.equal(restored.history[0].label,'Translation 0');
 assert.equal(restored.history[0].translatedText,translated);
 assert.equal(restored.history.length,state.history.length);
 assert.ok(JSON.stringify(restored).length<=1_000_000);
 assert.equal(f.requests.length,0);
});
test('small history is kept intact, in order, and tab-scoped',async()=>{
 const f=bridgeFixture();
 const history=[{label:'new',type:'search'},{label:'old',type:'translate',sourceText:'Türkçe'}];
 const state={q:'test',history};
 assert.equal((await f.bridge.saveState(state)).ok,true);
 const restored=(await f.bridge.initialize()).state;
 assert.equal(JSON.stringify(restored.history),JSON.stringify(history));
 assert.equal(state.history,history);
 assert.equal(Object.keys(f.local).length,0);
 await f.listeners.remove(7);
 assert.equal((await f.bridge.initialize()).state.q,undefined);
});
