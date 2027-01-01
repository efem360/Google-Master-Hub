const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const panel=fs.readFileSync('src/panel.js','utf8');
const start=panel.indexOf('  const currencyFeedUrl='),end=panel.indexOf('  // Public currency data is requested only',start);
assert.ok(start>=0&&end>start);
function fixture(source='serbest',from='USD',to='TRY'){
 const elements=new Map(),requests=[],opened=[];
 const state={currencySource:source,currencyType:'alis',amount:'100',from,to};
 function $(key){if(!elements.has(key))elements.set(key,{value:key==='#goai-amount'?'100':'',disabled:false,querySelector:()=>null});return elements.get(key);}
 const sandbox={state,$,collectingUiCatalog:false,GMH:{request:o=>requests.push(o)},esc:String,save:()=>{},explain:()=>{},confirm:()=>true,log:()=>{},console:{error:()=>{}},navigator:{clipboard:{}},openUrl:(...a)=>opened.push(a),googleUrl:q=>'https://www.google.com/search?'+new URLSearchParams({q})};
 vm.createContext(sandbox);vm.runInContext(panel.slice(start,end),sandbox);
 const choose=(id,value)=>{const el=$(id);assert.equal(el.disabled,false,id+' must be editable');el.value=value;el.onchange({target:el});};
 const selectSource=v=>choose('#goai-currency-source',v);
 const refresh=()=>$('#goai-currency-action').onclick();
 const success=()=>requests.at(-1).onload({status:200,responseText:JSON.stringify({sources:{serbest:{label:'Fixture',rows:{USD:{b:35,s:36,u:1},NOK:{b:3,s:4,u:1}}}}})});
 return {$,state,requests,opened,choose,selectSource,refresh,success};
}
test('Google mode keeps currency pair editable while disabling only rate side',()=>{
 const f=fixture('google');
 assert.equal(f.$('#goai-from').disabled,false);
 assert.equal(f.$('#goai-to').disabled,false);
 assert.equal(f.$('#goai-currency-type').disabled,true);
});
test('Google search uses the explicitly chosen currency pair and no rate request',()=>{
 const f=fixture('google');
 f.choose('#goai-from','GBP');f.choose('#goai-to','JPY');f.refresh();
 assert.equal(new URL(f.opened[0][0]).searchParams.get('q'),'100 GBP to JPY');
 assert.equal(f.requests.length,0);
});
test('moving from a limited local source to Google restores the generic options and preserves prior pair',()=>{
 const f=fixture();f.refresh();f.success();
 f.choose('#goai-from','NOK');
 assert.doesNotMatch(f.$('#goai-to').innerHTML,/value="JPY"/);
 f.selectSource('google');
 assert.match(f.$('#goai-to').innerHTML,/value="JPY"/);
 assert.match(f.$('#goai-from').innerHTML,/value="NOK"/);
 assert.equal(f.state.from,'NOK');
 assert.equal(f.state.to,'TRY');
});
test('switching back to a local source restores source-specific controls and choices',()=>{
 const f=fixture();f.refresh();f.success();f.selectSource('google');f.selectSource('serbest');
 assert.equal(f.$('#goai-from').disabled,false);
 assert.equal(f.$('#goai-currency-type').disabled,false);
 assert.doesNotMatch(f.$('#goai-to').innerHTML,/value="JPY"/);
 assert.match(f.$('#goai-from').innerHTML,/value="NOK"/);
});
