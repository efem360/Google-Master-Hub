const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const src=fs.readFileSync('src/panel.js','utf8');
function fixture(mode='14'){
  const buttons=['images','news','video','shopping','books','weather','maps'].map(tactic=>({dataset:{tactic}}));
  const opened=[];
  const state={q:'synthetic teaching',country:'www.google.com.tr',resultLanguage:'lang_tr',filters:['pws=0','tbs=li:1','tbs=qdr:w'],mode};
  const sandbox={state,URLSearchParams,enc:encodeURIComponent,esc:String,
    $:()=>({}),$$:selector=>selector==='[data-tactic]'?buttons:[],
    openUrl:(url,label,meta)=>opened.push({url,label,meta}),explain:()=>{}};
  vm.createContext(sandbox);
  const segment=(start,end)=>src.slice(src.indexOf(start),src.indexOf(end));
  vm.runInContext(segment('const tactics = [','const dorkPresets = [')+
    segment('const football = [','const countries = [')+
    segment('const countries = [','const resultLanguages = [')+
    segment('function countrySettings()','function validDate(')+
    segment('function renderTactics()','function renderTranslate()')+
    '\nrenderTactics();globalThis.normalUrl=googleUrl;',sandbox);
  return {opened,state,normalUrl:sandbox.normalUrl,click:tactic=>buttons.find(b=>b.dataset.tactic===tactic).onclick()};
}
for(const [tactic,tbm] of [['images','isch'],['news','nws'],['video','vid'],['shopping','shop'],['books','bks']]){
  test(tactic+' selects just its explicit vertical and preserves the selected general mode',()=>{
    for(const mode of ['14','18','50','']){
      const f=fixture(mode);f.click(tactic);
      const url=new URL(f.opened[0].url);
      assert.equal(url.searchParams.get('tbm'),tbm);
      assert.equal(url.searchParams.has('udm'),false,'explicit vertical must not carry the conflicting general view');
      assert.equal(url.searchParams.get('q'),'synthetic teaching');
      assert.equal(url.searchParams.get('gl'),'tr');
      assert.equal(url.searchParams.get('lr'),'lang_tr');
      assert.equal(url.searchParams.get('pws'),'0');
      assert.equal(url.searchParams.get('tbs'),'li:1,qdr:w');
      assert.equal(url.searchParams.get('hl'),'tr');
      assert.equal(f.state.mode,mode);
      assert.equal(new URL(f.normalUrl('ordinary')).searchParams.get('udm'),mode||null);
    }
  });
}
test('weather and map tactics retain their original behavior',()=>{
  const f=fixture('18'); f.click('weather');f.click('maps');
  assert.equal(new URL(f.opened[0].url).searchParams.get('udm'),'18');
  assert.equal(new URL(f.opened[0].url).searchParams.has('tbm'),false);
  assert.match(new URL(f.opened[1].url).pathname,/^\/maps\/search\//);
});
