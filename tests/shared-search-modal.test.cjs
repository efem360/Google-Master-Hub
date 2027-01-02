const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const panel=fs.readFileSync('src/panel.js','utf8');
test('one search field and explicit mode preserve separate filter and persisted query',()=>{
 assert.equal((panel.match(/id="goai-query"/g)||[]).length,1);
 assert.ok(!panel.includes('id="goai-panel-search"'));
 assert.ok(panel.includes('placeholder="Panelde ara..."'));
 assert.ok(panel.includes('panelFilterText=input.value'));
 assert.ok(panel.includes("input.value=filterMode?panelFilterText:state.q"));
 assert.ok(panel.includes("if(!panelFilterMode) submitSharedSearch()"));
 assert.ok(panel.includes("if(panelFilterMode) setSharedSearchMode(false,true)"));
});
test('routine external actions keep accessible disclosures and no native blocking dialogs',()=>{
 for (const id of ['goai-translate-disclosure','goai-currency-disclosure','goai-ui-disclosure','goai-ip-disclosure'])
  assert.ok(panel.includes('aria-describedby="'+id+'"')&&panel.includes('id="'+id+'"'),id);
 const confirms=panel.match(/\bconfirm\s*\(/g)||[];
 assert.equal(confirms.length,2);
 assert.match(panel,/confirm\(.*tarihindeki/);
 assert.ok(panel.includes("confirm(activeUiDictionary[message]||message)"));
 assert.equal((panel.match(/\balert\s*\(/g)||[]).length,0);
});

test('mode switch preserves independent query and promotes only on explicit Google action',()=>{
 const a=panel.indexOf('function updateGoogleQuery('),b=panel.indexOf('const panelSearchObserver',a);
 const state={q:'saved Google query'},input={value:'',focus(){}};let saves=0,searches=0;const filters=[];
 const button={setAttribute(k,v){this[k]=v}};
 const fixture={state,input,panelFilterMode:false,panelFilterText:'',panelSearch:{value:''},$:()=>button,
  applyPanelSearch(){filters.push(fixture.panelSearch.value)},refreshPreview(){},save(){saves++},
  explainSearchSelection(){},runSearch(){searches++}};
 vm.createContext(fixture);vm.runInContext(panel.slice(a,b),fixture);
 fixture.setSharedSearchMode(true);assert.equal(input.value,'');input.value='translation';
 fixture.setSharedSearchMode(false);assert.equal(state.q,'saved Google query');assert.equal(input.value,state.q);assert.equal(saves,0);
 fixture.setSharedSearchMode(true);assert.equal(input.value,'translation');fixture.submitSharedSearch();
 assert.equal(state.q,'translation');assert.equal(input.value,'translation');assert.equal(saves,1);assert.equal(searches,1);
 assert.equal(filters.at(-1),'');assert.equal(button['aria-pressed'],'false');
});
