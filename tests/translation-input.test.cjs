const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const panel=fs.readFileSync('src/panel.js','utf8');
const start=panel.indexOf("  $('#goai-source').onchange=");
const end=panel.indexOf("  const currencyFeedUrl=",start);
assert.ok(start>0&&end>start);
function fixture(){
  const classes=new Set(['empty']);
  const elements={};
  for(const id of ['source','target','swap','translate-text','translate','translation-copy','translation-result','translation-status']){
    elements['#goai-'+id]={textContent:'',value:'',focus:()=>{},isConnected:true};
  }
  const result=elements['#goai-translation-result'];
  result.textContent='Çeviri burada görüntülenecek.';
  result.classList={remove:k=>classes.delete(k),add:k=>classes.add(k),contains:k=>classes.has(k)};
  const status=elements['#goai-translation-status'];
  const state={sourceLang:'tr',targetLang:'en',translateText:'ilk metin'};
  const pending=[],records=[],copied=[];
  const sandbox={state,$:s=>elements[s],save:()=>{},explain:()=>{},confirm:()=>{throw Error("Unexpected routine modal")},
    navigator:{clipboard:{writeText:async str=>copied.push(str)}},console:{error:()=>{}},
    googleTranslateText:(source,target,text)=>new Promise((resolve,reject)=>pending.push({source,target,text,resolve,reject})),
    log:(url,label,meta)=>records.push({label,...meta})};
  vm.createContext(sandbox);vm.runInContext(panel.slice(start,end),sandbox);
  const click=()=>elements['#goai-translate'].onclick();
  const change=(id,value)=>elements['#goai-'+id][id==='translate-text'?'oninput':'onchange']({target:{value}});
  const copy=()=>elements['#goai-translation-copy'].onclick();
  return {result,status,state,pending,records,copied,classes,elements,click,change,copy};
}
test('editing the text during translation invalidates the late result',async()=>{
  const f=fixture();const request=f.click();
  assert.equal(f.pending[0].text,'ilk metin');
  f.change('translate-text','yeni metin');
  f.pending[0].resolve('old translation');await request;
  assert.equal(f.records.length,0);
  assert.ok(f.classes.has('empty'));
  assert.notEqual(f.result.textContent,'old translation');
});
test('changing target language cannot mislabel an outstanding translation',async()=>{
  const f=fixture();const request=f.click();
  assert.equal(f.pending[0].target,'en');
  f.change('target','de');
  f.pending[0].resolve('English result');await request;
  assert.equal(f.records.length,0);
  assert.ok(f.classes.has('empty'));
});
test('changing source or swapping invalidates previous translation and disables stale copy',async()=>{
  const f=fixture();const request=f.click();
  f.pending[0].resolve('valid result');await request;
  assert.equal(f.records[0].sourceLang,'tr');assert.equal(f.records[0].targetLang,'en');
  f.change('source','de');await f.copy();assert.equal(f.copied.length,0);
  const second=f.click();f.elements['#goai-swap'].onclick({preventDefault(){},stopPropagation(){}});
  f.pending[1].resolve('old direction');await second;
  assert.equal(f.records.length,1);
});
test('copy is disabled until the current translation is ready',async()=>{
  const f=fixture();const request=f.click();await f.copy();
  assert.equal(f.copied.length,0);
  f.pending[0].resolve('fresh result');await request;await f.copy();
  assert.deepEqual(f.copied,['fresh result']);
  assert.equal(f.records[0].sourceText,'ilk metin');
});
test('new request after a change wins against out-of-order older result',async()=>{
  const f=fixture();const first=f.click();
  f.change('translate-text','ikinci metin');const second=f.click();
  f.pending[1].resolve('second translation');await second;
  f.pending[0].resolve('old result');await first;
  assert.equal(f.result.textContent,'second translation');
  assert.equal(f.records.length,1);assert.equal(f.records[0].sourceText,'ikinci metin');
});
test('a detached translation panel does not log an obsolete result',async()=>{
  const f=fixture();const first=f.click();
  f.result.isConnected=false;f.pending[0].resolve('late result');await first;
  assert.equal(f.records.length,0);
});
test('an obsolete failure does not overwrite the current input status',async()=>{
  const f=fixture();const request=f.click();
  f.change('target','de');f.pending[0].reject(Error('old request failed'));await request;
  assert.notEqual(f.status.textContent,'Çeviri alınamadı. Biraz sonra tekrar deneyin.');
  assert.equal(f.records.length,0);
});
