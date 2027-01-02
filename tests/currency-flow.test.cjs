const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const panel=fs.readFileSync('src/panel.js','utf8');
const start=panel.indexOf("  const currencyFeedUrl=");
const end=panel.indexOf("  // Public currency data is requested only",start);
assert.ok(start>=0&&end>start,'currency flow exists');
const flow=panel.slice(start,end);
function fixture(){
 const elements=new Map(),requests=[],history=[];
 const state={currencySource:'serbest',currencyType:'alis',amount:'100',from:'USD',to:'TRY'};
 function $(key){
  if(!elements.has(key)){
   let text='',html='';
   const el={value:key==='#goai-amount'?'100':'',disabled:false,querySelector:()=>null};
   Object.defineProperties(el,{textContent:{get:()=>text,set:v=>{text=String(v);html=''}},innerHTML:{get:()=>html,set:v=>{html=String(v);text=''}}});
   elements.set(key,el);
  }
  return elements.get(key);
 }
 const sandbox={state,$,collectingUiCatalog:false,GMH:{request:o=>requests.push(o)},esc:String,save:()=>{},explain:()=>{},confirm:()=>{throw Error("Unexpected routine modal")},log:(...args)=>history.push(args),console:{error:()=>{}},navigator:{clipboard:{}}};
 vm.createContext(sandbox);vm.runInContext(flow,sandbox);
 const refresh=()=>$('#goai-currency-action').onclick();
 const amount=v=>{const a=$('#goai-amount');a.value=v;a.oninput({target:a});};
 const success=()=>requests.at(-1).onload({status:200,responseText:JSON.stringify({sources:{serbest:{label:'Fixture',rows:{USD:{b:35,s:36,u:1},EUR:{b:38,s:39,u:1}}}},generated:'2026-12-31T00:00:00Z'})});
 return {$,history,state,requests,refresh,amount,success,result:()=>$('#goai-currency-result'),status:()=>$('#goai-currency-status')};
}
test('failed currency refresh cannot expose cached rate on amount change',()=>{
 const f=fixture();f.refresh();f.success();
 assert.match(f.result().innerHTML,/data-copy=/);
 f.refresh();f.requests.at(-1).onerror();
 assert.match(f.status().textContent,/Bağlantı hatası/);
 f.amount('101');
 assert.doesNotMatch(f.result().innerHTML,/data-copy=/);
});
test('success records fresh conversion; failed refresh does not log old conversion',()=>{
 const f=fixture();f.refresh();f.success();
 assert.equal(f.history.length,1);
 assert.equal(f.history[0][2].converted,'3.500');
 f.amount('101');f.refresh();
 assert.equal(f.history.length,1);
 f.requests.at(-1).ontimeout();
 assert.equal(f.history.length,1);
});
test('pending refresh and timeout cannot restore stale conversion',()=>{
 const f=fixture();f.refresh();f.success();
 f.refresh();f.amount('200');
 assert.doesNotMatch(f.result().innerHTML,/data-copy=/);
 assert.match(f.result().textContent,/yükleniyor/);
 f.requests.at(-1).ontimeout();f.amount('300');
 assert.doesNotMatch(f.result().innerHTML,/data-copy=/);
 assert.equal(f.history.length,1);
});
test('malformed refresh response does not restore previous result',()=>{
 const f=fixture();f.refresh();f.success();
 f.refresh();f.requests.at(-1).onload({status:200,responseText:'{}'});
 f.amount('200');
 assert.doesNotMatch(f.result().innerHTML,/data-copy=/);
 assert.equal(f.history.length,1);
});
