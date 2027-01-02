const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const panel=fs.readFileSync('src/panel.js','utf8');
const start=panel.indexOf('  const currencyFeedUrl=');
const end=panel.indexOf('  // Public currency data is requested only',start);
assert.ok(start>=0&&end>start);
const flow=panel.slice(start,end);
function fixture({amount='100',from='USD',to='TRY',type='alis'}={}){
 const elements=new Map(),requests=[],history=[];
 const state={currencySource:'serbest',currencyType:type,amount,from,to};
 function $(key){
  if(!elements.has(key)){
   let text='',html='';
   const el={value:key==='#goai-amount'?amount:'',disabled:false,querySelector:()=>null};
   Object.defineProperties(el,{textContent:{get:()=>text,set:v=>{text=String(v);html=''}},innerHTML:{get:()=>html,set:v=>{html=String(v);text=''}}});
   elements.set(key,el);
  }return elements.get(key);
 }
 const sandbox={state,$,collectingUiCatalog:false,GMH:{request:o=>requests.push(o)},esc:String,save:()=>{},explain:()=>{},confirm:()=>{throw Error("Unexpected routine modal")},log:(...args)=>history.push(args),console:{error:()=>{}},navigator:{clipboard:{}}};
 vm.createContext(sandbox);vm.runInContext(flow,sandbox);
 return {history,state,requests,refresh:()=>$('#goai-currency-action').onclick(),response:rows=>requests.at(-1).onload({status:200,responseText:JSON.stringify({sources:{serbest:{label:'Fixture',rows}},generated:'2027-01-01T00:00:00Z'})}),result:()=>$('#goai-currency-result'),status:()=>$('#goai-currency-status')};
}
test('nonpositive, nonfinite and malformed supplied currency units never produce a result',()=>{
 for(const unit of [-1,0,'Infinity','garbage','',true]){
  const f=fixture();f.refresh();f.response({USD:{b:35,s:36,u:unit}});
  assert.doesNotMatch(f.result().innerHTML,/data-copy=/,String(unit));
  f.refresh();assert.equal(f.history.length,0);
 }
});
test('invalid target unit cannot create a negative or infinite result',()=>{
 const f=fixture({to:'EUR'});f.refresh();f.response({USD:{b:35,s:36,u:1},EUR:{b:38,s:39,u:-2}});
 assert.doesNotMatch(f.result().innerHTML,/data-copy=/);f.refresh();assert.equal(f.history.length,0);
});
test('legitimate omitted, one and multi-unit rates remain usable',()=>{
 for(const [row,value] of [[{b:35,s:36},'3.500 TRY'],[{b:'35',s:'36',u:'1'},'3.500 TRY'],[{b:350,s:360,u:100},'350 TRY']]){
  const f=fixture();f.refresh();f.response({USD:row});assert.ok(f.result().innerHTML.includes('data-copy="'+value+'"'));
 }
});
test('impossible numeric rate or conversion is not copied or recorded',()=>{
 for(const [amount,row] of [['100',{b:true,s:36,u:1}],['100',{b:1e308,s:36,u:1e-300}],['100',{b:1e308,s:36,u:1}]]){
  const f=fixture({amount});f.refresh();f.response({USD:row});
  assert.doesNotMatch(f.result().innerHTML,/data-copy=/);f.refresh();assert.equal(f.history.length,0);
 }
});
