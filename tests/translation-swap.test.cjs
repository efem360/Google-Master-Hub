const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/panel.js','utf8');
const helper=source.indexOf("  function updateTranslationSwap()");
const start=helper>=0?helper:source.indexOf("  $('#goai-source').onchange=");
const end=source.indexOf("  $('#goai-translate-text').oninput=",start);
assert.ok(start>=0&&end>start);
function fixture(sourceLang='en',targetLang='tr'){
 const state={sourceLang,targetLang},src={value:sourceLang},dst={value:targetLang},
 swap={disabled:false},note={hidden:true},result={textContent:'old translation',classList:{add(){}}},status={textContent:'old status'},els={'#goai-source':src,'#goai-target':dst,'#goai-swap':swap,'#goai-swap-note':note,'#goai-translation-result':result,'#goai-translation-status':status};
 let saves=0;
 const context={state,$:k=>els[k],save:()=>saves++};
 vm.createContext(context);vm.runInContext(source.slice(start,end)+'\nthis.generation=()=>textTranslationRun;',context);
 return {state,src,dst,swap,note,result,status,generation:context.generation,saves:()=>saves};
}
const event={preventDefault(){},stopPropagation(){}};
test('automatic source explicitly disables unavailable swap at render time',()=>{
 const f=fixture('auto','tr');
 assert.equal(f.swap.disabled,true);assert.equal(f.note.hidden,false);
 f.swap.onclick(event);
 assert.equal(f.state.sourceLang,'auto');assert.equal(f.state.targetLang,'tr');assert.equal(f.saves(),0);
});
test('source selection toggles disabled state and explanatory note without rerender',()=>{
 const f=fixture();
 f.src.onchange({target:{value:'auto'}});
 assert.equal(f.swap.disabled,true);assert.equal(f.note.hidden,false);
 f.src.onchange({target:{value:'de'}});
 assert.equal(f.swap.disabled,false);assert.equal(f.note.hidden,true);
 f.swap.onclick(event);
 assert.equal(f.state.sourceLang,'tr');assert.equal(f.state.targetLang,'de');
 assert.equal(f.src.value,'tr');assert.equal(f.dst.value,'de');assert.equal(f.saves(),3);
});
test('ordinary explicit source swaps the selected languages',()=>{
 const f=fixture('en','tr');f.swap.onclick(event);
 assert.equal(f.state.sourceLang,'tr');assert.equal(f.state.targetLang,'en');assert.equal(f.saves(),1);
});
test('swap has a visible explanatory note and accessible description',()=>{
 assert.match(source,/<button[^>]*id="goai-swap"[^>]*aria-describedby="goai-swap-note"/);
 assert.match(source,/<div[^>]*id="goai-swap-note"[^>]*>[^<]+<\/div>/);
});
