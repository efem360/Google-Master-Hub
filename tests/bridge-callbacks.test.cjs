const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('src/bridge.js','utf8');
const url='https://translate.googleapis.com/translate_a/single?client=gtx&sl=tr&tl=en&dt=t&q=fixture';
function fixture(respond){
 const messages=[];
 const runtime={sendMessage:async m=>{messages.push(JSON.parse(JSON.stringify(m)));return respond(m);}};
 const context={chrome:{runtime},URL};vm.createContext(context);
 vm.runInContext(source+'\nglobalThis.bridge=GMH;',context);
 return {bridge:context.bridge,messages};
}
async function invoke(bridge,options={}){
 const events=[];
 bridge.request({method:'GET',anonymous:true,url,timeout:1200,
  onload:value=>events.push(['load',JSON.parse(JSON.stringify(value))]),
  onerror:error=>events.push(['error',error.message]),
  ontimeout:()=>events.push(['timeout']),...options});
 await new Promise(resolve=>setImmediate(resolve));
 return events;
}
test('anonymous GET forwards exact URL and timeout, calls onload exactly once',async()=>{
 const response={status:200,responseText:'[[["fixture"]]]'};
 const f=fixture(()=>({ok:true,response}));
 assert.deepEqual(await invoke(f.bridge),[['load',response]]);
 assert.deepEqual(f.messages,[{type:'GMH_REMOTE',url,timeout:1200}]);
});
test('HTTP error response reaches onload for consumer status handling, not transport error',async()=>{
 const response={status:503,responseText:'unavailable'};
 const f=fixture(()=>({ok:true,response}));
 assert.deepEqual(await invoke(f.bridge),[['load',response]]);
 assert.equal(f.messages.length,1);
});
test('timeout, explicit denial and disconnected runtime route to distinct terminal callbacks',async()=>{
 for(const [respond,expected] of [
  [()=>({ok:false,error:'timeout'}),[['timeout']]],
  [()=>({ok:false,error:'endpoint-denied'}),[['error','endpoint-denied']]],
  [()=>Promise.reject(new Error('disconnected')),[['error','disconnected']]],
  [()=>undefined,[['error','Network unavailable']]],
 ]){
  const f=fixture(respond);
  assert.deepEqual(await invoke(f.bridge),expected);
  assert.equal(f.messages.length,1);
 }
});
test('non-anonymous and non-GET requests are rejected before messaging',async()=>{
 for(const options of [{method:'POST'},{anonymous:false},{anonymous:undefined}]){
  const f=fixture(()=>{throw Error('unexpected message');});
  assert.deepEqual(await invoke(f.bridge,options),[['error','Unsupported request']]);
  assert.equal(f.messages.length,0);
 }
});
