const {test}=require('node:test');const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync('src/background.js','utf8');
function fixture(){
 const local={},session={},requests=[],listeners={};
 const store=obj=>({get:async k=>({[k]:obj[k]}),set:async o=>Object.assign(obj,o),remove:async k=>delete obj[k]});
 const api={runtime:{id:'gmh-test',onMessage:{addListener:f=>listeners.message=f}},storage:{local:store(local),session:store(session)},tabs:{onRemoved:{addListener:f=>listeners.remove=f},sendMessage:async()=>{}},action:{onClicked:{addListener:()=>{}}}};
 const sandbox={chrome:api,URL,AbortController,setTimeout,clearTimeout,fetch:async(u,o)=>{requests.push({u,o});return {status:200,text:async()=>'{"ok":true}'};}};
 vm.createContext(sandbox);vm.runInContext(src,sandbox);
 return {requests,local,session,listeners,call:(m,s={id:'gmh-test',url:'https://www.google.com/',tab:{id:7},frameId:0})=>new Promise(r=>listeners.message(m,s,r))};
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
