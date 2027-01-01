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
const artifact=path.join(root,'native-evidence','original-parity');fs.mkdirSync(artifact,{recursive:true});
const fixture='<!doctype html><html><head><title>Controlled parity fixture</title></head><body><h1>Controlled parity fixture</h1></body></html>';
const dimensions=[{width:1280,height:800},{width:612,height:408}];
const tabs=['search','tactics','translate','tools'];
const report={vendor_blob:vendorHash,source_commit:process.env.GITHUB_SHA||'local',scope:'Actual browser rendering on synthetic pages, original userscript with synthetic GM adapter; no real phone or account',comparisons:[],blocked:[]};
async function isolate(context,label){
 await context.route('**/*',r=>{
  if(r.request().url()==='https://www.google.com/')return r.fulfill({status:200,contentType:'text/html',body:fixture});
  report.blocked.push({context:label,url:new URL(r.request().url()).origin});return r.abort();
 });
}
async function capture(page,tab,label,size){
 await page.locator('#goai-root [data-tab="'+tab+'"]').click();
 const outcome=await page.locator('#goai-panel').evaluate(panel=>{
  const r=panel.getBoundingClientRect(), s=getComputedStyle(panel);
  const content=panel.querySelector('#goai-content');
  const toLabel=x=>x.textContent.replace(/\s+/g,' ').trim();
  const box=x=>{const r=x.getBoundingClientRect();return [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]};
  return {tabs:[...panel.querySelectorAll('.goai-tab')].map(toLabel),drawers:[...content.querySelectorAll('details > summary')].map(toLabel),controls:[...content.querySelectorAll('input[id],select[id],textarea[id],button[id]')].map(x=>x.id),panel:{box:box(panel),background:s.backgroundColor,color:s.color,radius:s.borderRadius,border:s.borderColor},scroll:{width:panel.clientWidth,scrollWidth:panel.scrollWidth},fit:r.x>=0&&r.y>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,focus:document.activeElement?.id||''};
 });
 await page.screenshot({path:path.join(artifact,`${label}-${tab}-${size.width}x${size.height}.png`)});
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
     const a=await capture(op,tab,'original',size);const b=await capture(np,tab,'native',size);
     report.comparisons.push({viewport:size,tab,original:a,native:b});
     assert.deepEqual(b.tabs,a.tabs,`tab labels/order at ${size.width}`);
     assert.deepEqual(b.drawers,a.drawers,`drawer labels/order in ${tab} at ${size.width}`);
     assert.deepEqual(b.controls.filter(x=>a.controls.includes(x)),a.controls,`original controls present in original order in ${tab}`);
     assert.deepEqual(b.panel,a.panel,`outer panel geometry and colors in ${tab} at ${size.width}`);
     assert.ok(a.fit&&b.fit,`panel within viewport in ${tab} at ${size.width}`);
     console.log('PARITY PASS',size.width,tab);
    }
   }finally{await original.close();}
  }
  assert.deepEqual(report.blocked,[],'no unexpected page requests during original/native rendering');
 }finally{fs.writeFileSync(path.join(artifact,'parity-result.json'),JSON.stringify(report,null,2));if(native)await native.close();await originalBrowser.close();fs.rmSync(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
