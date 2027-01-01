const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const panel=fs.readFileSync('src/panel.js','utf8');
const start=panel.indexOf("  $('#goai-hotel-search').onclick=()=>{");
assert.ok(start>=0);
const end=panel.indexOf('\n  };',start);
assert.ok(end>start);
const hotelFlow=panel.slice(start,end+5);
const dateStart=panel.indexOf('function validDate(');
const dateEnd=panel.indexOf('\n}',dateStart);
const fixtureClock=new Date(2027,0,1,12);
class TravelFixtureDate extends Date {constructor(...args){super(...(args.length?args:[fixtureClock.getTime()]));}}
function fixture(checkin,checkout,city='Ankara'){
 const state={hotelCity:city,hotelCheckin:checkin,hotelCheckout:checkout,hotelGuests:'2',hotelCurrency:'TRY'},opened=[],explanations=[],button={};
 const sandbox={Date:TravelFixtureDate,state,$:()=>button,URLSearchParams,explain:(...a)=>explanations.push(a),openUrl:(...a)=>opened.push(a)};
 vm.createContext(sandbox);
 vm.runInContext(panel.slice(dateStart,dateEnd+2)+'\n'+hotelFlow,sandbox);
 return {run:()=>button.onclick(),opened,explanations};
}
test('hotel checkout before check-in is rejected without opening a page',()=>{
 const f=fixture('2027-02-08','2027-02-07');f.run();
 assert.equal(f.opened.length,0);
 assert.match(f.explanations[0][0],/tarih/i);
});
test('same-day hotel checkout is rejected',()=>{
 const f=fixture('2027-02-08','2027-02-08');f.run();
 assert.equal(f.opened.length,0);
});
test('valid dates and optional undated search stay available',()=>{
 for(const [from,to] of [['2027-02-08','2027-02-10'],['','']]){
  const f=fixture(from,to);f.run();assert.equal(f.opened.length,1);
  const url=new URL(f.opened[0][0]);
  assert.equal(url.hostname,'www.google.com');
  assert.equal(url.pathname,'/travel/search');
  assert.equal(url.searchParams.get('q'),'Ankara');
  assert.equal(url.searchParams.get('checkin'),from||null);
  assert.equal(url.searchParams.get('checkout'),to||null);
 }
});
test('invalid nonempty calendar date is rejected',()=>{
 const f=fixture('2027-02-30','2027-03-02');f.run();assert.equal(f.opened.length,0);
});
