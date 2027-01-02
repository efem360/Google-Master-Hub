const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync('src/panel.js','utf8');
const single=src.slice(src.indexOf("  $$('[data-delete]')"),src.indexOf('// Geçmiş kaydındaki bağlantıyı aç'));
const daily=src.slice(src.indexOf("  $$('[data-day-delete]')"),src.indexOf('// Genel ve günlük geçmişi'));
function fixture(allow=true){
 const state={tab:'tools',uiLanguage:'en',history:[{date:'01.01.2027 10:00'},{date:'01.01.2027 11:00'},{date:'31.12.2026 12:00'}]};
 let drawer={open:true},saved=0,label='Email and Contacts',renders=0;
 const individual={dataset:{delete:'0'}},day={dataset:{dayDelete:'01.01.2027'}},scrollArea={scrollTop:73};
 const sandbox={state,scrollArea,$:()=>drawer,$$:s=>s.includes('day-delete')?[day]:[individual],
  save(){saved++},confirm:()=>allow,
  renderTools(){label='E-posta ve Kişiler';drawer={open:false};scrollArea.scrollTop=0;renders++},
  render(){sandbox.renderTools();label=state.uiLanguage==='en'?'Email and Contacts':'E-posta ve Kişiler';}
 };
 vm.createContext(sandbox);vm.runInContext(single+'\n'+daily,sandbox);
 return {state,individual,day,scrollArea,read:()=>({label,open:drawer.open,saved,renders})};
}
test('deleting one history item retains the selected UI language and drawer state',()=>{
 const f=fixture();f.individual.onclick();
 assert.equal(f.state.history.length,2);
 assert.deepEqual(f.read(),{label:'Email and Contacts',open:true,saved:1,renders:1});
 assert.equal(f.scrollArea.scrollTop,73);
});
test('deleting one history day preserves other days and the selected UI language',()=>{
 const f=fixture();f.day.onclick();
 assert.equal(f.state.history.length,1);assert.equal(f.state.history[0].date,'31.12.2026 12:00');
 assert.deepEqual(f.read(),{label:'Email and Contacts',open:true,saved:1,renders:1});
 assert.equal(f.scrollArea.scrollTop,73);
});
test('cancelling a day deletion preserves data and current UI',()=>{
 const f=fixture(false);f.day.onclick();
 assert.equal(f.state.history.length,3);assert.deepEqual(f.read(),{label:'Email and Contacts',open:true,saved:0,renders:0});
});
