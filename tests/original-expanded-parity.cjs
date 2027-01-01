// Controlled rendering comparison only. No user account, real search or provider traffic.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const crypto=require('node:crypto');
const os=require('node:os');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'vendor/google-control-panel-4.2.0.js'));
const vendorHash=crypto.createHash('sha1').update(Buffer.from(`blob ${source.length}\0`)).update(source).digest('hex');
assert.equal(vendorHash,'ba54d6d2cec2c3d8f9a1e94c51bacaef180d6f57');
const dir=path.join(root,'dist/chrome');
const artifact=path.join(root,'native-evidence','original-expanded-parity');fs.mkdirSync(artifact,{recursive:true});
const fixture='<!doctype html><html><head><title>Controlled parity fixture</title></head><body><h1>Controlled parity fixture</h1></body></html>';
const dimensions=[{width:1280,height:800},{width:612,height:408}];
const tabs=['search','tactics','translate','tools'];
const report={vendor_blob:vendorHash,source_commit:process.env.GITHUB_SHA||'local',scope:'Opened drawers individually in controlled Turkish UI at two viewports; original userscript with synthetic GM adapter; no real phone or account',comparisons:[],blocked:[]};
async function isolate(context,label){
 await context.route('**/*',r=>{
  if(r.request().url()==='https://www.google.com/')return r.fulfill({status:200,contentType:'text/html',body:fixture});
  report.blocked.push({context:label,url:new URL(r.request().url()).origin});return r.abort();
 });
}
async function capture(page,tab,index,label,size){
 const summaries=page.locator('#goai-content > details.goai-drawer > summary');
 // Restart each drawer comparison from the same tab state.
 await page.locator('#goai-root [data-tab="'+tab+'"]').click();
 const summary=summaries.nth(index);
 await summary.click();
 const drawer=summary.locator('..');
 const outcome=await drawer.evaluate(d=>{
  const panel=document.querySelector('#goai-panel'),scroll=panel.querySelector('#goai-scroll');
  const r=panel.getBoundingClientRect(),style=getComputedStyle(d);
  const box=d.getBoundingClientRect();
  const toLabel=x=>x.textContent.replace(/\s+/g,' ').trim();
  const controls=[...d.querySelectorAll('button,input,select,textarea')].filter(x=>x.getClientRects().length).map(x=>({
    id:x.id||'',type:x.tagName,identity:x.id||[...x.attributes].filter(a=>a.name.startsWith('data-')).map(a=>a.name+'='+a.value).join('|')||toLabel(x)
  }));
  return {open:d.open,label:toLabel(d.querySelector('summary')),controls:controls.map(x=>x.type+':'+x.identity),
   width:Math.round(box.width),style:{background:style.backgroundColor,border:style.borderColor,radius:style.borderRadius},
   panel:[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)],
   fit:r.x>=0&&r.y>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,
   scroll:{clientWidth:scroll.clientWidth,scrollWidth:scroll.scrollWidth,clientHeight:scroll.clientHeight,scrollHeight:scroll.scrollHeight}};
 });
 await page.screenshot({path:path.join(artifact,`${label}-${tab}-drawer${index+1}-${size.width}x${size.height}.png`)});
 // Close to avoid introducing an interaction beyond the next independent comparison.
 await summary.click();
 return outcome;
}
(async()=>{
 const args=['--no-sandbox','--disable-background-networking'];
 const launch=process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{channel:'chromium'};
 const originalBrowser=await chromium.launch({...launch,headless:true,args});
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'gmh-parity-'));
 let native;
 try{
  native=await chromium.launchPersistentContext(profile,{...launch,headless:true,viewport:dimensions[0],ignoreDefaultArgs:['--disable-extensions'],args:[...args,'--disable-extensions-except='+dir,'--load-extension='+dir]});
  await isolate(native,'native');const worker=native.serviceWorkers()[0]||await native.waitForEvent('serviceworker',{timeout:20000});assert.ok(worker.url().startsWith('chrome-extension://'));
  report.browser_version=originalBrowser.version(); const np=native.pages()[0];
  for(const size of dimensions){
   const original=await originalBrowser.newContext({viewport:size,locale:'en-US',timezoneId:'UTC'});await isolate(original,'original');
   await original.addInitScript(()=>{const prefs=new Map();window.GM_getValue=(k,f)=>prefs.has(k)?prefs.get(k):f;window.GM_setValue=(k,v)=>prefs.set(k,v);window.GM_xmlhttpRequest=()=>{throw Error('Unexpected original provider request in offline fixture')};});
   try{
    const op=await original.newPage(); await op.goto('https://www.google.com/');await op.addScriptTag({content:source.toString('utf8')});
    await np.setViewportSize(size);await np.goto('https://www.google.com/');
    for(const page of [op,np]){await page.locator('#goai-launch').waitFor({timeout:15000});await page.locator('#goai-launch').click();await page.locator('#goai-panel').waitFor({state:'visible'});}
    for(const tab of tabs){
     for(const page of [op,np]) await page.locator('#goai-root [data-tab="'+tab+'"]').click();
     const selector='#goai-content > details.goai-drawer > summary';
     const count=await op.locator(selector).count();
     assert.equal(await np.locator(selector).count(),count,'top-level drawer count in '+tab);
     assert.ok(count>0,'expected drawers for '+tab);
     for(let i=0;i<count;i++){
      const a=await capture(op,tab,i,'original',size);const b=await capture(np,tab,i,'native',size);
      report.comparisons.push({viewport:size,tab,drawer:i+1,original:a,native:b});
      assert.ok(a.open&&b.open,'drawer opened');
      assert.equal(b.label,a.label,'drawer label');
      assert.deepEqual(b.controls.filter(x=>a.controls.includes(x)),a.controls,'original visible controls retained in order');
      assert.deepEqual(b.panel,a.panel,'outer panel geometry');
      assert.deepEqual(b.style,a.style,'drawer frame style');
      assert.ok(Math.abs(a.width-b.width)<=1,'drawer width');
      assert.ok(a.fit&&b.fit,'panel within viewport');
      assert.ok(b.scroll.scrollWidth<=b.scroll.clientWidth+1,'no horizontal overflow in native scroll area');
      console.log('EXPANDED PASS',size.width,tab,i+1);
     }
    }
   }finally{await original.close();}
  }
  assert.deepEqual(report.blocked,[],'no unexpected page requests during original/native rendering');
 }finally{fs.writeFileSync(path.join(artifact,'parity-result.json'),JSON.stringify(report,null,2));if(native)await native.close();await originalBrowser.close();fs.rmSync(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
