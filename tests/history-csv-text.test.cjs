const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/panel.js','utf8');
const start=source.indexOf('  function exportHistory(');
const end=source.indexOf('// Seçilen tarihin kayıtlarını CSV veya TXT olarak indir',start);
assert.ok(start>=0&&end>start);
function fixture(records,format='csv',heading='Test'){
  const captures=[],notices=[];
  const document={body:{appendChild(){}},createElement:()=>({click(){},remove(){}})};
  const sandbox={Blob:class {constructor(parts,options){captures.push({text:parts.join(''),type:options.type});}},URL:{createObjectURL:()=> 'blob:fixture',revokeObjectURL(){}},document,alert(){throw Error("Unexpected alert")},explain:(...args)=>notices.push(args),setTimeout:()=>0};
  vm.runInNewContext(source.slice(start,end)+'\n globalThis.exported=exportHistory;',sandbox);
  sandbox.exported(format,records,'fixture',heading);
  return captures[0]||{notices};
}
function parse(text){
  const rows=[];let row=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];if(i===0&&c==='\uFEFF')continue;
    if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else quoted=false;}else cell+=c;}
    else if(c==='"')quoted=true;else if(c===';'){row.push(cell);cell='';}
    else if(c==='\r'&&text[i+1]==='\n'){row.push(cell);rows.push(row);row=[];cell='';i++;}
    else cell+=c;
  }
  if(cell||row.length){row.push(cell);rows.push(row);}
  return rows;
}
const record=(label,url='https://www.google.com/?q=example')=>({date:'02.01.2027 06:10',label,url});
test('formula-like search cells receive literal text marker, including hidden whitespace and fullwidth',()=>{
  const terms=['=1+1','+1+1','-1+1','@example','  =1+1','\t=1+1','\r=1+1','\n=1+1','\u200B=1+1','\uFEFF+1+1','＝1+1','＋1+1','－1+1','＠example'];
  const rows=parse(fixture(terms.map(v=>record(v))).text).slice(3);
  assert.equal(rows.length,terms.length);
  for(let i=0;i<terms.length;i++)assert.equal(rows[i][2],"'"+terms[i]);
});
test('all CSV cells are quoted and literal-marked without delimiter or newline breakout',()=>{
  const rec=record('";=1+1\nquoted"','=1+1');
  const rows=parse(fixture([rec],'csv','+1+1').text);
  assert.equal(rows[0][0],"'+1+1");
  assert.deepEqual(rows[3],['02.01.2027','06:10',rec.label,"'=1+1"]);
});
test('ordinary Unicode, quote and semicolon search text remains unchanged',()=>{
  const labels=['Ankara "müze"','Türkçe; 日本語','a+b','foo@example.com',"'already literal"];
  const rows=parse(fixture(labels.map(v=>record(v))).text).slice(3);
  assert.deepEqual(rows.map(v=>v[2]),labels);
});
test('export never mutates history and TXT retains exact original terms',()=>{
  const records=[record('=1+1'),record('Ankara "müze"')];const snapshot=JSON.stringify(records);
  fixture(records);
  const txt=fixture(records,'txt');
  assert.equal(JSON.stringify(records),snapshot);
  assert.equal(txt.type,'text/plain;charset=utf-8');
  assert.ok(txt.text.includes('Arama: =1+1'));
  assert.ok(txt.text.includes('Arama: Ankara "müze"'));
  assert.ok(!txt.text.includes("Arama: '=1+1"));
});
test('CSV retains UTF-8 BOM, semicolon header and CRLF rows',()=>{
  const csv=fixture([record('ordinary')]);
  assert.equal(csv.type,'text/csv;charset=utf-8');
  assert.ok(csv.text.startsWith('\uFEFF"Test"\r\n\r\n"Tarih";"Saat";"Arama";"URL"\r\n'));
});

test('empty export provides inline guidance without modal or file',()=>{const f=fixture([]);assert.equal(f.text,undefined);assert.match(f.notices[0][0],/kayıt bulunamadı/);});
