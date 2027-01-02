const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/panel.js','utf8');
const start=source.indexOf('function validDate('),end=source.indexOf('function log(',start);
assert.ok(start>=0&&end>start);
function query(exclude,q='example'){
 const state={q,logic:[],operator:[],site:'',urlPath:'',exclude,filetype:'',after:'',before:''};
 const context={state};vm.createContext(context);
 vm.runInContext(source.slice(start,end)+'\nglobalThis.makeQuery=query;',context);
 return context.makeQuery();
}
test('standalone exclusion markers never launch an empty search',()=>{
 for(const value of ['-','--',' - , -- ','---']){
  assert.equal(query(value,''),'');
  assert.equal(query(value),'example');
 }
});
test('valid exclusion tokens still work alongside empty markers',()=>{
 assert.equal(query('demo - -- reklam -spam'),'example -demo -reklam -spam');
});
test('ordinary excluded words preserve existing search behavior',()=>{
 assert.equal(query('reklam, demo -spam'),'example -reklam -demo -spam');
 assert.equal(query('demo',''),'-demo');
 assert.equal(query(' , ',''),'');
});
