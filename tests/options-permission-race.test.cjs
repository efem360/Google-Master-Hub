const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('src/options.js','utf8'),html=fs.readFileSync('src/options.html','utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function fixture({initial=[],deferContains=false,deferRequest=false,deny=false,unsupported=false}={}){
 const items=Object.fromEntries(['translate','translate-off','translate-status','ip','ip-off','ip-status','result'].map(id=>[id,{disabled:false,textContent:''}]));
 const grants=new Set(initial),calls=[],events={},pending=[],requests=[];
 const api={permissions:{contains:async p=>{const k=p.data_collection[0];calls.push(['contains',k]);if(unsupported)throw Error('unsupported');if(deferContains)return new Promise(resolve=>pending.push({k,resolve}));return grants.has(k)},request:async p=>{const k=p.data_collection[0];calls.push(['request',k]);if(deferRequest)await new Promise(resolve=>requests.push(resolve));if(deny)return false;grants.add(k);return true;},remove:async p=>{const k=p.data_collection[0];calls.push(['remove',k]);return grants.delete(k)},onAdded:{addListener:f=>events.added=f},onRemoved:{addListener:f=>events.removed=f}}};
 const ctx={browser:api,document:{getElementById:id=>items[id]},addEventListener:(name,fn)=>events[name]=fn};
 vm.createContext(ctx);vm.runInContext(src,ctx);
 return {items,grants,calls,events,pending,requests};
}
const status=(f,key)=>f.items[key+'-status'].textContent;
test('focus refreshes external change without mutating grants',async()=>{let f=fixture();await flush();f.grants.add('locationInfo');assert.equal(typeof f.events.focus,'function');await f.events.focus();assert.match(status(f,'ip'),/^Granted/);assert.ok(f.calls.every(c=>c[0]==='contains'))});
test('slow old grant lookup cannot overwrite newer refresh',async()=>{let f=fixture({deferContains:true});assert.equal(f.pending.length,2);const refreshing=f.events.focus();assert.equal(f.pending.length,4);f.pending[2].resolve(true);f.pending[3].resolve(false);await refreshing;f.pending[0].resolve(false);f.pending[1].resolve(true);await flush();assert.match(status(f,'translate'),/^Granted/);assert.match(status(f,'ip'),/^Not granted/)});
test('busy guard prevents duplicate mutation; refresh while busy preserves disabled actions',async()=>{let f=fixture({deferRequest:true});await flush();const one=f.items.translate.onclick();assert.equal(f.items.translate.disabled,true);assert.equal(f.items['translate-off'].disabled,true);await f.events.focus();assert.equal(f.items.translate.disabled,true);await f.items.translate.onclick();assert.equal(f.requests.length,1);f.requests[0]();await one;assert.match(status(f,'translate'),/^Granted/);assert.equal(f.items['translate-off'].disabled,false)});
test('distinct status associations and actions disabled before lookup',()=>{for(const k of ['translate','ip']){assert.match(html,new RegExp('id="'+k+'-status"[^>]*role="status"'));for(const id of [k,k+'-off']){assert.match(html,new RegExp('id="'+id+'"[^>]*aria-describedby="'+k+'-status"[^>]*disabled'))}}});
