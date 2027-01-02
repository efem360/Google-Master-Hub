const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/panel.js','utf8');
const qs=source.indexOf('function validDate('),qe=source.indexOf('function log(',qs);
const rs=source.indexOf('function runSearch()'),re=source.indexOf('function refreshPreview()',rs);
assert.ok(qs>=0&&qe>qs&&rs>=0&&re>rs);
function fixture(state){
  const calls=[];let focused=0;
  const sandbox={state:{q:'',logic:[],operator:[],site:'',urlPath:'',exclude:'',filetype:'',after:'',before:'',country:'tr',mode:'14',filters:['pws=0'],...state},
    defaults:{country:'tr'},input:{focus(){focused++;},style:{}},
    googleUrl:q=>'fixture:'+q,openUrl:(url,label)=>calls.push({url,label})};
  vm.createContext(sandbox);vm.runInContext(source.slice(qs,qe)+'\n'+source.slice(rs,re)+'\nglobalThis.makeQuery=query;globalThis.run=runSearch;',sandbox);
  return {query:()=>sandbox.makeQuery(),run:()=>sandbox.run(),calls,focus:()=>focused};
}
function blocked(state){
  const f=fixture(state);assert.equal(f.query(),'');f.run();assert.equal(f.calls.length,0);assert.equal(f.focus(),1);
}
function allowed(state,expected){
  const f=fixture(state);assert.equal(f.query(),expected);f.run();assert.equal(f.calls.length,1);assert.equal(f.calls[0].label,expected);assert.equal(f.focus(),0);
}
test('empty quoted Exact inputs do not navigate',()=>{
  for(const q of ['""','" "','"   "','""""'])blocked({q,logic:['exact']});
});
test('empty quoted Wildcard inputs do not navigate',()=>{
  for(const q of ['""','" "','"   "'])blocked({q,logic:['wildcard']});
});
test('empty OR alternatives cannot be revived by grouping or field operators',()=>{
  for(const q of [',',', ,',' , , ']){
    blocked({q,logic:['or','group']});
    blocked({q,logic:['or','group'],operator:['intitle:']});
  }
});
test('meaningful OR alternatives, Exact phrases and Wildcard terms stay valid',()=>{
  allowed({q:'Ankara,müze',logic:['or','group']},'(Ankara OR müze)');
  allowed({q:'Ankara müze',logic:['exact']},'"Ankara müze"');
  allowed({q:'"Ankara müze"',logic:['wildcard']},'"Ankara * müze"');
  allowed({q:'" Ankara "',logic:['exact']},'" Ankara "');
});
test('real filters still permit filter-only search after empty normalization',()=>{
  allowed({q:'""',logic:['exact'],operator:['intitle:'],site:'example.org'},'site:example.org');
  allowed({q:', ,,',logic:['or','group'],filetype:'pdf'},'filetype:pdf');
  allowed({q:'""',logic:['wildcard'],exclude:'demo - --'},'-demo');
});
test('ordinary query and previous exclusion-marker fix remain unchanged',()=>{
  allowed({q:'Ankara müze'},'Ankara müze');
  allowed({q:'Ankara müze',operator:['intitle:']},'intitle:"Ankara müze"');
  blocked({exclude:'- --'});
});
