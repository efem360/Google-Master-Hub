const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const s=fs.readFileSync('src/panel.js','utf8');
const a=s.indexOf('function validDate(v) {'),b=s.indexOf('function log(',a);
const c=s.indexOf('function runSearch() {'),d=s.indexOf('function refreshPreview()',c);
const e=s.indexOf("$('#goai-copy').onclick=async()=>{"),f=s.indexOf("\n$$('[data-tab]')",e);
assert.ok(a>=0&&b>a&&c>=0&&d>c&&e>=0&&f>e);
function fixture(after,before){
 const defaults={country:'www.google.com.tr'},state={q:'controlled',logic:[],operator:[],site:'',urlPath:'',exclude:'',filetype:'',after,before,country:defaults.country,mode:'14',filters:['pws=0']};
 const opened=[],copied=[],explained=[],button={};
 const ctx={state,defaults,panelFilterMode:false,input:{focus:()=>{},style:{}},$:()=>button,navigator:{clipboard:{writeText:async t=>copied.push(t)}},setTimeout:()=>{},googleUrl:q=>'https://www.google.com/search?'+new URLSearchParams({q}),openUrl:(...args)=>opened.push(args),explain:(...args)=>explained.push(args)};
 vm.createContext(ctx);vm.runInContext(s.slice(a,b)+'\n'+s.slice(c,d)+'\n'+s.slice(e,f)+'\nthis.search=runSearch;',ctx);
 return {state,opened,copied,explained,search:ctx.search,copy:()=>button.onclick()};
}
test('reversed search date range blocks search and copy without clearing fields',async()=>{
 const f=fixture('2027-02-10','2027-02-08');f.search();await f.copy();
 assert.equal(f.opened.length,0);assert.equal(f.copied.length,0);
 assert.equal(f.state.after,'2027-02-10');assert.equal(f.state.before,'2027-02-08');
 assert.match(f.explained.at(-1)[0],/tarih/i);
});
test('nonempty invalid restored dates are reported instead of silently dropping filter',async()=>{
 for(const [a,b] of [['2027-02-30',''],['','not-a-date']]){
  const f=fixture(a,b);f.search();await f.copy();
  assert.equal(f.opened.length,0);assert.equal(f.copied.length,0);
  assert.match(f.explained.at(-1)[0],/tarih/i);
 }
});
test('valid ordered and open-ended date searches and copied queries remain unchanged',async()=>{
 for(const [a,b] of [['2027-02-08','2027-02-10'],['2027-02-08',''],['','2027-02-10'],['','']]){
  const f=fixture(a,b);f.search();await f.copy();
  assert.equal(f.opened.length,1);assert.equal(f.copied.length,1);
  const q=new URL(f.opened[0][0]).searchParams.get('q');
  assert.equal(q,['controlled',a?'after:'+a:'',b?'before:'+b:''].filter(Boolean).join(' '));assert.equal(f.copied[0],q);
 }
});
test('correcting invalid dates allows immediate search and copy',async()=>{
 const f=fixture('2027-02-10','2027-02-08');f.search();await f.copy();assert.equal(f.opened.length,0);
 f.state.before='2027-02-12';f.search();await f.copy();assert.equal(f.opened.length,1);assert.equal(f.copied[0],'controlled after:2027-02-10 before:2027-02-12');
});
