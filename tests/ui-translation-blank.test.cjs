const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const panel=fs.readFileSync('src/panel.js','utf8');
const a=panel.indexOf('function gmTranslateRequest('),b=panel.indexOf('async function applySelectedUiLanguage()',a);
assert.ok(a>=0&&b>a);
const delimiter='\nGOAI_TRANSLATION_SEPARATOR_7F3A9C\n';
function fixture(respond){
 const calls=[],button={};
 const ctx={URLSearchParams,$:()=>button,uiApplyGeneration:1,GMH:{request(o){
  const raw=new URL(o.url).searchParams.get('q');calls.push(raw);
  const result=respond(raw,calls.length);
  if(result instanceof Error){o.onerror(result);return;}
  o.onload({status:200,responseText:JSON.stringify([[[result]]])});
 }}};
 vm.createContext(ctx);
 vm.runInContext(panel.slice(a,b)+'\nthis.remote=gmTranslateRequest;this.catalog=translateUiCatalog;',ctx);
 return {calls,button,remote:ctx.remote,catalog:ctx.catalog};
}
test('translation service returning whitespace only is rejected rather than shown as a result',async()=>{
 const f=fixture(()=> '   \n ');
 await assert.rejects(f.remote('tr','en','synthetic'),/Boş çeviri yanıtı/);
});
test('batch with correct separator count but blank label retries each entry',async()=>{
 const f=fixture(q=>q.includes(delimiter)?'translated first'+delimiter+'   ':'translated '+q);
 const d=await f.catalog(['first','second'],'en',1);
 assert.equal(d.first,'translated first');assert.equal(d.second,'translated second');
 assert.equal(f.calls.length,3);
});
test('valid batch preserves original whitespace and avoids unnecessary per-entry calls',async()=>{
 const f=fixture(q=>q.split(delimiter).map(x=>'translated '+x).join(delimiter));
 const d=await f.catalog(['  first ','second\n'],'en',1);
 assert.equal(d['  first '],'  translated first ');assert.equal(d['second\n'],'translated second\n');
 assert.equal(f.calls.length,1);
});
test('blank individual fallback causes the entire package to fail instead of storing a partial dictionary',async()=>{
 const f=fixture(q=>q.includes(delimiter)?'translated first'+delimiter+'  ':q==='second'?'  ':'translated '+q);
 await assert.rejects(f.catalog(['first','second'],'en',1),/Boş çeviri yanıtı/);
});
