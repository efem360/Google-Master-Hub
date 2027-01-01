const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),src=fs.readFileSync('src/panel.js','utf8');
const ds=src.indexOf('function validDate('),de=src.indexOf('\n}',ds)+2;
const fs0=src.indexOf('  const buildFlightUrl = () => {'),hs=src.indexOf("  $('#goai-hotel-search').onclick",fs0),he=src.indexOf('\n  };',hs)+5;
const date=new Date(2027,0,1,12,0);
class FixtureDate extends Date { constructor(...args){super(...(args.length?args:[date.getTime()]));} }
function fixture({departure='2027-01-01',returning='2027-01-02',checkin='2027-01-01',checkout='2027-01-02',trip='roundtrip'}={}){
 const fields=new Map(Object.entries({'#goai-flight-from':{value:'ESB'},'#goai-flight-to':{value:'IST'},'#goai-flight-date':{value:departure},'#goai-return-date':{value:returning},'#goai-flight-passengers':{value:'1'},'#goai-flight-class':{value:'ECONOMY'},'#goai-flight-language':{value:'tr'},'#goai-flight-location':{value:'TR'},'#goai-flight-currency':{value:'TRY'},'#goai-flight-search':{},'#goai-flight-copy':{},'#goai-hotel-search':{}}));
 const state={flightTripType:trip,hotelCity:'Ankara',hotelCheckin:checkin,hotelCheckout:checkout,hotelGuests:'2',hotelCurrency:'TRY'},opened=[],copied=[],explanations=[];
 const sandbox={Date:FixtureDate,state,$:s=>fields.get(s),URLSearchParams,save(){},explain:(...args)=>explanations.push(args),openUrl:(...a)=>opened.push(a),navigator:{clipboard:{writeText:async url=>copied.push(url)}},window:{isSecureContext:true}};
 vm.createContext(sandbox);vm.runInContext(src.slice(ds,de)+'\n'+src.slice(fs0,he),sandbox);
 return {opened,copied,explanations,flight:()=>fields.get('#goai-flight-search').onclick(),copy:()=>fields.get('#goai-flight-copy').onclick(),hotel:()=>fields.get('#goai-hotel-search').onclick()};
}
test('past flight departures are blocked for search and copy',async()=>{
 const f=fixture({departure:'2026-12-31',returning:'2027-01-03'});f.flight();await f.copy();
 assert.equal(f.opened.length,0);assert.equal(f.copied.length,0);assert.match(f.explanations.at(-1)[0],/geçmiş/i);
});
test('past hotel check-in or check-out is blocked even if other date is omitted',()=>{
 for(const dates of [{checkin:'2026-12-31',checkout:'2027-01-02'},{checkin:'',checkout:'2026-12-31'}]){
  const f=fixture(dates);f.hotel();assert.equal(f.opened.length,0);assert.match(f.explanations.at(-1)[0],/geçmiş/i);
 }
});
test('today and future dates, same-day return and undated hotel are still allowed',async()=>{
 const f=fixture({returning:'2027-01-01',checkin:'',checkout:''});f.flight();await f.copy();f.hotel();
 assert.equal(f.opened.length,2);assert.equal(f.copied.length,1);
 const flight=new URL(f.opened[0][0]);assert.equal(flight.searchParams.get('d'),'2027-01-01');assert.equal(flight.searchParams.get('r'),'2027-01-01');
 const hotel=new URL(f.opened[1][0]);assert.equal(hotel.searchParams.get('checkin'),null);assert.equal(hotel.searchParams.get('checkout'),null);
 const one=fixture({departure:'2027-01-02',returning:'2026-12-31',trip:'oneway',checkin:'2027-01-02',checkout:'2027-01-03'});one.flight();one.hotel();assert.equal(one.opened.length,2);assert.equal(new URL(one.opened[0][0]).searchParams.get('r'),null);
});
