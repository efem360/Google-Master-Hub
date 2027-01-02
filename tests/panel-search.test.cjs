const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const src=fs.readFileSync('src/panel.js','utf8');
const start=src.indexOf('function applyPanelSearch() {');
const end=src.indexOf("\npanelSearch.addEventListener",start);
assert.ok(start>0&&end>start);
function fixture(){
 class E{
  constructor(tag,cls='',text='',attrs={},children=[]){
   this.tag=tag;this.cls=cls.split(' ').filter(Boolean);this.text=text;this.attrs=attrs;this.children=children;this.hidden=false;
   this.classList={contains:k=>this.cls.includes(k)};children.forEach(c=>c.parentElement=this);
  }
  get textContent(){return [this.text,...this.children.map(c=>c.textContent)].join(' ');}
  get innerText(){return this.hidden?'':[this.text,...this.children.map(c=>c.innerText)].join(' ');}
  get nextElementSibling(){const p=this.parentElement;return p?.children[p.children.indexOf(this)+1]??null;}
  get previousElementSibling(){const p=this.parentElement;return p?.children[p.children.indexOf(this)-1]??null;}
  getAttribute(k){return this.attrs[k]??null;}
  contains(el){return el===this||this.children.some(c=>c.contains(el));}
  matches(s){const [tag,...classes]=s.split('.');return (!tag||tag===this.tag)&&classes.every(k=>this.cls.includes(k));}
  querySelectorAll(s){const selectors=s.split(',');const all=[];const walk=e=>{for(const c of e.children){if(selectors.some(x=>c.matches(x)))all.push(c);walk(c);}};walk(this);return all;}
  querySelector(s){if(s===':scope > summary')return this.children.find(c=>c.tag==='summary')??null;return this.querySelectorAll(s)[0]??null;}
  closest(s){for(let e=this;e;e=e.parentElement)if(e.matches(s))return e;return null;}
 }
 const e=(...a)=>new E(...a);
 const gmail=e('button','goai-choice','Gmail',{title:'E-posta gönder'});
 const contacts=e('button','goai-choice','Kişiler');
 const drive=e('button','goai-choice','Drive');
 const mailTitle=e('div','goai-title','E-posta araçları');
 const mailGrid=e('div','goai-grid','',{},[gmail,contacts]);
 const driveGrid=e('div','goai-grid','',{},[drive]);
 const apps=e('details','goai-drawer','',{},[e('summary','','Google uygulamaları'),mailTitle,mailGrid,e('div','goai-title','Dosyalar'),driveGrid]);
 const hotel=e('details','goai-drawer','',{},[e('summary','','Otel ara'),e('label','','Çıkış tarihi'),e('input','goai-input','',{placeholder:'Konaklama bölgesi'})]);
 const day=e('details','goai-day-drawer','',{},[e('summary','','01.01.2027'),e('div','goai-history','Ankara hava durumu')]);
 const history=e('details','goai-drawer','',{},[e('summary','','Arama geçmişi'),day]);
 const panelContent=e('main','','',{},[apps,hotel,history]);
 const panelSearch={value:''};
 const sandbox={panelContent,panelSearch};vm.createContext(sandbox);vm.runInContext(src.slice(start,end)+'\nglobalThis.apply=applyPanelSearch;',sandbox);
 return {apps,hotel,history,day,record:day.children[1],gmail,contacts,drive,mailGrid,driveGrid,mailTitle,
  search:val=>{panelSearch.value=val;sandbox.apply();}};
}
test('form-only tools remain discoverable by visible field label',()=>{
 const f=fixture();f.search('çıkış tarihi');assert.equal(f.hotel.hidden,false);assert.equal(f.apps.hidden,true);
});
test('form placeholder is searchable even when summary has different words',()=>{
 const f=fixture();f.search('konaklama bölgesi');assert.equal(f.hotel.hidden,false);assert.equal(f.apps.hidden,true);
});
test('category summary match reveals its actual choices and groups',()=>{
 const f=fixture();f.search('Google uygulamaları');
 assert.equal(f.apps.hidden,false);assert.equal(f.gmail.hidden,false);assert.equal(f.contacts.hidden,false);
 assert.equal(f.drive.hidden,false);assert.equal(f.mailGrid.hidden,false);
});
test('group heading reveals all members of that group without unrelated choices',()=>{
 const f=fixture();f.search('E-posta araçları');
 assert.equal(f.apps.hidden,false);assert.equal(f.gmail.hidden,false);assert.equal(f.contacts.hidden,false);assert.equal(f.drive.hidden,true);
});
test('a date match keeps that day and its history entries visible',()=>{
 const f=fixture();f.search('01.01.2027');assert.equal(f.history.hidden,false);assert.equal(f.day.hidden,false);assert.equal(f.record.hidden,false);
});
test('changing search text restores previously hidden matching choices',()=>{
 const f=fixture();f.search('Gmail');assert.equal(f.gmail.hidden,false);assert.equal(f.drive.hidden,true);f.search('Drive');
 assert.equal(f.gmail.hidden,true);assert.equal(f.drive.hidden,false);assert.equal(f.driveGrid.hidden,false);
 f.search('');assert.equal(f.gmail.hidden,false);assert.equal(f.contacts.hidden,false);assert.equal(f.hotel.hidden,false);
});
test('choice metadata is searchable without displaying unrelated groups',()=>{
 const f=fixture();f.search('E-posta gönder');assert.equal(f.gmail.hidden,false);assert.equal(f.contacts.hidden,true);assert.equal(f.drive.hidden,true);
});
