const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const panel=fs.readFileSync('src/panel.js','utf8');
const marker="input.addEventListener('keydown',e=>{",start=panel.indexOf(marker),end=panel.indexOf("\n});",start);
assert.ok(start>=0&&end>start);
const handler=panel.slice(start+marker.length,end);
for(const mode of [true,false]){
 for(const [name,event,ordinary] of [
  ['composing Enter',{key:'Enter',isComposing:true,keyCode:13},false],
  ['legacy IME processing Enter',{key:'Enter',isComposing:false,keyCode:229},false],
  ['ordinary Enter',{key:'Enter',isComposing:false,keyCode:13},true],
  ['other key',{key:'a',isComposing:false,keyCode:65},false]
 ]){
  test((mode?'panel':'Google')+' mode: '+name,()=>{
   let submits=0,prevents=0;
   const fixture={panelFilterMode:mode,submitSharedSearch:()=>submits++,e:{...event,preventDefault:()=>prevents++}};
   vm.runInNewContext(handler,fixture);
   assert.equal(submits,ordinary&&!mode?1:0);
   assert.equal(prevents,ordinary?1:0);
  });
 }
}
