const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/panel.js','utf8');
const start=source.indexOf('function validDate('),end=source.indexOf('function log(',start);
assert.ok(start>=0&&end>start);
function query(site,q='example'){
 const state={q,logic:[],operator:[],site,urlPath:'',exclude:'',filetype:'',after:'',before:''};
 const context={state};vm.createContext(context);
 vm.runInContext(source.slice(start,end)+'\nglobalThis.makeQuery=query;',context);
 return context.makeQuery();
}
test('empty site after scheme or slash normalization never creates a standalone search',()=>{
 for(const value of ['https://','http://','https:////','///',' HTTPS:// ']){
  assert.equal(query(value,''),'');
  assert.equal(query(value),'example');
 }
});
test('HTTP scheme normalization is case insensitive',()=>{
 assert.equal(query(' HTTPS://example.org/docs/ '),'example site:example.org/docs');
 assert.equal(query('HtTp://example.org/'),'example site:example.org');
});
test('valid domain and URL prefix filters remain usable with or without keywords',()=>{
 assert.equal(query('example.org'),'example site:example.org');
 assert.equal(query('https://example.org/docs/'),'example site:example.org/docs');
 assert.equal(query('example.org',''),'site:example.org');
 assert.equal(query('  ',''),'');
});
