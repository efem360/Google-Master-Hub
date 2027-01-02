const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('src/panel.js','utf8');
const start=source.indexOf('  function exportHistory(');
const end=source.indexOf('// Seçilen tarihin kayıtlarını CSV veya TXT olarak indir',start);
assert.ok(start>=0&&end>start);
function setup(){
 let payload,download,alerts=0;
 const anchor={click(){download=this.download;},remove(){}};
 const ctx={Blob:class{constructor(parts){payload=parts.join('');}},URL:{createObjectURL:()=> 'blob:fixture',revokeObjectURL(){}},document:{createElement:()=>anchor,body:{appendChild(){}}},setTimeout:()=>{},alert:()=>alerts++};
 vm.createContext(ctx);vm.runInContext(source.slice(start,end)+'\nglobalThis.run=exportHistory;',ctx);
 return {run:(format,records)=>{ctx.run(format,records,'fixture','History');return {payload,download,alerts};}};
}
const search={type:'search',date:'01.01.2027 12:00',label:'controlled search',url:'https://www.google.com/search?q=fixture'};
const translation={type:'translate',date:'01.01.2027 12:01',label:'Çeviri: tr → en',sourceLang:'tr',targetLang:'en',sourceText:'synthetic translation input',translatedText:'synthetic translated output',copyText:'synthetic translated output',url:''};
const currency={type:'currency',date:'01.01.2027 12:02',label:'Döviz dönüşümü',amount:'10',from:'USD',converted:'350',to:'TRY',currencySource:'Controlled source',currencyType:'Alış',url:''};
test('CSV exports both sides of a saved translation with language context',()=>{
 const r=setup().run('csv',[translation]);
 assert.match(r.payload,/synthetic translation input/);assert.match(r.payload,/synthetic translated output/);
 assert.match(r.payload,/tr → en/);assert.equal(r.download,'fixture.csv');
});
test('TXT exports translation contents and local currency result and source',()=>{
 const r=setup().run('txt',[translation,currency]);
 for(const text of ['synthetic translation input','synthetic translated output','10 USD','350 TRY','Controlled source'])assert.ok(r.payload.includes(text),text);
 assert.equal(r.download,'fixture.txt');
});
test('CSV exports local currency amount/result even when the recorded label is generic',()=>{
 const r=setup().run('csv',[currency]);
 for(const text of ['10 USD','350 TRY','Controlled source'])assert.ok(r.payload.includes(text),text);
});
test('standard search label and link remain in both exports, and empty lists do not download',()=>{
 for(const fmt of ['csv','txt']){const r=setup().run(fmt,[search]);assert.match(r.payload,/controlled search/);assert.match(r.payload,/https:\/\/www.google.com\/search\?q=fixture/);}
 const empty=setup().run('csv',[]);assert.equal(empty.download,undefined);assert.equal(empty.alerts,1);
});

test('quoted spreadsheet text stays plain while TXT retains literal content',()=>{
 const fixture={...translation,sourceText:'=2+2',translatedText:'quoted "text"'};
 const csv=setup().run('csv',[fixture]).payload,txt=setup().run('txt',[fixture]).payload;
 assert.ok(csv.includes("'=2+2"));assert.ok(csv.includes('quoted ""text""'));assert.ok(txt.includes('Girdi: =2+2'));
});

test('new history columns retain the owner CSV literal guard including hidden and fullwidth starts',()=>{
 const t={...translation,sourceText:'\u200B=1+1',translatedText:'＝1+1',sourceLang:'=1+1',targetLang:''};
 const c={...currency,currencySource:'\ttext',currencyType:'＠example'};
 const csv=setup().run('csv',[t,c]).payload;
 for(const term of ["'\u200B=1+1","'＝1+1","'=1+1","'\ttext","'＠example"])assert.ok(csv.includes(term),term);
});
test('saved legacy translation fallback and zero currency values remain distinguishable',()=>{
 const t={...translation,translatedText:'',copyText:'legacy result'};
 const c={...currency,amount:0,converted:0};
 for(const format of ['csv','txt']){
  const result=setup().run(format,[t,c]).payload;
  for(const term of ['legacy result','0 USD','0 TRY'])assert.ok(result.includes(term),term);
 }
});
