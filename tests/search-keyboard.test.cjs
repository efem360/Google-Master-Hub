const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const panel=fs.readFileSync('src/panel.js','utf8');
function fixture(){
 let keydown,searches=0;
 const input={addEventListener:(name,fn)=>{assert.equal(name,'keydown');keydown=fn;}};
 const code=panel.slice(panel.indexOf("input.addEventListener('keydown'"),panel.indexOf("$('#goai-search').onclick=runSearch;"));
 vm.runInNewContext(code,{input,runSearch:()=>searches++});
 return {key:event=>keydown(event),count:()=>searches};
}
test('confirming an IME candidate with Enter does not start a search',()=>{
 const f=fixture();f.key({key:'Enter',isComposing:true,keyCode:13});assert.equal(f.count(),0);
});
test('legacy IME processing key is treated as composition even if isComposing is false',()=>{
 const f=fixture();f.key({key:'Enter',isComposing:false,keyCode:229});assert.equal(f.count(),0);
});
test('ordinary Enter after composition still submits the completed query',()=>{
 const f=fixture();f.key({key:'Enter',isComposing:false,keyCode:13});assert.equal(f.count(),1);
});
test('other keys do not open search',()=>{
 const f=fixture();f.key({key:'a',isComposing:false,keyCode:65});f.key({key:'Escape',isComposing:true,keyCode:27});assert.equal(f.count(),0);
});
