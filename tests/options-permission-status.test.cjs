const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/options.js','utf8');
const html=fs.readFileSync('src/options.html','utf8');
const flush=()=>new Promise(r=>setImmediate(r));
function fixture({initial=[],deny=false,unsupported=false}={}){
 const items=Object.fromEntries(['translate','translate-off','translate-status','ip','ip-off','ip-status','result'].map(key=>[key,{disabled:false,textContent:''}]));
 const grants=new Set(initial),calls=[],events={};
 const api={permissions:{
   contains:async p=>{calls.push(['contains',p.data_collection[0]]);if(unsupported)throw Error('unsupported');return grants.has(p.data_collection[0]);},
   request:async p=>{calls.push(['request',p.data_collection[0]]);if(deny)return false;grants.add(p.data_collection[0]);return true;},
   remove:async p=>{calls.push(['remove',p.data_collection[0]]);return grants.delete(p.data_collection[0]);},
   onAdded:{addListener:fn=>events.added=fn},onRemoved:{addListener:fn=>events.removed=fn}
 }};
 const sandbox={browser:api,document:{getElementById:k=>items[k]}};
 vm.createContext(sandbox);vm.runInContext(source,sandbox);
 return {items,grants,calls,events};
}
test('initial grant status is read independently and controls reflect it without requesting access',async()=>{
 const f=fixture({initial:['websiteContent']});await flush();
 assert.match(f.items['translate-status'].textContent,/Granted/);
 assert.match(f.items['ip-status'].textContent,/Not granted/);
 assert.equal(f.items.translate.disabled,true);assert.equal(f.items['translate-off'].disabled,false);
 assert.equal(f.items.ip.disabled,false);assert.equal(f.items['ip-off'].disabled,true);
 assert.equal(f.calls.filter(x=>x[0]!=='contains').length,0);
});
test('explicit grant and revoke refresh only actual permission state',async()=>{
 const f=fixture();await flush();
 await f.items.translate.onclick();await flush();
 assert.match(f.items['translate-status'].textContent,/Granted/);
 assert.match(f.items['ip-status'].textContent,/Not granted/);
 await f.items['translate-off'].onclick();await flush();
 assert.match(f.items['translate-status'].textContent,/Not granted/);
 assert.deepEqual(f.calls.filter(x=>x[0]!=='contains'),[['request','websiteContent'],['remove','websiteContent']]);
});
test('a denied request does not claim the permission was granted',async()=>{
 const f=fixture({deny:true});await flush();await f.items.ip.onclick();await flush();
 assert.match(f.items['ip-status'].textContent,/Not granted/);
 assert.match(f.items.result.textContent,/Not changed/);
 assert.equal(f.items.ip.disabled,false);
});
test('external grant or revoke events update status without a new request',async()=>{
 const f=fixture();await flush();f.grants.add('locationInfo');f.events.added();await flush();
 assert.match(f.items['ip-status'].textContent,/Granted/);
 f.grants.delete('locationInfo');f.events.removed();await flush();
 assert.match(f.items['ip-status'].textContent,/Not granted/);
 assert.equal(f.calls.filter(x=>x[0]!=='contains').length,0);
});
test('unavailable permission status is not presented as denied or granted',async()=>{
 const f=fixture({unsupported:true});await flush();
 assert.match(f.items['translate-status'].textContent,/Unavailable/);
 assert.equal(f.items.translate.disabled,true);assert.equal(f.items['translate-off'].disabled,true);
 assert.equal(f.calls.filter(x=>x[0]!=='contains').length,0);
});
test('both status indicators are individually labeled and controls start disabled',()=>{
 assert.match(html,/id="translate-status"[^>]*role="status"/);
 assert.match(html,/id="ip-status"[^>]*role="status"/);
 for(const id of ['translate','translate-off','ip','ip-off'])assert.match(html,new RegExp('id="'+id+'"[^>]*disabled'));
});
