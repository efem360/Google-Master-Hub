const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const panel=fs.readFileSync('src/panel.js','utf8');
const a=panel.indexOf('function validDate(v) {'),b=panel.indexOf('function log(',a);
assert.ok(a>=0&&b>a);
function query(q,logic=[],operator=[],filters={}){
 const state={q,logic,operator,site:'',urlPath:'',exclude:'',filetype:'',after:'',before:'',...filters};
 const fixture={state};vm.createContext(fixture);vm.runInContext(panel.slice(a,b)+'\nthis.makeQuery=query;',fixture);
 return fixture.makeQuery();
}
test('alternative terms with a field operator preserve OR outside individual quotes',()=>{
 assert.equal(query('Ankara İstanbul',['or'],['intitle:']),'(intitle:"Ankara" OR intitle:"İstanbul")');
 assert.equal(query('rapor, analiz',['or'],['allintext:']),'(intext:"rapor" OR intext:"analiz")');
});
test('each alternative has every selected field operator and the existing filters apply to the group',()=>{
 assert.equal(query('alpha beta',['or','group'],['intitle:','inurl:'],{site:'example.com',filetype:'pdf'}),'((intitle:"alpha" inurl:"alpha") OR (intitle:"beta" inurl:"beta")) site:example.com filetype:pdf');
});
test('standalone OR, exact phrase and normal field queries retain their behavior',()=>{
 assert.equal(query('alpha beta',['or']),'alpha OR beta');
 assert.equal(query('alpha beta',['exact'],['intitle:']),'intitle:"alpha beta"');
 assert.equal(query('alpha beta',[],['intitle:']),'intitle:"alpha beta"');
 assert.equal(query('alpha',['or'],['intitle:']),'intitle:"alpha"');
});
test('definition and news-source operators keep their existing specialized query behavior',()=>{
 assert.equal(query('alpha beta',['or'],['define:']),'define:"alpha OR beta"');
 assert.equal(query('alpha beta',['or'],['source:']),'source:"alpha OR beta"');
});

test('selected all-word token and empty expression guard remain unchanged outside multi-term field OR',()=>{
 assert.equal(query('alpha',['or'],['allintitle:']),'allintitle:"alpha"');
 assert.equal(query('alpha beta',[],['allintitle:']),'allintitle:"alpha beta"');
 assert.equal(query(', ,',['or','group'],['intitle:']),'');
 assert.equal(query(', ,',['or','group'],['intitle:'],{site:'example.org'}),'site:example.org');
});
