const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const panel=fs.readFileSync('src/panel.js','utf8');
const start=panel.indexOf('  const currencyFeedUrl='),end=panel.indexOf('  // Public currency data is requested only',start);
assert.ok(start>=0&&end>start);
function fixture(initial='akbank'){
 const state={currencySource:initial,currencyType:'alis',amount:'100',from:'USD',to:'TRY'};
 const items=new Map(),requests=[],history=[],saved=[];
 function $(id){if(!items.has(id)){let txt='',html='';const el={value:id==='#goai-currency-source'?initial:id==='#goai-amount'?'100':'',querySelector:()=>null};Object.defineProperties(el,{textContent:{get:()=>txt,set:v=>{txt=String(v);html=''}},innerHTML:{get:()=>html,set:v=>{html=String(v);txt=''}}});items.set(id,el);}return items.get(id);}
 const ctx={state,$,collectingUiCatalog:false,GMH:{request:o=>requests.push(o)},esc:String,save:()=>saved.push(state.currencySource),confirm:()=>{throw Error("Unexpected routine modal")},explain:()=>{},log:(...x)=>history.push(x),console:{error:()=>{}},navigator:{clipboard:{}}};
 vm.createContext(ctx);vm.runInContext(panel.slice(start,end),ctx);
 const refresh=()=>$('#goai-currency-action').onclick(),source=v=>{const el=$('#goai-currency-source');el.value=v;el.onchange({target:el});};
 const receive=sources=>requests.at(-1).onload({status:200,responseText:JSON.stringify({sources,generated:'2027-01-01T00:00:00Z'})});
 return {state,$,requests,history,saved,refresh,source,receive};
}
const free={label:'Controlled Free Market',rows:{USD:{b:35,s:36,u:1}}};
const bank={label:'Controlled Akbank',rows:{USD:{b:34,s:35,u:1}}};
test('missing selected provider cannot silently display or persist free-market rates',()=>{
 const f=fixture();f.refresh();f.receive({serbest:free});
 assert.equal(f.state.currencySource,'akbank');assert.equal(f.$('#goai-currency-source').value,'akbank');
 assert.match(f.$('#goai-currency-result').textContent,/Seçilen kaynak için veri bulunamadı/);
 assert.match(f.$('#goai-currency-status').textContent,/Kur kaynağı mevcut değil/);
 assert.doesNotMatch(f.$('#goai-currency-result').innerHTML,/data-copy=/);
 assert.ok(!f.saved.includes('serbest'));
});
test('missing provider can recover on retry without changing selection',()=>{
 const f=fixture();f.refresh();f.receive({serbest:free});f.refresh();f.receive({serbest:free,akbank:bank});
 assert.equal(f.state.currencySource,'akbank');
 assert.match(f.$('#goai-currency-status').textContent,/Controlled Akbank/);
 assert.match(f.$('#goai-currency-result').innerHTML,/data-copy="3\.400 TRY"/);
});
test('explicit source selection can use an available provider afterwards',()=>{
 const f=fixture();f.refresh();f.receive({serbest:free});f.source('serbest');
 assert.equal(f.state.currencySource,'serbest');assert.match(f.$('#goai-currency-status').textContent,/Controlled Free Market/);
 assert.match(f.$('#goai-currency-result').innerHTML,/data-copy="3\.500 TRY"/);
});
test('available chosen provider is unchanged; Google search remains its own source',()=>{
 const f=fixture();f.refresh();f.receive({serbest:free,akbank:bank});assert.equal(f.state.currencySource,'akbank');assert.match(f.$('#goai-currency-status').textContent,/Controlled Akbank/);
 f.source('google');assert.equal(f.state.currencySource,'google');assert.match(f.$('#goai-currency-status').textContent,/Web araması/);
});
