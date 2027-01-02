const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync('src/panel.js','utf8');
const sloganSource=src.slice(src.indexOf('const slogans = ['),src.indexOf('setInterval(() => {',src.indexOf('function renderSlogan()')));
const apply=src.slice(src.indexOf('function applyUiPackageToPanel()'),src.indexOf('function collectPanelStrings()'));
const collect=src.slice(src.indexOf('function collectPanelStrings()'),src.indexOf('function gmTranslateRequest('));
function fixture(){
 const attrs=(current,original={},priv=false)=>({
   dataset:{...original},values:{...current},closest:()=>priv?{}:null,matches:()=>false,
   hasAttribute(k){return Object.hasOwn(this.values,k)},getAttribute(k){return this.values[k]??null},setAttribute(k,v){this.values[k]=v}
 });
 const input=attrs({placeholder:'Search'}, {goaiOriginalPlaceholder:'Ne aramak istiyorsun?'});
 const button=attrs({title:'Search in Google','aria-label':'Search in Google'}, {goaiOriginalTitle:"Google'da ara",goaiOriginalAria:"Google'da ara"});
 const fresh=attrs({title:'Yeni etiket'});
 const privateEl=attrs({title:'PRIVATE-MUST-NOT-COLLECT'}, {},true);
 const label={nodeValue:'Previous',__goaiOriginal:'Önceki',parentElement:attrs({})};
 const freshLabel={nodeValue:'Yeni',parentElement:attrs({})};
 const privateLabel={nodeValue:'PRIVATE-TEXT',parentElement:privateEl};
 const nodes=[label,freshLabel,privateLabel],els=[input,button,fresh,privateEl];
 const panel={querySelectorAll:()=>els};
 const slogan={textContent:''},root={querySelector:()=>slogan};
 const state={tab:'search',uiLanguage:'en',q:'private'},defaults={filters:[],tab:'search',uiLanguage:'tr'};
 const sandbox={panel,root,state,defaults,scrollArea:{scrollTop:3},collectingUiCatalog:false,NodeFilter:{SHOW_TEXT:4},
  document:{createTreeWalker:()=>{let i=0;return {nextNode:()=>nodes[i++]||null}}},
  renderSearch(){},renderTactics(){},renderTranslate(){},renderTools(){},refreshPreview(){},loadUiPackage:()=>({})};
 vm.createContext(sandbox);
 vm.runInContext(`let activeUiDictionary={};${sloganSource}\n${apply}\n${collect}\nglobalThis.collect=collectPanelStrings;globalThis.apply=(lang,d)=>{state.uiLanguage=lang;activeUiDictionary=d;applyUiPackageToPanel()};`,sandbox);
 return {sandbox,input,button,fresh,privateEl,label,freshLabel,privateLabel,state};
}
test('new UI catalog uses original Turkish attribute strings rather than previous translated labels',()=>{
 const f=fixture(),strings=Array.from(f.sandbox.collect());
 assert.ok(strings.includes('Ne aramak istiyorsun?'));assert.ok(strings.includes("Google'da ara"));
 assert.ok(strings.includes('Yeni etiket'));assert.ok(strings.includes('Önceki'));
 assert.ok(!strings.includes('Search'));assert.ok(!strings.includes('Search in Google'));
 assert.ok(!strings.includes('PRIVATE-MUST-NOT-COLLECT'));assert.ok(!strings.includes('PRIVATE-TEXT'));
 assert.equal(f.sandbox.state,f.state);
});
test('switching to a partial language dictionary restores missing text and attributes to original',()=>{
 const f=fixture();f.sandbox.apply('fr',{'Yeni':'Nouveau','Yeni etiket':'Nouvelle'});
 assert.equal(f.label.nodeValue,'Önceki');assert.equal(f.input.values.placeholder,'Ne aramak istiyorsun?');
 assert.equal(f.button.values.title,"Google'da ara");assert.equal(f.button.values['aria-label'],"Google'da ara");
 assert.equal(f.freshLabel.nodeValue,'Nouveau');assert.equal(f.fresh.values.title,'Nouvelle');
});
test('original attribute keys receive the next language and blank stored labels fall back',()=>{
 const f=fixture();f.sandbox.apply('fr',{'Ne aramak istiyorsun?':'Rechercher',"Google'da ara":'   ','Önceki':'Précédent'});
 assert.equal(f.input.values.placeholder,'Rechercher');assert.equal(f.label.nodeValue,'Précédent');
 assert.equal(f.button.values.title,"Google'da ara");assert.equal(f.button.values['aria-label'],"Google'da ara");
});
