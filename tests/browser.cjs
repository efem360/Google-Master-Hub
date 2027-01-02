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
 const page=context.pages()[0];const errs=[],routineDialogs=[];let expectDestructive=false;page.on('pageerror',e=>errs.push(e.message));page.on('dialog',d=>{if(!expectDestructive){routineDialogs.push(d.type());d.dismiss();}});
 await page.goto('https://www.google.com/');
 const launch=page.locator('#goai-launch');await launch.waitFor({timeout:15000});
 check('native launcher injects once',await launch.count()===1);
 check('panel hidden initially',!(await page.locator('#goai-panel').isVisible()));
 await launch.click(); await page.locator('#goai-panel').waitFor({state:'visible'});
 check('existing visual panel opens',await page.locator('#goai-panel').isVisible());
 const color=await page.locator('#goai-panel').evaluate(x=>getComputedStyle(x).backgroundColor);
 check('original background style applied',color==='rgb(16, 22, 38)');
 await worker.evaluate(()=>{globalThis.__uiSelectionCalls=0;globalThis.fetch=async()=>{__uiSelectionCalls++;throw Error('unexpected background request')};});
 await page.locator('#goai-ui-language').selectOption('en');
 check('language disclosure appears before explicit Apply, no fetch on selection',await page.locator('#goai-ui-disclosure').isVisible()&&await worker.evaluate(()=>__uiSelectionCalls)===0);
 await page.locator('#goai-ui-language').selectOption('tr');
 check('Turkish language selection needs no external disclosure',!(await page.locator('#goai-ui-disclosure').isVisible()));
 for(const tab of ['search','tactics','translate','tools']){
 await page.locator('#goai-root [data-tab="'+tab+'"]').click();
 await page.screenshot({path:path.join(root,'native-evidence','chromium-'+tab+'-1280x800.png')});
 }
 await page.locator('#goai-root [data-tab="search"]').click();
 const q=page.locator('#goai-query'),mode=page.locator('#goai-search-mode');
 check('one visible shared search input and chosen Turkish placeholder',await q.count()===1&&await page.locator('#goai-panel-search').count()===0&&await q.getAttribute('placeholder')==='Panelde ara...');
 check('panel filtering is default when no query is restored',await mode.getAttribute('aria-pressed')==='true');
 const verifyIme=async label=>{
  const before=context.pages().length;
  // isComposing is intrinsic to KeyboardEvent. Legacy keyCode must use a real
  // Chromium input dispatch, not a page-world expando invisible to content scripts.
  const composing=await q.evaluate(el=>{
   const event=new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true,isComposing:true});
   el.dispatchEvent(event);
   return {isComposing:event.isComposing,prevented:event.defaultPrevented};
  });
  await q.focus();
  await q.evaluate(el=>{
   window.__gmhTestIme=null;
   el.addEventListener('keydown',event=>{
    setTimeout(()=>{window.__gmhTestIme={key:event.key,keyCode:event.keyCode,isComposing:event.isComposing,prevented:event.defaultPrevented};},0);
   },{once:true});
  });
  const cdp=await context.newCDPSession(page);
  try {
   await cdp.send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:229,nativeVirtualKeyCode:229});
   await cdp.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:229,nativeVirtualKeyCode:229});
  } finally {await cdp.detach();}
  await page.waitForFunction(()=>window.__gmhTestIme!==null);
  const legacy=await page.evaluate(()=>window.__gmhTestIme);
  console.log('IME fixture actual',label,JSON.stringify({composing,legacy}));
  await page.waitForTimeout(100);
  check(label+' composing and legacy IME key are not consumed or submitted',composing.isComposing&&!composing.prevented&&legacy.key==='Enter'&&legacy.keyCode===229&&!legacy.prevented&&context.pages().length===before);
 };
 await q.fill('controlled composing text');await verifyIme('panel mode');
 await q.fill('kontrollü yerel filtre');const tabsBeforeFilter=context.pages().length;await q.press('Enter');
 check('typing and Enter in panel mode never navigate or alter Google query',context.pages().length===tabsBeforeFilter&&await page.locator('[data-remove-token="q"]').count()===0);
 await page.locator('#goai-clear').click();await mode.click();
 check('Google mode restores all controls and starts with empty stored query',await mode.getAttribute('aria-pressed')==='false'&&await q.inputValue()==='');
 await q.fill('controlled keyboard query');await verifyIme('Google mode');
 const [keyPopup]=await Promise.all([context.waitForEvent('page'),q.press('Enter')]);await keyPopup.waitForURL(u=>u.pathname==='/search');
 check('Google mode Enter opens the exact controlled search',new URL(keyPopup.url()).searchParams.get('q')==='controlled keyboard query');
 await keyPopup.close();await q.fill('controlled local test');
 await page.locator('#goai-content details').first().locator('summary').click();
 await page.locator('[data-op="intitle:"]').click();
 check('operator updates preview', await page.locator('[data-remove-token="operator:intitle:"]').count()===1);
 // Reversed advanced-search dates must not produce a search/copy with impossible bounds.
 const datesSummary=page.locator('details:has(#goai-after) > summary');
 await datesSummary.click();
 await page.locator('#goai-after').fill('2027-02-10');
 await page.locator('#goai-before').fill('2027-02-08');
 const pagesBeforeDates=context.pages().length;
 await page.locator('#goai-search').click();
 check('reversed advanced date filters block search',context.pages().length===pagesBeforeDates&&(await page.locator('#goai-explain-body').textContent()).includes('Arama tarih aralığı geçersiz'));
 await page.locator('#goai-copy').click();
 check('invalid dates also block copying the query',(await page.locator('#goai-explain-body').textContent()).includes('Arama tarih aralığı geçersiz'));
 await page.locator('#goai-before').fill('2027-02-12');
 const [datesPopup]=await Promise.all([context.waitForEvent('page'),page.locator('#goai-search').click()]);
 await datesPopup.waitForURL(u=>u.pathname==='/search');
 check('corrected range opens the controlled query with both dates',new URL(datesPopup.url()).searchParams.get('q').includes('after:2027-02-10 before:2027-02-12'));
 await datesPopup.close();
 await page.locator('#goai-after').fill('');
 await page.locator('#goai-before').fill('');
 await datesSummary.click();
 // Alternative words combined with a field operator must stay Boolean in the generated URL.
 const logicSummary=page.locator('details:has([data-logic="or"]) > summary');
 await logicSummary.click();
 await page.locator('[data-logic="or"]').click();
 await q.fill('alpha beta');
 const [orPopup]=await Promise.all([context.waitForEvent('page'),page.locator('#goai-search').click()]);
 await orPopup.waitForURL(u=>u.pathname==='/search');
 check('field operator preserves OR outside quoted alternatives',new URL(orPopup.url()).searchParams.get('q')==='(intitle:"alpha" OR intitle:"beta")');
 await orPopup.close();
 await page.locator('[data-logic="or"]').click();
 await logicSummary.click();
 // Filetype-only navigation accepts a documented single character, and mixed groups retain it.
 await page.locator('[data-op="intitle:"]').click();
 const fileSummary=page.locator('details:has(#goai-filetype) > summary');
 await fileSummary.click();
 await q.fill('');
 await page.locator('#goai-filetype').fill('.H');
 const [filePopup]=await Promise.all([context.waitForEvent('page'),page.locator('#goai-search').click()]);
 await filePopup.waitForURL(u=>u.pathname==='/search');
 check('filetype-only search keeps a single-character header extension',new URL(filePopup.url()).searchParams.get('q')==='filetype:h');
 await filePopup.close();
 await q.fill('example');
 await page.locator('#goai-filetype').fill('.C, h, PDF, c');
 const [mixedPopup]=await Promise.all([context.waitForEvent('page'),page.locator('#goai-search').click()]);
 await mixedPopup.waitForURL(u=>u.pathname==='/search');
 check('mixed extension search normalizes and preserves one-character types',new URL(mixedPopup.url()).searchParams.get('q')==='example (filetype:c OR filetype:h OR filetype:pdf)');
 await mixedPopup.close();
 await page.locator('#goai-filetype').fill('');
 await fileSummary.click();
 await page.locator('[data-op="intitle:"]').click();
 await q.fill('controlled local test');

 await page.locator('[data-tab="tactics"]').click();
 check('discover/tactics tools render',(await page.locator('#goai-content').textContent()).length>100);
 // Explicit category and ordinary result mode must remain independent.
 const imagePopupPromise=context.waitForEvent('page');
 await page.locator('[data-tactic="images"]').click();
 const imagePopup=await imagePopupPromise;
 await imagePopup.waitForURL(u=>u.pathname==='/search');
 const imageQuery=new URL(imagePopup.url()).searchParams;
 check('image tactic opens only the explicit vertical',imageQuery.get('tbm')==='isch'&&!imageQuery.has('udm'));
 await imagePopup.close();
 await page.locator('[data-tab="translate"]').click();
 check('translation and travel render',await page.locator('#goai-translate').count()===1&&await page.locator('#goai-hotel-search').count()===1);
 // Search form-only drawers by label/metadata and restore other groups when cleared.
 await mode.click();
 await q.fill('Çevrilecek metin');
 check('shared panel search finds form-only translation drawer',await page.locator('details:has(#goai-translate-text)').isVisible());
 check('shared panel search hides unrelated hotel drawer',!(await page.locator('details:has(#goai-hotel-search)').isVisible()));
 await page.locator('#goai-clear').click();
 check('clearing shared panel search restores hotel drawer',await page.locator('details:has(#goai-hotel-search)').isVisible());
 await mode.click();
 check('switching back restores independent Google query',await q.inputValue()==='controlled local test');
 await mode.click();await q.fill('controlled explicit shared search');
 const [sharedPopup]=await Promise.all([context.waitForEvent('page'),page.locator('#goai-search').click()]);
 await sharedPopup.waitForURL(u=>u.pathname==='/search');
 check('explicit Google action promotes current shared text',new URL(sharedPopup.url()).searchParams.get('q').includes('controlled explicit shared search'));
 await sharedPopup.close();
 check('explicit Google action restores all tools and exits panel filter',await mode.getAttribute('aria-pressed')==='false'&&await page.locator('details:has(#goai-hotel-search)').isVisible());
 await q.fill('controlled local test');
 // Identical endpoints cannot navigate or be copied; distinct airport codes retain behavior.
 const flightSummary=page.locator('details:has(#goai-flight-search) > summary');
 await flightSummary.click();
 await page.locator('#goai-flight-from').fill('IST');
 await page.locator('#goai-flight-to').fill('ist');
 await page.locator('#goai-flight-date').fill('2027-02-08');
 await page.locator('#goai-flight-oneway').click();
 const beforeFlight=context.pages().length;
 await page.locator('#goai-flight-search').click();
 check('same airport rejected in search',context.pages().length===beforeFlight&&(await page.locator('#goai-explain-body').textContent()).includes('Kalkış ve varış aynı'));
 await page.locator('#goai-flight-copy').click();
 check('same airport rejected in copy action',(await page.locator('#goai-explain-body').textContent()).includes('Kalkış ve varış aynı'));
 await page.locator('#goai-flight-to').fill('SAW');
 const [flightPopup]=await Promise.all([context.waitForEvent('page'),page.locator('#goai-flight-search').click()]);
 await flightPopup.waitForURL(u=>u.pathname==='/travel/flights');
 check('distinct airports still form a controlled flight URL',new URL(flightPopup.url()).searchParams.get('q')==='Flights from IST to SAW');
 await flightPopup.close();
 await flightSummary.click();
 // Reject a reversed hotel range without any travel navigation.
 const hotelSummary=page.locator('details:has(#goai-hotel-search) > summary');
 await hotelSummary.click();
 await page.locator('#goai-hotel-city').fill('Ankara');
 await page.locator('#goai-hotel-checkin').fill('2027-02-08');
 await page.locator('#goai-hotel-checkout').fill('2027-02-07');
 const tabsBeforeHotel=context.pages().length;
 await page.locator('#goai-hotel-search').click();
 check('reversed hotel dates rejected in panel',await page.locator('#goai-explain-body').textContent().then(t=>t.includes('Çıkış tarihi geçersiz')));
 check('invalid hotel dates do not open a browser tab',context.pages().length===tabsBeforeHotel);
 await page.locator('#goai-hotel-checkin').fill('');
 await page.locator('#goai-hotel-checkout').fill('');
 await hotelSummary.click();
 // No actual remote request: substitute service-worker fetch with a controlled response.
 await worker.evaluate(()=>{globalThis.__calls=[];globalThis.fetch=async (u,opts)=>{__calls.push({u,credentials:opts.credentials,redirect:opts.redirect});return {status:200,text:async()=>JSON.stringify([[['CONTROLLED TRANSLATION']]])};};});
 await page.locator('#goai-content details').first().locator('summary').click();
 await page.locator('#goai-translate-text').fill('non-private synthetic text');
 check('typing translation text makes no provider request',await worker.evaluate(()=>__calls.length)===0);
 check('translation disclosure visible before explicit action',await page.locator('#goai-translate-disclosure').isVisible());
 await page.locator('#goai-translate').click();
 await page.waitForFunction(()=>document.getElementById('goai-translation-result').textContent==='CONTROLLED TRANSLATION');
 check('explicit native background translation works without a popup',await worker.evaluate(()=>__calls.length)===1);
 check('network no cookies or redirects',await worker.evaluate(()=>__calls[0].credentials==='omit'&&__calls[0].redirect==='error'));
 // Whitespace-only responses are rejected before the actual UI can render them.
 await worker.evaluate(()=>{globalThis.fetch=async u=>{if(!u.startsWith('https://translate.googleapis.com/translate_a/single?'))throw Error('unexpected request');return {status:200,text:async()=>JSON.stringify([[['   ']]])};};});
 await page.locator('#goai-translate-text').fill('controlled blank response');
 await page.locator('#goai-translate').click();
 await page.waitForFunction(()=>document.getElementById('goai-translation-status').textContent.includes('Çeviri alınamadı'));
 check('blank service response is rejected and result remains empty',await page.locator('#goai-translation-result.empty').count()===1&&!(await page.locator('#goai-translation-result').textContent()).trim());
 // Two real native messaging requests with controlled deferred translation responses.
 await worker.evaluate(()=>{globalThis.__staleStarted=false;globalThis.__staleBodyRead=false;globalThis.__latestCalls=0;globalThis.fetch=async(u)=>{if(!u.startsWith('https://translate.googleapis.com/translate_a/single?'))throw Error('unexpected request');const q=new URL(u).searchParams.get('q');if(q==='controlled obsolete text'){__staleStarted=true;return await new Promise(resolve=>{globalThis.__releaseStale=()=>resolve({status:200,text:async()=>{__staleBodyRead=true;return JSON.stringify([[['OBSOLETE RESULT']]])}});});}if(q==='controlled latest text'){__latestCalls++;return {status:200,text:async()=>JSON.stringify([[['LATEST RESULT']]])};}throw Error('unexpected text fixture');};});
 await page.locator('#goai-translate-text').fill('controlled obsolete text');
 await page.locator('#goai-translate').click();
 await worker.evaluate(async()=>{for(let i=0;i<100&&!__staleStarted;i++)await new Promise(r=>setTimeout(r,10));if(!__staleStarted)throw Error('deferred fixture request not reached');});
 await page.locator('#goai-translate-text').fill('controlled latest text');
 check('changing text immediately clears obsolete translation',await page.locator('#goai-translation-result').evaluate(el=>el.classList.contains('empty')));
 await page.locator('#goai-translate').click();
 await page.waitForFunction(()=>document.getElementById('goai-translation-result').textContent==='LATEST RESULT');
 await worker.evaluate(()=>__releaseStale());
 await worker.evaluate(async()=>{for(let i=0;i<100&&!__staleBodyRead;i++)await new Promise(r=>setTimeout(r,10));if(!__staleBodyRead)throw Error('late body not consumed');});
 check('late obsolete native response does not overwrite latest result',await page.evaluate(()=>new Promise(resolve=>{const el=document.getElementById('goai-translation-result');let valid=el.textContent==='LATEST RESULT';const observer=new MutationObserver(()=>{if(el.textContent!=='LATEST RESULT')valid=false;});observer.observe(el,{characterData:true,childList:true,subtree:true});setTimeout(()=>{observer.disconnect();resolve(valid&&el.textContent==='LATEST RESULT')},300);})));
 check('native latest fixture used one controlled request',await worker.evaluate(()=>__latestCalls)===1);

 // Local synthetic rate fixture: a fractional dot amount must stay fractional.
 await worker.evaluate(()=>{globalThis.fetch=async(u)=>{if(!u.startsWith('https://www.piyasadoviz.com/'))throw Error('unexpected request');return {status:200,text:async()=>JSON.stringify({sources:{serbest:{label:'Fixture',rows:{USD:{b:35,s:36,u:1},EUR:{b:38,s:39,u:1}}}},generated:'2026-12-31T00:00:00Z'})};};});
 await page.locator('#goai-currency-drawer summary').click();
 await page.locator('#goai-amount').fill('0.125');
 check('currency disclosure visible before explicit refresh',await page.locator('#goai-currency-disclosure').isVisible());
 await page.locator('#goai-currency-action').click();
 await page.waitForFunction(()=>document.querySelector('#goai-currency-result [data-copy]'));
 check('currency preserves fractional dot amount',await page.locator('#goai-currency-result [data-copy]').getAttribute('data-copy')==='4,375 TRY');

 // Reject malformed units from the controlled rate feed, then accept a legitimate multi-unit quote.
 await worker.evaluate(()=>{globalThis.__validUnit=false;globalThis.fetch=async(u)=>{if(!u.startsWith('https://www.piyasadoviz.com/'))throw Error('unexpected request');return {status:200,text:async()=>JSON.stringify({sources:{serbest:{label:'Controlled rate',rows:{USD:{b:350,s:360,u:__validUnit?100:-1}}}},generated:'2027-01-01T00:00:00Z'})};};});
 if(!(await page.locator('#goai-currency-drawer').evaluate(el=>el.open))) await page.locator('#goai-currency-drawer summary').click();
 await page.locator('#goai-currency-source').selectOption('serbest');
 await page.locator('#goai-from').selectOption('USD'); await page.locator('#goai-to').selectOption('TRY');
 await page.locator('#goai-amount').fill('100');
 await page.locator('#goai-currency-action').click();
 await page.waitForFunction(()=>document.getElementById('goai-currency-status').textContent==='Kur mevcut değil');
 check('negative supplied rate unit is not rendered or copyable',await page.locator('#goai-currency-result [data-copy]').count()===0);
 await worker.evaluate(()=>{globalThis.__validUnit=true;});
 await page.locator('#goai-currency-action').click();
 await page.waitForFunction(()=>document.querySelector('#goai-currency-result [data-copy]')?.getAttribute('data-copy')==='350 TRY');
 check('valid multi-unit quote remains correct',await page.locator('#goai-currency-result [data-copy]').getAttribute('data-copy')==='350 TRY');

 // A missing bank rate must not silently use a different source.
 await worker.evaluate(()=>{globalThis.__bankAvailable=false;globalThis.__bankCalls=0;globalThis.fetch=async(u)=>{if(!u.startsWith('https://www.piyasadoviz.com/'))throw Error('unexpected request');globalThis.__bankCalls++;const sources={serbest:{label:'Controlled Free Market',rows:{USD:{b:35,s:36,u:1}}}};if(__bankAvailable)sources.akbank={label:'Controlled Akbank',rows:{USD:{b:34,s:35,u:1}}};return {status:200,text:async()=>JSON.stringify({sources,generated:'2027-01-01T00:00:00Z'})};};});
 if(!(await page.locator('#goai-currency-drawer').evaluate(el=>el.open))) await page.locator('#goai-currency-drawer summary').click();
 await page.locator('#goai-currency-source').selectOption('serbest');
 await page.locator('#goai-from').selectOption('USD'); await page.locator('#goai-to').selectOption('TRY');
 await page.locator('#goai-amount').fill('100');
 await page.locator('#goai-currency-source').selectOption('akbank');
 await page.locator('#goai-currency-action').click();
 await page.waitForFunction(()=>document.getElementById('goai-currency-status').textContent==='Kur kaynağı mevcut değil');
 check('missing selected provider used exactly one controlled request',await worker.evaluate(()=>__bankCalls)===1);
 check('missing selected bank has no converted amount',await page.locator('#goai-currency-result [data-copy]').count()===0&&await page.locator('#goai-currency-source').inputValue()==='akbank');
 await worker.evaluate(()=>{globalThis.__bankAvailable=true;});
 await page.locator('#goai-currency-action').click();
 await page.waitForFunction(()=>document.getElementById('goai-currency-status').textContent.includes('Controlled Akbank'));
 check('provider retry used exactly two controlled requests',await worker.evaluate(()=>__bankCalls)===2);
 check('same bank selection recovers on a successful retry',await page.locator('#goai-currency-source').inputValue()==='akbank'&&await page.locator('#goai-currency-result [data-copy]').getAttribute('data-copy')==='3.400 TRY');

 // A provider may omit a selected currency without omitting the provider itself.
 await worker.evaluate(()=>{globalThis.__pairCalls=0;globalThis.fetch=async u=>{if(!u.startsWith('https://www.piyasadoviz.com/'))throw Error('unexpected request');globalThis.__pairCalls++;return {status:200,text:async()=>JSON.stringify({sources:{serbest:{label:'Controlled Free',rows:{USD:{b:35,s:36,u:1},EUR:{b:40,s:41,u:1}}},akbank:{label:'Controlled Bank',rows:{USD:{b:34,s:35,u:1}}}},generated:'2027-01-01T00:00:00Z'})};};});
 if(!(await page.locator('#goai-currency-drawer').evaluate(el=>el.open))) await page.locator('#goai-currency-drawer summary').click();
 await page.locator('#goai-currency-source').selectOption('serbest');
 await page.locator('#goai-from').selectOption('USD'); await page.locator('#goai-to').selectOption('TRY');
 await page.locator('#goai-amount').fill('100');
 await page.locator('#goai-currency-action').click();
 await page.waitForFunction(()=>document.getElementById('goai-currency-status').textContent.includes('Controlled Free'));
 check('pair fixture has exactly one controlled feed request',await worker.evaluate(()=>__pairCalls)===1);
 await page.locator('#goai-from').selectOption('EUR');await page.locator('#goai-to').selectOption('TRY');
 check('supported original currency pair computes normally',await page.locator('#goai-currency-result [data-copy]').getAttribute('data-copy')==='4.000 TRY');
 await page.locator('#goai-currency-source').selectOption('akbank');
 check('missing currency quotation retains original pair and no amount',await page.locator('#goai-from').inputValue()==='EUR'&&await page.locator('#goai-to').inputValue()==='TRY'&&await page.locator('#goai-currency-result [data-copy]').count()===0);
 await page.locator('#goai-currency-swap').click();
 check('unavailable pair can still swap without changing currency identity',await page.locator('#goai-from').inputValue()==='TRY'&&await page.locator('#goai-to').inputValue()==='EUR'&&await page.locator('#goai-currency-result [data-copy]').count()===0);
 await page.locator('#goai-currency-swap').click();
 await page.locator('#goai-currency-source').selectOption('serbest');
 check('returning to supporting provider restores exact original conversion',await page.locator('#goai-from').inputValue()==='EUR'&&await page.locator('#goai-currency-result [data-copy]').getAttribute('data-copy')==='4.000 TRY');
 check('cached pair selection and swapping make no extra provider request',await worker.evaluate(()=>__pairCalls)===1);

 // A failed explicit refresh must invalidate the preceding controlled successful feed.
 await worker.evaluate(()=>{globalThis.__refreshFailure=true;globalThis.fetch=async u=>{if(!u.startsWith('https://www.piyasadoviz.com/'))throw Error('unexpected request');if(__refreshFailure)throw Error('controlled refresh failure');return {status:200,text:async()=>JSON.stringify({sources:{serbest:{label:'Fresh controlled rates',rows:{USD:{b:36,s:37,u:1},EUR:{b:41,s:42,u:1}}}},generated:'2027-01-01T00:00:00Z'})};};});
 await page.locator('#goai-currency-action').click();
 await page.waitForFunction(()=>document.getElementById('goai-currency-status').textContent==='Bağlantı hatası');
 await page.locator('#goai-amount').fill('101');
 check('failed refresh cannot reveal previous cached rates after input changes',await page.locator('#goai-currency-result [data-copy]').count()===0);
 await worker.evaluate(()=>{globalThis.__refreshFailure=false;});
 await page.locator('#goai-currency-action').click();
 await page.waitForFunction(()=>document.querySelector('#goai-currency-result [data-copy]')?.getAttribute('data-copy')==='4.141 TRY');
 check('successful retry shows only the new controlled rate',await page.locator('#goai-currency-result [data-copy]').getAttribute('data-copy')==='4.141 TRY');

 await worker.evaluate(()=>{globalThis.__ipCalls=0;globalThis.fetch=async u=>{if(new URL(u).hostname!=='api.ipify.org')throw Error('unexpected IP fixture');__ipCalls++;return {status:200,text:async()=>JSON.stringify({ip:'192.0.2.42'})};};});
 await page.locator('[data-tab="search"]').click();
 check('system information does not send IP request automatically',await worker.evaluate(()=>__ipCalls)===0);
 check('IP disclosure visible before explicit IP action',await page.locator('#goai-ip-disclosure').isVisible());
 await page.locator('#goai-ip-check').click();
 await page.waitForFunction(()=>document.getElementById('goai-ip').textContent==='192.0.2.42');
 check('explicit IP lookup has one controlled request',await worker.evaluate(()=>__ipCalls)===1);
 check('translation currency and IP actions show no routine dialog',routineDialogs.length===0);
 await page.locator('[data-tab="tools"]').click();
 check('tools/history render',(await page.locator('#goai-content').textContent()).length>100);
 // Global clear requires confirmation, updates the rendered count, persists only tab history.
 await page.locator('#goai-history-drawer > summary').click();
 const historySummary=page.locator('#goai-history-drawer > summary');
 check('controlled operations appear in history',/\([1-9]\d*\)/.test(await historySummary.textContent()));
 expectDestructive=true;
 page.once('dialog',d=>d.dismiss());
 await page.locator('#goai-clear-history').click();
 check('declining global clear retains records',/\([1-9]\d*\)/.test(await historySummary.textContent()));
 page.once('dialog',d=>d.accept());
 await page.locator('#goai-clear-history').click();
 expectDestructive=false;
 check('confirmed global clear removes all displayed history',(await historySummary.textContent()).includes('(0)'));
 await worker.evaluate(async()=>{for(let i=0;i<20;i++){const data=await chrome.storage.session.get(null);if(Object.values(data).some(x=>x?.q==='controlled local test'&&Array.isArray(x.history)&&x.history.length===0))return;await new Promise(r=>setTimeout(r,50))}throw Error('cleared history not persisted');});

 check('Google-origin storage untouched',await page.evaluate(()=>!localStorage.getItem('goai_ui_language')&&!sessionStorage.getItem('goai_mini_v3')));
 // Wait for queued state bridge commits, then same tab reload restores state.
 await worker.evaluate(async()=>{for(let i=0;i<20;i++){const data=await chrome.storage.session.get(null);if(Object.values(data).some(x=>x?.q==='controlled local test'))return;await new Promise(r=>setTimeout(r,50))}throw Error('state not persisted')});
 await page.reload();await launch.waitFor();await launch.click();
 check('native storage.session restores query on reload',await page.locator('#goai-query').inputValue()==='controlled local test');
 await page.locator('[data-tab="tools"]').click();
 check('cleared history stays empty after reload',(await page.locator('#goai-history-drawer > summary').textContent()).includes('(0)'));

 await page.keyboard.press('Escape');
 check('Escape closes panel',!(await page.locator('#goai-panel').isVisible()));
 await page.keyboard.press('Control+Shift+o');
 check('keyboard opens panel',await page.locator('#goai-panel').isVisible());
 check('no page script errors',errs.length===0);
 const mobile=await context.newPage();await mobile.setViewportSize({width:350,height:720});await mobile.goto('https://www.google.com.tr/');await mobile.locator('#goai-launch').click();
 const box=await mobile.locator('#goai-panel').boundingBox();
 check('mobile panel fits width',box.x>=0&&box.x+box.width<=350);
 check('mobile has one visible shared input and all controls fit',await mobile.locator('#goai-query').isVisible()&&await mobile.locator('#goai-panel-search').count()===0&&await mobile.locator('.goai-inputrow').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 await mobile.setViewportSize({width:612,height:408});
 await mobile.screenshot({path:path.join(root,'native-evidence','chromium-search-612x408.png')});
 await mobile.close();
 const excluded=await context.newPage();await excluded.goto('https://www.google.com/sorry/index');await excluded.waitForTimeout(300);
 check('excluded challenge page not injected',await excluded.locator('#goai-root').count()===0);await excluded.close();
 console.log('TOTAL',n);
}finally{await context.close();}
})().catch(e=>{console.error(e);process.exit(1)});
