const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const panel=fs.readFileSync('src/panel.js','utf8');
function fixture(record){
 const history=[{date:'01.01.2027 12:00',label:'Synthetic record',...record}];
 const map=new Map(),copied=[],alerts=[],timers=[];
 const button={dataset:{copyLink:'0'},textContent:'⧉',title:'',isConnected:true};
 const $=key=>{if(!map.has(key))map.set(key,{innerHTML:''});return map.get(key)};
 const sandbox={state:{history},scrollArea:{scrollTop:0},$,
  $$:selector=>selector==='[data-copy-link]'?[button]:[],esc:String,
  historyLabelHtml:h=>h.label,DEVELOPER_EMAIL:'',
  navigator:{clipboard:{writeText:async t=>copied.push(t)}},window:{isSecureContext:true},
  alert:t=>alerts.push(t),setTimeout:f=>timers.push(f)};
 vm.createContext(sandbox);
 const start=panel.indexOf('function historyCopyValue(');
 const code=panel.slice(start>=0?start:panel.indexOf('function renderTools()'),panel.indexOf('// Aynı Anda Tek İşlem Baloncuğu Açık Olsun - Geçmişte'));
 vm.runInContext(code+'\nrenderTools();',sandbox);
 return {button,copied,alerts,timers,html:$('#goai-content').innerHTML,click:()=>button.onclick()};
}
test('local currency history copies the saved converted amount and currency',async()=>{
 const f=fixture({type:'currency',amount:'10,00',from:'USD',converted:'300,00',to:'TRY',url:'',copyText:''});
 assert.match(f.html,/title="Sonucu kopyala"/);
 await f.click();assert.deepEqual(f.copied,['300,00 TRY']);
 assert.equal(f.button.textContent,'✓');f.timers[0]();assert.equal(f.button.title,'Sonucu kopyala');
});
test('zero result is also a valid saved conversion',async()=>{
 const f=fixture({type:'currency',converted:'0,00',to:'JPY',url:''});
 await f.click();assert.deepEqual(f.copied,['0,00 JPY']);
});
test('Google currency and search history still copy their URLs',async()=>{
 for(const type of ['currency','search']){
  const url='https://www.google.com/search?q=fixture';const f=fixture({type,url});
  await f.click();assert.deepEqual(f.copied,[url]);assert.match(f.html,/title="Bağlantıyı kopyala"/);
 }
});
test('translation history continues copying its recorded result',async()=>{
 const f=fixture({type:'translate',copyText:'Synthetic text',url:''});
 await f.click();assert.deepEqual(f.copied,['Synthetic text']);assert.match(f.html,/title="Çeviriyi kopyala"/);
});
test('incomplete records do not display a copy control without usable data',async()=>{
 const f=fixture({type:'currency',converted:'',to:'TRY',url:''});
 assert.doesNotMatch(f.html,/data-copy-link="0"/);
 await f.click();assert.deepEqual(f.copied,[]);
});
