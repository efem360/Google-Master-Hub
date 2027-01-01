const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const panel=fs.readFileSync('src/panel.js','utf8');
function fixture({history=[{date:'01.01.2027 12:00',label:'synthetic search',type:'search',url:'https://www.google.com/search?q=fixture'},{date:'01.01.2027 12:01',label:'synthetic translation',type:'translate',sourceText:'fixture',translatedText:'fixture2'}],answer=true}={}){
  const state={history,q:'retained query',country:'www.google.com.tr',uiLanguage:'tr',tab:'tools'};
  const elements=new Map(),snapshots=[],confirmations=[];
  const scrollArea={scrollTop:80};
  const $=selector=>{
    if(!elements.has(selector))elements.set(selector,{open:false,innerHTML:''});
    return elements.get(selector);
  };
  const sandbox={state,scrollArea,$,$$:()=>[],esc:s=>String(s??''),
    historyLabelHtml:h=>h.label,DEVELOPER_EMAIL:'',
    save:()=>snapshots.push(JSON.parse(JSON.stringify(state))),
    applyUiPackageToPanel:()=>{},activeUiDictionary:{},
    confirm:msg=>{confirmations.push(msg);return answer;}};
  vm.createContext(sandbox);
  const helperStart=panel.indexOf('function historyCopyValue(');
  const code=panel.slice(helperStart>=0?helperStart:panel.indexOf('function renderTools()'),panel.indexOf('// Aynı Anda Tek İşlem Baloncuğu Açık Olsun - Geçmişte'));
  vm.runInContext(code+'\nrenderTools();',sandbox);
  $('#goai-history-drawer').open=true;
  const click=()=>$('#goai-clear-history').onclick?.();
  return {state,snapshots,confirmations,$,scrollArea,click};
}
test('clear all requests explicit confirmation and preserves all records when declined',()=>{
  const f=fixture({answer:false});f.click();
  assert.equal(f.confirmations.length,1);
  assert.equal(f.state.history.length,2);
  assert.equal(f.snapshots.length,0);
});
test('confirmed clear removes every record, saves empty history, and updates the visible count',()=>{
  const f=fixture();f.click();
  assert.equal(f.confirmations.length,1);
  assert.equal(f.state.history.length,0);
  assert.equal(f.snapshots.length,1);
  assert.equal(f.snapshots[0].history.length,0);
  assert.equal(f.snapshots[0].q,'retained query');
  assert.equal(f.snapshots[0].country,'www.google.com.tr');
  assert.match(f.$('#goai-content').innerHTML,/Arama geçmişi \(0\)/);
  assert.match(f.$('#goai-content').innerHTML,/Henüz kayıt yok/);
  assert.equal(f.$('#goai-history-drawer').open,true);
  assert.equal(f.scrollArea.scrollTop,80);
});
test('empty history does not ask for confirmation or write state',()=>{
  const f=fixture({history:[]});f.click();
  assert.equal(f.confirmations.length,0);
  assert.equal(f.snapshots.length,0);
  assert.match(f.$('#goai-content').innerHTML,/Arama geçmişi \(0\)/);
});
