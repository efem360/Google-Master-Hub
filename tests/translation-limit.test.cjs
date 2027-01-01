const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('src/panel.js','utf8');
function fixture(text){
 const state={translateText:text,sourceLang:'tr',targetLang:'en'};
 const elements={},requests=[],prompts=[],explanations=[],records=[];
 for(const name of ['source','target','swap','translate-text','translate','translation-copy','translation-result','translation-status']){
  elements['#goai-'+name]={textContent:'',value:'',focus(){},isConnected:true,classList:{remove(){},add(){},contains(){return false}}};
 }
 const sandbox={state,$:s=>elements[s],save(){},explain:(...a)=>explanations.push(a),confirm:m=>{prompts.push(m);return true},
  googleTranslateText:async(...args)=>{requests.push(args);return 'controlled translated text';},log:(...a)=>records.push(a)};
 const start=src.indexOf("  $('#goai-source').onchange="),end=src.indexOf("  const currencyFeedUrl=",start);
 vm.runInNewContext(src.slice(start,end),sandbox);
 return {state,requests,prompts,explanations,records,elements,click:()=>elements['#goai-translate'].onclick()};
}
test('oversized translation is rejected before consent or network request, without truncating input',async()=>{
 const input='a'.repeat(16001),f=fixture(input);await f.click();
 assert.equal(f.prompts.length,0);assert.equal(f.requests.length,0);assert.equal(f.records.length,0);
 assert.equal(f.state.translateText,input);assert.match(f.explanations[0]?.[1]??'',/16\.000/);
});
test('exact bridge limit is allowed and surrounding whitespace does not consume trimmed text budget',async()=>{
 for(const text of ['a'.repeat(16000),'  '+'a'.repeat(16000)+'  ']){
  const f=fixture(text);await f.click();assert.equal(f.prompts.length,1);assert.equal(f.requests[0][2].length,16000);
  assert.equal(f.records.length,1);
 }
});
test('non-BMP input respects the same UTF-16 size as the background bridge',async()=>{
 const f=fixture('😀'.repeat(8001));await f.click();assert.equal(f.prompts.length,0);assert.equal(f.requests.length,0);
});
test('empty input still explains missing text without consent or network',async()=>{
 const f=fixture('  ');await f.click();assert.equal(f.prompts.length,0);assert.equal(f.requests.length,0);assert.equal(f.explanations[0][0],'Önce metin yaz');
});
