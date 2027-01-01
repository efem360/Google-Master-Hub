const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const panel=fs.readFileSync('src/panel.js','utf8');
const rtl=['ar','he','dv','ckb','ps','fa','sd','ur','ug','yi'];
const ltr=['tr','en','ku','pa','az','zh-CN','hi'];
const start=panel.indexOf('async function applySelectedUiLanguage()'),end=panel.indexOf('\nfunction render()',start);
assert.ok(start>=0&&end>start);
const apply=panel.slice(start,end);
const helperStart=panel.indexOf('function uiTextDirection(');
const helperEnd=helperStart<0?-1:panel.indexOf('\n}',helperStart);
const helper=helperStart<0?'':panel.slice(helperStart,helperEnd+2);
const startup=panel.split('\n').find(line=>line.trim().startsWith('panel.dir ='));
assert.ok(startup);
function fixture(initial,target,fail=false){
 const state={uiLanguage:initial},p={dir:'ltr',classList:{add:()=>{},remove:()=>{}}};
 const select={value:target},button={disabled:false,textContent:''};
 const sandbox={state,panel:p,$:id=>id==='#goai-ui-language'?select:button,languages:[...rtl,...ltr].map(x=>[x,x]),confirm:()=>true,collectPanelStrings:()=>['Static text'],translateUiCatalog:async()=>{if(fail)throw Error('controlled failure');return {'Static text':'translated'}},loadUiPackage:()=>({}),persistentSet:()=>Promise.resolve({ok:true}),save:()=>{},render:()=>{},explain:()=>{},console:{error:()=>{}}};
 vm.createContext(sandbox);
 vm.runInContext(helper+"\nconst UI_PACKAGE_PREFIX='goai_ui_pack_';let uiApplyGeneration=0,uiApplyInProgress=false,activeUiDictionary={};\n"+apply+"\nthis.apply=applySelectedUiLanguage;this.start=()=>{"+startup+"};",sandbox);
 return {state,p,apply:sandbox.apply,start:sandbox.start};
}
test('each supported right-to-left UI language restores RTL on initial render',()=>{
 for(const lang of rtl){const f=fixture(lang,'tr');f.start();assert.equal(f.p.dir,'rtl',lang);}
});
test('switching to every supported RTL language uses right-to-left layout',async()=>{
 for(const lang of rtl){const f=fixture('tr',lang);await f.apply();assert.equal(f.state.uiLanguage,lang);assert.equal(f.p.dir,'rtl',lang);}
});
test('LTR languages (including Latin Kurdish) and switching to Turkish stay LTR',async()=>{
 for(const lang of ltr){const f=fixture(lang,'tr');f.start();assert.equal(f.p.dir,'ltr',lang);await f.apply();assert.equal(f.p.dir,'ltr');}
});
test('failed language change preserves the previous RTL direction',async()=>{
 const f=fixture('ur','en',true);f.start();await f.apply();assert.equal(f.state.uiLanguage,'ur');assert.equal(f.p.dir,'rtl');
});
