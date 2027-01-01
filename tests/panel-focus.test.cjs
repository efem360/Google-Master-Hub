const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('src/panel.js','utf8');
const start=source.indexOf("$('#goai-launch').onclick=");
const end=source.indexOf("$('#goai-ui-apply').onclick=",start);
assert.ok(start>=0&&end>start);
const flow=source.slice(start,end);
function fixture(){
 const outside={name:'website'},doc={activeElement:outside};
 const makeEl=name=>{const set=new Set(),attrs={};return {name,attrs,classList:{add:k=>set.add(k),remove:k=>set.delete(k),contains:k=>set.has(k)},setAttribute:(k,v)=>attrs[k]=String(v),focus(){doc.activeElement=this;}}};
 const launch=makeEl('launcher'),input=makeEl('query'),min=makeEl('minimize'),close=makeEl('close'),panel=makeEl('panel');
 launch.attrs['aria-expanded']='false';
 panel.contains=el=>[input,min,close,panel].includes(el);
 const els={'#goai-launch':launch,'#goai-close':close,'#goai-min':min};
 const sandbox={panel,input,document:doc,$:k=>els[k]};
 vm.createContext(sandbox);vm.runInContext(flow+'\nglobalThis.closePanel=closePanel;',sandbox);
 return {doc,launch,input,min,close,panel,outside,sandbox};
}
test('opened panel focuses its query and reports expanded state',()=>{
 const f=fixture();f.launch.onclick();
 assert.ok(f.panel.classList.contains('open'));assert.equal(f.doc.activeElement,f.input);
 assert.equal(f.launch.attrs['aria-expanded'],'true');
});
test('closing from panel focus returns focus to the visible launcher',()=>{
 const f=fixture();f.launch.onclick();f.close.focus();f.close.onclick({target:f.close});
 assert.ok(!f.panel.classList.contains('open'));assert.ok(!f.launch.classList.contains('goai-hidden'));
 assert.equal(f.doc.activeElement,f.launch);assert.equal(f.launch.attrs['aria-expanded'],'false');
});
test('closing through global shortcut preserves focus when already outside panel',()=>{
 const f=fixture();f.launch.onclick();f.doc.activeElement=f.outside;f.sandbox.closePanel();
 assert.equal(f.doc.activeElement,f.outside);
});
test('launcher, section, minimize and close controls have meaningful accessible names and relationships',()=>{
 assert.match(source,/<button[^>]*id="goai-launch"[^>]*aria-label="[^"]+"[^>]*aria-controls="goai-panel"[^>]*aria-expanded="false"/);
 assert.match(source,/<section[^>]*id="goai-panel"[^>]*aria-label="[^"]+"/);
 assert.match(source,/<button[^>]*id="goai-min"[^>]*aria-label="[^"]+"/);
 assert.match(source,/<button[^>]*id="goai-close"[^>]*aria-label="[^"]+"/);
});
