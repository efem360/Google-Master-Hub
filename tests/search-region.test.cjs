const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const src=fs.readFileSync('src/panel.js','utf8');
const list=src.slice(src.indexOf('const countries = ['),src.indexOf('// Google\'ın desteklediği sonuç dili filtreleri'));
const functions=src.slice(src.indexOf('function countrySettings()'),src.indexOf('function validDate('));
function fixture(host){
 const state={country:host,resultLanguage:'lang_en',filters:['pws=0','tbs=sbd:1'],mode:'14'};
 const ctx={state,URLSearchParams};vm.createContext(ctx);
 vm.runInContext(`${list}\n${functions}\nglobalThis.rows=countries;globalThis.url=googleUrl('controlled fixture');`,ctx);
 return {rows:ctx.rows,url:new URL(ctx.url)};
}
test('Malaysia uses MY rather than Montserrat MS while preserving search settings',()=>{
 const {url}=fixture('www.google.com.my');
 assert.equal(url.hostname,'www.google.com.my');assert.equal(url.searchParams.get('gl'),'my');
 assert.equal(url.searchParams.get('q'),'controlled fixture');assert.equal(url.searchParams.get('lr'),'lang_en');
 assert.equal(url.searchParams.get('pws'),'0');assert.equal(url.searchParams.get('udm'),'14');assert.equal(url.searchParams.get('tbs'),'sbd:1');
});
test('Montserrat retains its own distinct MS region',()=>{
 assert.equal(fixture('www.google.ms').url.searchParams.get('gl'),'ms');
});
test('country selector has unique hostnames and region codes',()=>{
 const {rows}=fixture('www.google.com');
 for(const i of [0,2])assert.equal(new Set(rows.map(c=>c[i])).size,rows.length);
});
