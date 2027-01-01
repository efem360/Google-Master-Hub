const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const panel=fs.readFileSync('src/panel.js','utf8');
const start=panel.indexOf("  const buildFlightUrl = () => {"),end=panel.indexOf("  $('#goai-hotel-search').onclick",start);
const ds=panel.indexOf('function validDate('),de=panel.indexOf('\n}',ds);
assert.ok(start>=0&&end>start&&ds>=0&&de>ds);
const fixtureClock=new Date(2027,0,1,12);
class TravelFixtureDate extends Date {constructor(...args){super(...(args.length?args:[fixtureClock.getTime()]));}}
function fixture(from,to,type='roundtrip',departure='2027-02-08',returning='2027-02-08'){
 const fields=new Map(Object.entries({'#goai-flight-from':{value:from},'#goai-flight-to':{value:to},'#goai-flight-date':{value:departure},'#goai-return-date':{value:returning},'#goai-flight-passengers':{value:'2'},'#goai-flight-class':{value:'BUSINESS'},'#goai-flight-language':{value:'en'},'#goai-flight-location':{value:'GB'},'#goai-flight-currency':{value:'EUR'},'#goai-flight-search':{},'#goai-flight-copy':{}}));
 const state={flightTripType:type},opened=[],copied=[],explained=[];
 const sandbox={Date:TravelFixtureDate,state,$:id=>fields.get(id),URLSearchParams,save:()=>{},explain:(...a)=>explained.push(a),openUrl:(...a)=>opened.push(a),navigator:{clipboard:{writeText:async url=>copied.push(url)}},window:{isSecureContext:true}};
 vm.createContext(sandbox);vm.runInContext(panel.slice(ds,de+2)+'\n'+panel.slice(start,end),sandbox);
 return {state,opened,copied,explained,fields,search:()=>fields.get('#goai-flight-search').onclick(),copy:()=>fields.get('#goai-flight-copy').onclick()};
}
test('identical origin and destination are rejected for both search and copy',async()=>{
 const f=fixture('ESB','ESB');f.search();await f.copy();
 assert.equal(f.opened.length,0);assert.equal(f.copied.length,0);
 assert.match(f.explained.at(-1)[0],/aynı/i);
 assert.equal(f.fields.get('#goai-flight-from').value,'ESB');
 assert.equal(f.fields.get('#goai-flight-to').value,'ESB');
});
test('identical normalized city or airport text is rejected without assuming aliases',async()=>{
 for(const [from,to] of [['  IST ','ist'],['İSTANBUL','istanbul'],['New  York','new york']]){
  const f=fixture(from,to,'oneway');f.search();await f.copy();
  assert.equal(f.opened.length,0);assert.equal(f.copied.length,0);
 }
});
test('different airports and same-day return remain valid, with all existing options',async()=>{
 const f=fixture('IST','SAW');f.search();await f.copy();
 assert.equal(f.opened.length,1);assert.equal(f.copied[0],f.opened[0][0]);
 const url=new URL(f.opened[0][0]);
 assert.equal(url.pathname,'/travel/flights');assert.equal(url.searchParams.get('q'),'Flights from IST to SAW');
 for(const [k,v] of Object.entries({d:'2027-02-08',r:'2027-02-08',adults:'2',cabin:'BUSINESS',hl:'en',gl:'GB',curr:'EUR'}))assert.equal(url.searchParams.get(k),v);
});
test('one-way ignores hidden return, missing locations and reversed roundtrip remain invalid',async()=>{
 const f=fixture('ESB','IST','oneway','2027-02-08','2027-02-01');f.search();await f.copy();
 assert.equal(new URL(f.opened[0][0]).searchParams.has('r'),false);
 for(const invalid of [fixture('','IST'),fixture('ESB','IST','roundtrip','2027-02-08','2027-02-07')]){invalid.search();await invalid.copy();assert.equal(invalid.opened.length,0);assert.equal(invalid.copied.length,0);}
});
