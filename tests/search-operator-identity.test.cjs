const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/panel.js','utf8');
const start=source.indexOf('function query()'),end=source.indexOf('function log(',start);
assert.ok(start>=0&&end>start);
function query(state){
  return vm.runInNewContext(source.slice(start,end)+'\nquery()',{
    state:{q:'Ankara müze',logic:[],operator:[],site:'',urlPath:'',exclude:'',filetype:'',after:'',before:'',...state},
    validDate:v=>/^\d{4}-\d{2}-\d{2}$/.test(v)
  });
}
for(const [basic,all] of [['intitle:','allintitle:'],['inurl:','allinurl:'],['intext:','allintext:']]){
  test(basic+' is not silently replaced by '+all,()=>{
    assert.equal(query({operator:[basic]}),basic+'"Ankara müze"');
    assert.equal(query({operator:[all]}),all+'"Ankara müze"');
    assert.notEqual(query({operator:[basic]}),query({operator:[all]}));
  });
}
test('ordinary and exact-phrase queries retain existing behavior',()=>{
  assert.equal(query({}), 'Ankara müze');
  assert.equal(query({logic:['exact']}), '"Ankara müze"');
  assert.equal(query({q:'',operator:['intitle:']}), '');
});
test('chosen operators, filters and order survive without aliasing',()=>{
  assert.equal(query({operator:['intitle:','allinurl:'],site:'https://example.org/',filetype:'pdf',exclude:'demo',after:'2026-01-01'}),'intitle:"Ankara müze" allinurl:"Ankara müze" site:example.org -demo filetype:pdf after:2026-01-01');
});
test('other operator and exact phrase selection do not change syntax',()=>{
  assert.equal(query({operator:['define:'],q:'OSINT'}),'define:"OSINT"');
  assert.equal(query({operator:['intitle:'],logic:['exact']}),'intitle:"Ankara müze"');
});
