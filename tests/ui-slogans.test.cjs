const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/panel.js','utf8');
const a=source.indexOf('const slogans = ['),b=source.indexOf("const panel = $('#goai-panel');",a);
assert.ok(a>=0&&b>a);
function fixture(lang,dict){
 const el={textContent:'Her pikselinde alın teri var.'};
 let tick;
 const ctx={root:{querySelector:()=>el},state:{uiLanguage:lang},activeUiDictionary:dict,setInterval(fn){tick=fn;}};
 vm.createContext(ctx);vm.runInContext(source.slice(a,b),ctx);
 return {el,ctx,tick:()=>tick(),originals:vm.runInContext('slogans.slice()',ctx)};
}
test('timer rotates localized slogans instead of reverting to Turkish',()=>{
 const f=fixture('en',{'Her pikselinde alın teri var.':'Crafted with care.','Satır satır işlendi.':'Line by line.'});
 for(let i=0;i<16;i++){f.tick();assert.ok(['Crafted with care.','Line by line.'].includes(f.el.textContent));}
});
test('old partial dictionary retains its available translated slogan',()=>{
 const f=fixture('en',{'Her pikselinde alın teri var.':'Crafted with care.'});
 for(let i=0;i<16;i++){f.tick();assert.equal(f.el.textContent,'Crafted with care.');}
});
test('Turkish still rotates through the original slogans and empty pack safely falls back',()=>{
 const f=fixture('tr',{'Satır satır işlendi.':'Line by line.'});
 f.tick();assert.equal(f.el.textContent,f.originals[1]);
 f.ctx.state.uiLanguage='en';f.ctx.activeUiDictionary={'Satır satır işlendi.':'   '};
 f.tick();assert.ok(f.originals.includes(f.el.textContent));
});
test('catalog adds every canonical slogan rather than the currently rendered slogan',()=>{
 const cat=source.slice(source.indexOf('function collectPanelStrings()'),source.indexOf('function gmTranslateRequest('));
 assert.ok(cat.includes('slogans.forEach(value=>strings.add(value))'));
 assert.ok(cat.includes('#goai-dynamic-slogan'));
});
