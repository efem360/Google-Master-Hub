const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const bridgeSource=fs.readFileSync('src/bridge.js','utf8');
const panelSource=fs.readFileSync('src/panel.js','utf8');
const applySource=panelSource.slice(panelSource.indexOf('function uiTextDirection(')>=0?panelSource.indexOf('function uiTextDirection('):panelSource.indexOf('async function applySelectedUiLanguage()'),panelSource.indexOf('\nfunction render()',panelSource.indexOf('async function applySelectedUiLanguage()')));
function fixture({initial='tr',target='en',failKey='',transportError=false}={}){
  const prefs={goai_ui_language:initial};
  if(initial!=='tr')prefs['goai_ui_pack_'+initial]=JSON.stringify({test:'previous translation'});
  const messages=[],notices=[];
  let failure=failKey;
  const sendMessage=async message=>{
    messages.push(message);
    if(message.type==='GMH_INIT')return {ok:true,preferences:{...prefs},state:{}};
    if(message.type==='GMH_PREF'){
      if(message.key===failure){if(transportError)throw Error('disconnected');return {ok:false,error:'internal-error'};}
      prefs[message.key]=message.value;
    }
    return {ok:true};
  };
  const select={value:target},applyButton={disabled:false,textContent:'Apply'}, classes=new Set();
  const state={uiLanguage:initial},panel={dir:initial==='ar'?'rtl':'ltr',classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)}};
  const sandbox={chrome:{runtime:{sendMessage}},console:{error:()=>{}},state,panel,languages:[['tr','Türkçe'],['en','English'],['ar','العربية']],
    $:key=>key==='#goai-ui-language'?select:applyButton,confirm:()=>true,collectPanelStrings:()=>['test'],
    translateUiCatalog:async()=>({test:'new translation'}),render:()=>{},explain:(title)=>notices.push(title),
  };
  vm.createContext(sandbox);
  vm.runInContext(bridgeSource+'\nglobalThis.bridge=GMH;',sandbox);
  const setup=`
    const UI_PACKAGE_PREFIX='goai_ui_pack_';
    let uiApplyGeneration=0,uiApplyInProgress=false,activeUiDictionary={};
    const persistentSet=(key,value)=>GMH.setPreference(key,value);
    const save=()=>GMH.saveState(state);
    const loadUiPackage=lang=>JSON.parse(GMH.getPreference(UI_PACKAGE_PREFIX+lang,'{}'));
    ${applySource}
    globalThis.apply=applySelectedUiLanguage;
    globalThis.dictionary=()=>activeUiDictionary;
  `;
  vm.runInContext(setup,sandbox);
  return {sandbox,prefs,messages,notices,select,applyButton,classes,state,panel,disableFailure:()=>failure=''};
}
async function ready(config){const f=fixture(config);await f.sandbox.bridge.initialize();return f;}
test('rejected preference write is observable and leaves the acknowledged cache intact',async()=>{
  const f=await ready({failKey:'goai_ui_language'});
  await assert.rejects(f.sandbox.bridge.setPreference('goai_ui_language','en'),/internal-error/);
  assert.equal(f.sandbox.bridge.getPreference('goai_ui_language'),'tr');
  f.disableFailure();
  assert.equal((await f.sandbox.bridge.setPreference('goai_ui_language','ar')).ok,true);
  assert.equal(f.sandbox.bridge.getPreference('goai_ui_language'),'ar');
});
test('rejected language-package storage never activates the new language',async()=>{
  const f=await ready({failKey:'goai_ui_pack_en'});
  await f.sandbox.apply();
  assert.equal(f.state.uiLanguage,'tr');
  assert.equal(f.prefs.goai_ui_language,'tr');
  assert.equal(f.select.value,'tr');
  assert.ok(f.notices.includes('Dil paketi indirilemedi'));
  assert.equal(f.messages.filter(m=>m.type==='GMH_PREF').length,1);
  assert.equal(f.applyButton.disabled,false);
  assert.equal(f.classes.size,0);
});
test('rejected active-language write preserves prior language and permits retry',async()=>{
  const f=await ready({initial:'ar',target:'en',failKey:'goai_ui_language'});
  await f.sandbox.apply();
  assert.equal(f.state.uiLanguage,'ar');
  assert.equal(f.panel.dir,'rtl');
  assert.equal(f.prefs.goai_ui_language,'ar');
  assert.deepEqual(JSON.parse(JSON.stringify(f.sandbox.dictionary())),{test:'previous translation'});
  f.disableFailure();f.select.value='en';
  await f.sandbox.apply();
  assert.equal(f.state.uiLanguage,'en');
  assert.equal(f.prefs.goai_ui_language,'en');
  assert.equal(f.panel.dir,'ltr');
  assert.deepEqual(JSON.parse(f.prefs.goai_ui_pack_en),{test:'new translation'});
});
test('switching to Turkish preserves prior language on transport failure',async()=>{
  const f=await ready({initial:'ar',target:'tr',failKey:'goai_ui_language',transportError:true});
  await f.sandbox.apply();
  assert.equal(f.state.uiLanguage,'ar');
  assert.equal(f.prefs.goai_ui_language,'ar');
  assert.equal(f.panel.dir,'rtl');
  assert.equal(f.select.value,'ar');
  assert.equal(f.applyButton.disabled,false);
});
test('successful Turkish switch persists before rendering new language',async()=>{
  const f=await ready({initial:'ar',target:'tr'});
  await f.sandbox.apply();
  assert.equal(f.state.uiLanguage,'tr');
  assert.equal(f.prefs.goai_ui_language,'tr');
  assert.equal(f.panel.dir,'ltr');
  assert.ok(f.notices.includes('Dil uygulandı'));
});
