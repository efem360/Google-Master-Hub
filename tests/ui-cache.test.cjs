const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const source=fs.readFileSync('src/panel.js','utf8');
const loadSource=source.slice(source.indexOf('function loadUiPackage('),source.indexOf('\nfunction applyUiPackageToPanel('));
const applySource=source.slice(source.indexOf('function uiTextDirection(')>=0?source.indexOf('function uiTextDirection('):source.indexOf('async function applySelectedUiLanguage()'),source.indexOf('\nfunction render()',source.indexOf('async function applySelectedUiLanguage()')));
function fixture({raw,initial='tr',target='en',consent=true}={}){
  const prefs={goai_ui_language:initial};
  if(raw!==undefined)prefs['goai_ui_pack_'+target]=raw;
  if(initial!=='tr'&&initial!==target)prefs['goai_ui_pack_'+initial]=JSON.stringify({'Label':'Previous'});
  const select={value:target},button={disabled:false,textContent:''};
  const calls={confirm:0,catalog:0,translate:0,writes:[],renders:0};
  const state={uiLanguage:initial};
  const panel={dir:initial==='ar'?'rtl':'ltr',classList:{add(){},remove(){}}};
  const sandbox={state,panel,languages:[['tr','Türkçe'],['en','English'],['ar','العربية']],
    $:key=>key==='#goai-ui-language'?select:button,
    persistentGet:(k,f)=>prefs[k]??f,
    persistentSet:async(k,v)=>{calls.writes.push(k);prefs[k]=v;return {ok:true};},
    confirm:()=>{calls.confirm++;return consent;},
    collectPanelStrings:()=>{calls.catalog++;return ['Label'];},
    translateUiCatalog:async()=>{calls.translate++;return {'Label':'New translation'};},
    save:()=>{},render:()=>{calls.renders++;},explain:()=>{},console:{error(){}}};
  vm.createContext(sandbox);
  vm.runInContext(`const UI_PACKAGE_PREFIX='goai_ui_pack_';let activeUiDictionary={},uiApplyInProgress=false,uiApplyGeneration=0;
  ${loadSource}\n${applySource}\nglobalThis.apply=applySelectedUiLanguage;globalThis.dictionary=()=>activeUiDictionary;`,sandbox);
  return {sandbox,prefs,select,button,state,panel,calls,dict:()=>JSON.parse(JSON.stringify(sandbox.dictionary()))};
}
test('returning to a previously stored UI language uses its pack without asking or downloading',async()=>{
  const f=fixture({raw:JSON.stringify({Label:'Cached'}),consent:false});
  await f.sandbox.apply();
  assert.equal(f.state.uiLanguage,'en');
  assert.deepEqual(f.dict(),{Label:'Cached'});
  assert.equal(f.calls.confirm,0);assert.equal(f.calls.catalog,0);assert.equal(f.calls.translate,0);
  assert.deepEqual(f.calls.writes,['goai_ui_language']);assert.equal(f.prefs.goai_ui_language,'en');
});
test('selecting a stored RTL language uses local data and restores the direction',async()=>{
  const f=fixture({raw:JSON.stringify({Label:'Arabic'}),initial:'en',target:'ar'});
  await f.sandbox.apply();
  assert.equal(f.panel.dir,'rtl');assert.equal(f.state.uiLanguage,'ar');
  assert.equal(f.calls.translate,0);assert.equal(f.calls.confirm,0);
  assert.deepEqual(f.dict(),{Label:'Arabic'});
});
test('missing or malformed cached packages still require explicit consent',async()=>{
  for(const raw of [undefined,'broken','[]','null','{}','{"Label":"   "}','{"Label":1}']){
    const f=fixture({raw,consent:false});await f.sandbox.apply();
    assert.equal(f.state.uiLanguage,'tr');assert.equal(f.calls.confirm,1);
    assert.equal(f.calls.catalog,0);assert.equal(f.calls.translate,0);
    assert.equal(f.calls.writes.length,0);
  }
});
test('a first-time or invalid package is saved only after consent and translated catalog succeeds',async()=>{
  const f=fixture({raw:'{"Label":" "}'});
  await f.sandbox.apply();
  assert.equal(f.state.uiLanguage,'en');assert.equal(f.calls.confirm,1);assert.equal(f.calls.translate,1);
  assert.deepEqual(f.calls.writes,['goai_ui_pack_en','goai_ui_language']);
  assert.deepEqual(JSON.parse(f.prefs.goai_ui_pack_en),{Label:'New translation'});
});
