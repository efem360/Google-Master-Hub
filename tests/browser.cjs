const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
(async()=>{
const root=path.resolve(__dirname,'..');
const dir=path.join(root,'dist/chrome');
fs.mkdirSync(path.join(root,'native-evidence'),{recursive:true});
const context=await chromium.launchPersistentContext(path.join(root,'test-profile'),{
 ...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{channel:'chromium'}),headless:true,viewport:{width:1280,height:800},
 ignoreDefaultArgs:['--disable-extensions'],args:['--no-sandbox','--disable-extensions-except='+dir,'--load-extension='+dir,'--disable-background-networking']
});
let n=0;
const check=(name,condition)=>{assert.ok(condition,name);console.log('PASS',++n,name);};
try {
 await context.route('https://www.google.com/**',r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><html><head><title>Controlled Google page</title></head><body><button data-tab="external">External</button><h1>Controlled search fixture</h1></body></html>'}));
 await context.route('https://www.google.com.tr/**',r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Controlled Google Turkey page</title><h1>Search fixture</h1>'}));
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:20000});
 check('actual Chromium MV3 worker',worker.url().startsWith('chrome-extension://'));
 const summaries=JSON.parse(fs.readFileSync(path.join(root,'docs/metadata-short-descriptions.json'),'utf8'));
 check('native localized product metadata matches approved summary',await worker.evaluate(allowed=>chrome.i18n.getMessage('extensionName')==='Google Master Hub'&&allowed.includes(chrome.i18n.getMessage('extensionDescription')),Object.values(summaries)));
 const page=context.pages()[0];const errs=[];page.on('pageerror',e=>errs.push(e.message));
 await page.goto('https://www.google.com/');
 const launch=page.locator('#goai-launch');await launch.waitFor({timeout:15000});
 check('native launcher injects once',await launch.count()===1);
 check('panel hidden initially',!(await page.locator('#goai-panel').isVisible()));
 await launch.click(); await page.locator('#goai-panel').waitFor({state:'visible'});
 check('existing visual panel opens',await page.locator('#goai-panel').isVisible());
 const color=await page.locator('#goai-panel').evaluate(x=>getComputedStyle(x).backgroundColor);
 check('original background style applied',color==='rgb(16, 22, 38)');
 for(const tab of ['search','tactics','translate','tools']){
 await page.locator('#goai-root [data-tab="'+tab+'"]').click();
 await page.screenshot({path:path.join(root,'native-evidence','chromium-'+tab+'-1280x800.png')});
 }
 await page.locator('#goai-root [data-tab="search"]').click();
 const q=page.locator('#goai-query');await q.fill('controlled local test');
 await page.locator('#goai-content details').first().locator('summary').click();
 await page.locator('[data-op="intitle:"]').click();
 check('operator updates preview', await page.locator('[data-remove-token="operator:intitle:"]').count()===1);
 await page.locator('[data-tab="tactics"]').click();
 check('discover/tactics tools render',(await page.locator('#goai-content').textContent()).length>100);
 await page.locator('[data-tab="translate"]').click();
 check('translation and travel render',await page.locator('#goai-translate').count()===1&&await page.locator('#goai-hotel-search').count()===1);
 // No actual remote request: substitute service-worker fetch with a controlled response.
 await worker.evaluate(()=>{globalThis.__calls=[];globalThis.fetch=async (u,opts)=>{__calls.push({u,credentials:opts.credentials,redirect:opts.redirect});return {status:200,text:async()=>JSON.stringify([[['CONTROLLED TRANSLATION']]])};};});
 await page.locator('#goai-content details').first().locator('summary').click();
 await page.locator('#goai-translate-text').fill('non-private synthetic text');
 page.once('dialog',d=>d.dismiss());
 await page.locator('#goai-translate').click();
 check('translation rejection produces no fetch',await worker.evaluate(()=>__calls.length)===0);
 page.once('dialog',d=>d.accept());
 await page.locator('#goai-translate').click();
 await page.waitForFunction(()=>document.getElementById('goai-translation-result').textContent==='CONTROLLED TRANSLATION');
 check('consented native background translation works',await worker.evaluate(()=>__calls.length)===1);
 check('network no cookies or redirects',await worker.evaluate(()=>__calls[0].credentials==='omit'&&__calls[0].redirect==='error'));
 await page.locator('[data-tab="tools"]').click();
 check('tools/history render',(await page.locator('#goai-content').textContent()).length>100);
 check('Google-origin storage untouched',await page.evaluate(()=>!localStorage.getItem('goai_ui_language')&&!sessionStorage.getItem('goai_mini_v3')));
 // Wait for queued state bridge commits, then same tab reload restores state.
 await worker.evaluate(async()=>{for(let i=0;i<20;i++){const data=await chrome.storage.session.get(null);if(Object.values(data).some(x=>x?.q==='controlled local test'))return;await new Promise(r=>setTimeout(r,50))}throw Error('state not persisted')});
 await page.reload();await launch.waitFor();await launch.click();
 check('native storage.session restores query on reload',await page.locator('#goai-query').inputValue()==='controlled local test');
 // Same-origin browser tabs have private independent drafts, and closure clears only that tab.
 await page.locator('[data-tab="translate"]').click();
 check('original tab keeps its own translation draft',await page.locator('#goai-translate-text').inputValue()==='non-private synthetic text');
 const second=await context.newPage();
 await second.goto('https://www.google.com/');
 await second.locator('#goai-launch').click();
 check('new same-origin tab starts without previous query',await second.locator('#goai-query').inputValue()==='');
 await second.locator('[data-tab="translate"]').click();
 check('new same-origin tab does not inherit translation draft',await second.locator('#goai-translate-text').inputValue()==='');
 await second.locator('#goai-query').fill('second controlled Chromium tab');
 await worker.evaluate(async()=>{for(let i=0;i<30;i++){const s=await chrome.storage.session.get(null);if(Object.values(s).some(x=>x?.q==='second controlled Chromium tab'))return;await new Promise(r=>setTimeout(r,50));}throw Error('second tab state not persisted')});
 await second.close();await page.bringToFront();
 check('original tab query and draft remain isolated',await page.locator('#goai-query').inputValue()==='controlled local test'&&await page.locator('#goai-translate-text').inputValue()==='non-private synthetic text');
 await worker.evaluate(async()=>{for(let i=0;i<30;i++){const s=await chrome.storage.session.get(null);if(!Object.values(s).some(x=>x?.q==='second controlled Chromium tab'))return;await new Promise(r=>setTimeout(r,50));}throw Error('closed tab state not cleared')});
 check('closed tab clears only its own stored state',await worker.evaluate(async()=>Object.values(await chrome.storage.session.get(null)).some(x=>x?.q==='controlled local test')));
 await page.keyboard.press('Escape');
 check('Escape closes panel',!(await page.locator('#goai-panel').isVisible()));
 await page.keyboard.press('Control+Shift+o');
 check('keyboard opens panel',await page.locator('#goai-panel').isVisible());
 check('no page script errors',errs.length===0);
 const mobile=await context.newPage();await mobile.setViewportSize({width:350,height:720});await mobile.goto('https://www.google.com.tr/');await mobile.locator('#goai-launch').click();
 const box=await mobile.locator('#goai-panel').boundingBox();
 check('mobile panel fits width',box.x>=0&&box.x+box.width<=350);
 await mobile.setViewportSize({width:612,height:408});
 await mobile.screenshot({path:path.join(root,'native-evidence','chromium-search-612x408.png')});
 await mobile.close();
 const excluded=await context.newPage();await excluded.goto('https://www.google.com/sorry/index');await excluded.waitForTimeout(300);
 check('excluded challenge page not injected',await excluded.locator('#goai-root').count()===0);await excluded.close();
 console.log('TOTAL',n);
}finally{await context.close();}
})().catch(e=>{console.error(e);process.exit(1)});
