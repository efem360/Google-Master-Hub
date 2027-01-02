const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const panel=fs.readFileSync('src/panel.js','utf8');
const start=panel.indexOf('  const currencyFeedUrl='),end=panel.indexOf('  // Public currency data is requested only',start);
assert.ok(start>=0&&end>start);
function fixture(){
 const state={currencySource:'serbest',currencyType:'alis',amount:'100',from:'EUR',to:'TRY'};
 const items=new Map(),requests=[],saved=[];
 function $(id){if(!items.has(id)){let txt='',html='';const el={value:id==='#goai-currency-source'?'serbest':id==='#goai-amount'?'100':'',querySelector:()=>null};Object.defineProperties(el,{textContent:{get:()=>txt,set:v=>{txt=String(v);html=''}},innerHTML:{get:()=>html,set:v=>{html=String(v);txt=''}}});items.set(id,el);}return items.get(id);}
 const ctx={state,$,collectingUiCatalog:false,GMH:{request:o=>requests.push(o)},esc:String,save:()=>saved.push([state.from,state.to]),confirm:()=>{throw Error("Unexpected routine modal")},explain:()=>{},log:()=>{},console:{error:()=>{}},navigator:{clipboard:{}}};
 vm.createContext(ctx);vm.runInContext(panel.slice(start,end),ctx);
 const refresh=()=>$('#goai-currency-action').onclick(),source=v=>{const el=$('#goai-currency-source');el.value=v;el.onchange({target:el});};
 const receive=sources=>requests.at(-1).onload({status:200,responseText:JSON.stringify({sources,generated:'2027-01-01T00:00:00Z'})});
 const swap=()=>$('#goai-currency-swap').onclick({preventDefault(){},stopPropagation(){}});
 return {state,$,requests,refresh,source,receive,saved,swap};
}
const supported={label:'Controlled Free',rows:{EUR:{b:40,s:41,u:1},USD:{b:35,s:36,u:1}}};
const missing={label:'Controlled Bank',rows:{USD:{b:34,s:35,u:1}}};
test('provider with missing quotation keeps originally selected pair without showing another currency',()=>{
 const f=fixture();f.refresh();f.receive({serbest:supported,akbank:missing});f.source('akbank');
 assert.equal(f.state.from,'EUR');assert.equal(f.state.to,'TRY');
 assert.match(f.$('#goai-currency-result').innerHTML,/kur bulunmuyor/);
 assert.doesNotMatch(f.$('#goai-currency-result').innerHTML,/data-copy=/);
 assert.ok(!f.saved.some(([from])=>from==='USD'));
});
test('refresh with temporarily missing currency preserves pair and recovers when quotation returns',()=>{
 const f=fixture();f.refresh();f.receive({serbest:missing});
 assert.equal(f.state.from,'EUR');assert.doesNotMatch(f.$('#goai-currency-result').innerHTML,/data-copy=/);
 f.refresh();f.receive({serbest:supported});
 assert.match(f.$('#goai-currency-result').innerHTML,/data-copy="4\.000 TRY"/);
});
test('both dropdowns retain the unavailable wanted code so swapping still works',()=>{
 const f=fixture();f.refresh();f.receive({serbest:missing});
 assert.match(f.$('#goai-from').innerHTML,/value="EUR"/);assert.match(f.$('#goai-to').innerHTML,/value="EUR"/);
 f.swap();assert.equal(f.state.from,'TRY');assert.equal(f.state.to,'EUR');
 assert.doesNotMatch(f.$('#goai-currency-result').innerHTML,/data-copy=/);
});
test('supported pair still calculates normally',()=>{
 const f=fixture();f.refresh();f.receive({serbest:supported});
 assert.equal(f.state.from,'EUR');assert.equal(f.state.to,'TRY');
 assert.match(f.$('#goai-currency-result').innerHTML,/data-copy="4\.000 TRY"/);
});
