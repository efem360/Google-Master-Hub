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
 check('launcher announces expanded state and query receives focus',await launch.getAttribute('aria-expanded')==='true'&&await page.evaluate(()=>document.activeElement.id==='goai-query'));
 check('panel controls have descriptive accessible names',await page.locator('#goai-min').getAttribute('aria-label')==='Paneli küçült'&&await page.locator('#goai-close').getAttribute('aria-label')==='Paneli kapat');
 await page.locator('#goai-min').click();
 check('minimize returns focus and announces collapsed state',await launch.getAttribute('aria-expanded')==='false'&&await page.evaluate(()=>document.activeElement.id==='goai-launch'));
 await launch.press('Enter');
 check('keyboard can reopen panel immediately after minimizing',await page.locator('#goai-panel').isVisible()&&await page.evaluate(()=>document.activeElement.id==='goai-query'));
 const color=await page.locator('#goai-panel').evaluate(x=>getComputedStyle(x).backgroundColor);
 check('original background style applied',color==='rgb(16, 22, 38)');
 for(const tab of ['search','tactics','translate','tools']){
 await page.locator('#goai-root [data-tab="'+tab+'"]').click();
 await page.screenshot({path:path.join(root,'native-evidence','chromium-'+tab+'-1280x800.png')});
 }
 await page.locator('#goai-root [data-tab="search"]').click();
 const q=page.locator('#goai-query');await q.fill('controlled local test');
 // IME candidate acceptance must not navigate or create a history entry.
 const unexpectedImePopup=context.waitForEvent('page',{timeout:350}).then(()=>true,()=>false);
 await q.dispatchEvent('keydown',{key:'Enter',isComposing:true,bubbles:true});
 check('composing Enter does not open a search tab',!(await unexpectedImePopup));
 const ordinarySearchPromise=context.waitForEvent('page');
 await q.press('Enter');
 const ordinarySearch=await ordinarySearchPromise;
 await ordinarySearch.waitForURL(u=>u.pathname==='/search');
 check('ordinary Enter opens the completed synthetic query',new URL(ordinarySearch.url()).searchParams.get('q')==='controlled local test');
 await ordinarySearch.close();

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
 await page.locator('#goai-panel-search').fill('Çevrilecek metin');
 check('panel search finds form-only translation drawer',await page.locator('details:has(#goai-translate-text)').isVisible());
 check('panel search hides unrelated hotel drawer',!(await page.locator('details:has(#goai-hotel-search)').isVisible()));
 await page.locator('#goai-panel-search').fill('');
 check('clearing panel search restores hotel drawer',await page.locator('details:has(#goai-hotel-search)').isVisible());
 // Identical endpoints cannot navigate or be copied; distinct airport codes retain behavior.
 const flightSummary=page.locator('details:has(#goai-flight-search) > summary');
 await flightSummary.click();
 await page.locator('#goai-flight-from').fill('IST');
 await page.locator('#goai-flight-to').fill('ist');
 const futureTravelDate=await page.evaluate(()=>{const d=new Date();d.setDate(d.getDate()+7);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');});
 await page.locator('#goai-flight-date').fill(futureTravelDate);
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
 await page.locator('#goai-flight-date').fill('2000-01-01');
 await page.locator('#goai-flight-search').click();
 check('past flight date blocked before opening a tab',context.pages().length===beforeFlight&&(await page.locator('#goai-explain-body').textContent()).includes('Geçmiş uçuş tarihi'));
 await page.locator('#goai-flight-copy').click();
 check('past flight date blocked before copy',(await page.locator('#goai-explain-body').textContent()).includes('Geçmiş uçuş tarihi'));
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
 await page.locator('#goai-hotel-checkin').fill('2000-01-01');
 await page.locator('#goai-hotel-checkout').fill('2000-01-02');
 await page.locator('#goai-hotel-search').click();
 check('past hotel dates blocked before opening a tab',context.pages().length===tabsBeforeHotel&&(await page.locator('#goai-explain-body').textContent()).includes('Geçmiş konaklama tarihi'));
 await page.locator('#goai-hotel-checkin').fill('');
 await page.locator('#goai-hotel-checkout').fill('');
 await hotelSummary.click();
 // No actual remote request: substitute service-worker fetch with a controlled response.
 await worker.evaluate(()=>{globalThis.__calls=[];globalThis.fetch=async (u,opts)=>{__calls.push({u,credentials:opts.credentials,redirect:opts.redirect});return {status:200,text:async()=>JSON.stringify([[['CONTROLLED TRANSLATION']]])};};});
 await page.locator('#goai-content details').first().locator('summary').click();
 // Automatic source cannot be swapped into the target language.
 const swap=page.locator('#goai-swap'),source=page.locator('#goai-source'),target=page.locator('#goai-target');
 await source.selectOption('auto');
 check('automatic source clearly disables impossible swap',await swap.isDisabled()&&await page.locator('#goai-swap-note').isVisible());
 check('automatic source preserves valid target',await target.inputValue()==='tr');
 await source.selectOption('en');
 check('explicit source re-enables swap',await swap.isEnabled()&&!(await page.locator('#goai-swap-note').isVisible()));
 await swap.click();
 check('explicit source and target swap normally',await source.inputValue()==='tr'&&await target.inputValue()==='en');
 await swap.click();
 // A payload that the bridge cannot accept must be stopped before consent or fetch.
 const tooLong='a'.repeat(16001);
 await page.locator('#goai-translate-text').fill(tooLong);
 let invalidDialog=false;
 const denyInvalid=d=>{invalidDialog=true;return d.dismiss();};
 page.on('dialog',denyInvalid);
 await page.locator('#goai-translate').click();
 page.off('dialog',denyInvalid);
 check('oversized translation has local limit guidance and no consent dialog',!invalidDialog&&(await page.locator('#goai-translation-status').textContent()).includes('16.000'));
 check('oversized translation preserves input and causes no network request',await page.locator('#goai-translate-text').inputValue()===tooLong&&(await worker.evaluate(()=>__calls.length))===0);
 await page.locator('#goai-translate-text').fill('non-private synthetic text');
 page.once('dialog',d=>d.dismiss());
 await page.locator('#goai-translate').click();
 check('translation rejection produces no fetch',await worker.evaluate(()=>__calls.length)===0);
 page.once('dialog',d=>d.accept());
 await page.locator('#goai-translate').click();
 await page.waitForFunction(()=>document.getElementById('goai-translation-result').textContent==='CONTROLLED TRANSLATION');
 check('consented native background translation works',await worker.evaluate(()=>__calls.length)===1);
 check('network no cookies or redirects',await worker.evaluate(()=>__calls[0].credentials==='omit'&&__calls[0].redirect==='error'));
 // Whitespace-only responses are rejected before the actual UI can render them.
 await worker.evaluate(()=>{globalThis.fetch=async u=>{if(!u.startsWith('https://translate.googleapis.com/translate_a/single?'))throw Error('unexpected request');return {status:200,text:async()=>JSON.stringify([[['   ']]])};};});
 await page.locator('#goai-translate-text').fill('controlled blank response');
 page.once('dialog',d=>d.accept());
 await page.locator('#goai-translate').click();
 await page.waitForFunction(()=>document.getElementById('goai-translation-status').textContent.includes('Çeviri alınamadı'));
 check('blank service response is rejected and result remains empty',await page.locator('#goai-translation-result.empty').count()===1&&!(await page.locator('#goai-translation-result').textContent()).trim());
 // Two real native messaging requests with controlled deferred translation responses.
 await worker.evaluate(()=>{globalThis.__staleStarted=false;globalThis.__staleBodyRead=false;globalThis.__latestCalls=0;globalThis.fetch=async(u)=>{if(!u.startsWith('https://translate.googleapis.com/translate_a/single?'))throw Error('unexpected request');const q=new URL(u).searchParams.get('q');if(q==='controlled obsolete text'){__staleStarted=true;return await new Promise(resolve=>{globalThis.__releaseStale=()=>resolve({status:200,text:async()=>{__staleBodyRead=true;return JSON.stringify([[['OBSOLETE RESULT']]])}});});}if(q==='controlled latest text'){__latestCalls++;return {status:200,text:async()=>JSON.stringify([[['LATEST RESULT']]])};}throw Error('unexpected text fixture');};});
 await page.locator('#goai-translate-text').fill('controlled obsolete text');
 page.once('dialog',d=>d.accept()); await page.locator('#goai-translate').click();
 await worker.evaluate(async()=>{for(let i=0;i<100&&!__staleStarted;i++)await new Promise(r=>setTimeout(r,10));if(!__staleStarted)throw Error('deferred fixture request not reached');});
 await page.locator('#goai-translate-text').fill('controlled latest text');
 check('changing text immediately clears obsolete translation',await page.locator('#goai-translation-result').evaluate(el=>el.classList.contains('empty')));
 page.once('dialog',d=>d.accept()); await page.locator('#goai-translate').click();
 await page.waitForFunction(()=>document.getElementById('goai-translation-result').textContent==='LATEST RESULT');
 await worker.evaluate(()=>__releaseStale());
 await worker.evaluate(async()=>{for(let i=0;i<100&&!__staleBodyRead;i++)await new Promise(r=>setTimeout(r,10));if(!__staleBodyRead)throw Error('late body not consumed');});
 check('late obsolete native response does not overwrite latest result',await page.evaluate(()=>new Promise(resolve=>{const el=document.getElementById('goai-translation-result');let valid=el.textContent==='LATEST RESULT';const observer=new MutationObserver(()=>{if(el.textContent!=='LATEST RESULT')valid=false;});observer.observe(el,{characterData:true,childList:true,subtree:true});setTimeout(()=>{observer.disconnect();resolve(valid&&el.textContent==='LATEST RESULT')},300);})));
 check('native latest fixture used one controlled request',await worker.evaluate(()=>__latestCalls)===1);

 // Google mode must allow direct pair selection without a local-rate request.
 await worker.evaluate(()=>{globalThis.__googleCurrencyRequests=0;globalThis.fetch=async()=>{globalThis.__googleCurrencyRequests++;throw Error('unexpected background request in Google mode')};});
 await page.locator('#goai-currency-drawer summary').click();
 await page.locator('#goai-currency-source').selectOption('google');
 check('Google currency selectors enabled; bank rate side disabled',await page.locator('#goai-from').isEnabled()&&await page.locator('#goai-to').isEnabled()&&await page.locator('#goai-currency-type').isDisabled());
 await page.locator('#goai-from').selectOption('GBP');
 await page.locator('#goai-to').selectOption('JPY');
 await page.locator('#goai-amount').fill('100');
 const [currencyPopup]=await Promise.all([context.waitForEvent('page'),page.locator('#goai-currency-action').click()]);
 await currencyPopup.waitForURL(u=>u.pathname==='/search');
 check('Google converter uses selected pair in controlled popup',new URL(currencyPopup.url()).searchParams.get('q')==='100 GBP to JPY');
 check('Google mode makes no background currency feed request',await worker.evaluate(()=>__googleCurrencyRequests)===0);
 await currencyPopup.close();
 await page.locator('#goai-currency-source').selectOption('serbest');
 await page.locator('#goai-from').selectOption('USD');await page.locator('#goai-to').selectOption('TRY');
 await page.locator('#goai-currency-drawer summary').click();

 // Local synthetic rate fixture: a fractional dot amount must stay fractional.
 await worker.evaluate(()=>{globalThis.fetch=async(u)=>{if(!u.startsWith('https://www.piyasadoviz.com/'))throw Error('unexpected request');return {status:200,text:async()=>JSON.stringify({sources:{serbest:{label:'Fixture',rows:{USD:{b:35,s:36,u:1},EUR:{b:38,s:39,u:1}}}},generated:'2026-12-31T00:00:00Z'})};};});
 await page.locator('#goai-currency-drawer summary').click();
 await page.locator('#goai-amount').fill('0.125');
 page.once('dialog',d=>d.accept());
 await page.locator('#goai-currency-action').click();
 await page.waitForFunction(()=>document.querySelector('#goai-currency-result [data-copy]'));
 check('currency preserves fractional dot amount',await page.locator('#goai-currency-result [data-copy]').getAttribute('data-copy')==='4,375 TRY');

 // Reject malformed units from the controlled rate feed, then accept a legitimate multi-unit quote.
 await worker.evaluate(()=>{globalThis.__validUnit=false;globalThis.fetch=async(u)=>{if(!u.startsWith('https://www.piyasadoviz.com/'))throw Error('unexpected request');return {status:200,text:async()=>JSON.stringify({sources:{serbest:{label:'Controlled rate',rows:{USD:{b:350,s:360,u:__validUnit?100:-1}}}},generated:'2027-01-01T00:00:00Z'})};};});
 if(!(await page.locator('#goai-currency-drawer').evaluate(el=>el.open))) await page.locator('#goai-currency-drawer summary').click();
 await page.locator('#goai-currency-source').selectOption('serbest');
 await page.locator('#goai-from').selectOption('USD'); await page.locator('#goai-to').selectOption('TRY');
 await page.locator('#goai-amount').fill('100');
 page.once('dialog',d=>d.accept());
 await page.locator('#goai-currency-action').click();
 await page.waitForFunction(()=>document.getElementById('goai-currency-status').textContent==='Kur mevcut değil');
 check('negative supplied rate unit is not rendered or copyable',await page.locator('#goai-currency-result [data-copy]').count()===0);
 await worker.evaluate(()=>{globalThis.__validUnit=true;});
 page.once('dialog',d=>d.accept());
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
 page.once('dialog',d=>d.accept());
 await page.locator('#goai-currency-action').click();
 await page.waitForFunction(()=>document.getElementById('goai-currency-status').textContent==='Kur kaynağı mevcut değil');
 check('missing selected provider used exactly one controlled request',await worker.evaluate(()=>__bankCalls)===1);
 check('missing selected bank has no converted amount',await page.locator('#goai-currency-result [data-copy]').count()===0&&await page.locator('#goai-currency-source').inputValue()==='akbank');
 await worker.evaluate(()=>{globalThis.__bankAvailable=true;});
 page.once('dialog',d=>d.accept());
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
 page.once('dialog',d=>d.accept());await page.locator('#goai-currency-action').click();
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
 page.once('dialog',d=>d.accept());await page.locator('#goai-currency-action').click();
 await page.waitForFunction(()=>document.getElementById('goai-currency-status').textContent==='Bağlantı hatası');
 await page.locator('#goai-amount').fill('101');
 check('failed refresh cannot reveal previous cached rates after input changes',await page.locator('#goai-currency-result [data-copy]').count()===0);
 await worker.evaluate(()=>{globalThis.__refreshFailure=false;});
 page.once('dialog',d=>d.accept());await page.locator('#goai-currency-action').click();
 await page.waitForFunction(()=>document.querySelector('#goai-currency-result [data-copy]')?.getAttribute('data-copy')==='4.141 TRY');
 check('successful retry shows only the new controlled rate',await page.locator('#goai-currency-result [data-copy]').getAttribute('data-copy')==='4.141 TRY');

 await page.locator('[data-tab="tools"]').click();
 check('tools/history render',(await page.locator('#goai-content').textContent()).length>100);
 await page.locator('#goai-history-drawer > summary').click();
 const [csvFile]=await Promise.all([page.waitForEvent('download'),page.locator('#goai-export-csv').click()]);
 const csvText=fs.readFileSync(await csvFile.path(),'utf8');
 check('explicit CSV export retains saved translation input and output',csvText.includes('non-private synthetic text')&&csvText.includes('CONTROLLED TRANSLATION'));
 const [txtFile]=await Promise.all([page.waitForEvent('download'),page.locator('#goai-export-txt').click()]);
 const txtText=fs.readFileSync(await txtFile.path(),'utf8');
 check('explicit TXT export retains saved translation contents',txtText.includes('non-private synthetic text')&&txtText.includes('CONTROLLED TRANSLATION'));

 // Global clear requires confirmation, updates the rendered count, persists only tab history.
 if(!await page.locator('#goai-history-drawer').evaluate(el=>el.open))await page.locator('#goai-history-drawer > summary').click();
 const historySummary=page.locator('#goai-history-drawer > summary');
 check('controlled operations appear in history',/\([1-9]\d*\)/.test(await historySummary.textContent()));
 page.once('dialog',d=>d.dismiss());
 await page.locator('#goai-clear-history').click();
 check('declining global clear retains records',/\([1-9]\d*\)/.test(await historySummary.textContent()));
 page.once('dialog',d=>d.accept());
 await page.locator('#goai-clear-history').click();
 check('confirmed global clear removes all displayed history',(await historySummary.textContent()).includes('(0)'));
 await worker.evaluate(async()=>{for(let i=0;i<20;i++){const data=await chrome.storage.session.get(null);if(Object.values(data).some(x=>x?.q==='controlled local test'&&Array.isArray(x.history)&&x.history.length===0))return;await new Promise(r=>setTimeout(r,50))}throw Error('cleared history not persisted');});

 check('Google-origin storage untouched',await page.evaluate(()=>!localStorage.getItem('goai_ui_language')&&!sessionStorage.getItem('goai_mini_v3')));
 // Wait for queued state bridge commits, then same tab reload restores state.
 await worker.evaluate(async()=>{for(let i=0;i<20;i++){const data=await chrome.storage.session.get(null);if(Object.values(data).some(x=>x?.q==='controlled local test'))return;await new Promise(r=>setTimeout(r,50))}throw Error('state not persisted')});
 await page.reload();await launch.waitFor();await launch.click();
 check('native storage.session restores query on reload',await page.locator('#goai-query').inputValue()==='controlled local test');
 // Same-origin browser tabs have private independent drafts, and closure clears only that tab.
 await page.locator('[data-tab="translate"]').click();
 check('original tab keeps its own translation draft',await page.locator('#goai-translate-text').inputValue()==='controlled latest text');
 const second=await context.newPage();
 await second.goto('https://www.google.com/');
 await second.locator('#goai-launch').click();
 check('new same-origin tab starts without previous query',await second.locator('#goai-query').inputValue()==='');
 await second.locator('[data-tab="translate"]').click();
 check('new same-origin tab does not inherit translation draft',await second.locator('#goai-translate-text').inputValue()==='');
 await second.locator('#goai-query').fill('second controlled Chromium tab');
 if(!await second.locator('#goai-translate-text').isVisible())await second.locator('details:has(#goai-translate-text) > summary').click();
 await second.locator('#goai-translate-text').fill('second synthetic Chromium draft');
 await worker.evaluate(async()=>{for(let i=0;i<30;i++){const s=await chrome.storage.session.get(null);if(Object.values(s).some(x=>x?.q==='second controlled Chromium tab'&&x?.translateText==='second synthetic Chromium draft'))return;await new Promise(r=>setTimeout(r,50));}throw Error('second tab state not persisted')});
 await second.close();await page.bringToFront();
 check('original tab query and draft remain isolated',await page.locator('#goai-query').inputValue()==='controlled local test'&&await page.locator('#goai-translate-text').inputValue()==='controlled latest text');
 await worker.evaluate(async()=>{for(let i=0;i<30;i++){const s=await chrome.storage.session.get(null);if(!Object.values(s).some(x=>x?.q==='second controlled Chromium tab'))return;await new Promise(r=>setTimeout(r,50));}throw Error('closed tab state not cleared')});
 check('closed tab clears only its own stored state',await worker.evaluate(async()=>Object.values(await chrome.storage.session.get(null)).some(x=>x?.q==='controlled local test')));
 await page.locator('[data-tab="tools"]').click();
 check('cleared history stays empty after reload',(await page.locator('#goai-history-drawer > summary').textContent()).includes('(0)'));

 // Add controlled saved results to the real session store to test restored history rendering.
 await worker.evaluate(async()=>{const data=await chrome.storage.session.get(null);const entry=Object.entries(data).find(([,x])=>x?.q==='controlled local test');if(!entry)throw Error('controlled session missing');const [key,value]=entry;await chrome.storage.session.set({[key]:{...value,history:[{type:'currency',date:'01.01.2027 12:00',label:'Controlled result',converted:'300,00',to:'TRY',amount:'10,00',from:'USD',url:''},{type:'currency',date:'01.01.2027 12:00',label:'Incomplete result',url:''}]}});});
 await page.reload();await launch.waitFor();await launch.click();
 await page.locator('[data-tab="tools"]').click();
 await page.locator('#goai-history-drawer > summary').click();
 await page.locator('.goai-day-drawer > summary').first().click();
 check('local currency history offers a result-specific copy control',await page.locator('.goai-history [data-copy-link][title="Sonucu kopyala"]').count()===1);
 check('incomplete currency record does not advertise unusable copy',await page.locator('.goai-history [data-copy-link]').count()===1);

 // Independent multi-day fixture after copy and clear tests; no real user data.
 const savedFixturePrefs=await worker.evaluate(async()=>((await chrome.storage.local.get('gmh.preferences'))['gmh.preferences']||{}));
 await worker.evaluate(async()=>{const data=await chrome.storage.session.get(null);const entry=Object.entries(data).find(([,x])=>x?.q==='controlled local test');if(!entry)throw Error('controlled session missing');const [key,value]=entry;await chrome.storage.session.set({[key]:{...value,history:[{type:'search',date:'01.01.2027 12:00',label:'Same day first',url:''},{type:'search',date:'01.01.2027 12:01',label:'Same day second',url:''},{type:'search',date:'31.12.2026 12:00',label:'Unaffected earlier day',url:''}]}});});
 // Seed the already downloaded language dictionary for this controlled test session.
 await worker.evaluate(async()=>{const p=(await chrome.storage.local.get('gmh.preferences'))['gmh.preferences']||{};await chrome.storage.local.set({'gmh.preferences':{...p,goai_ui_language:'en',goai_ui_pack_en:JSON.stringify({'E-posta gönder, al ve yönet.':'CONTROLLED EMAIL HELP'})}});});
 await page.reload();await launch.waitFor();await launch.click();
 await page.locator('[data-tab="tools"]').click();
 const emailHelp=page.locator('[data-link="https://mail.google.com/"] small');
 check('tools starts with cached localized label',await emailHelp.textContent()==='CONTROLLED EMAIL HELP');
 await page.locator('#goai-history-drawer > summary').click();
 // Many existing synthetic records are present on current main; do not assume only two.
 const totalBefore=await page.locator('[data-delete]').count();
 const days=page.locator('.goai-day-drawer');
 let chosen=-1;
 for(let i=0;i<await days.count();i++){if(await days.nth(i).locator('[data-delete]').count()>=2){chosen=i;break;}}
 assert.ok(chosen>=0,'at least two controlled records on one day');
 const dayValue=await days.nth(chosen).locator('[data-day-delete]').getAttribute('data-day-delete');
 const dayCount=await days.nth(chosen).locator('[data-delete]').count();
 await days.nth(chosen).locator('summary').first().click();
 await days.nth(chosen).locator('[data-delete]').first().click();
 check('individual history deletion preserves localized tools and open drawer',await emailHelp.textContent()==='CONTROLLED EMAIL HELP'&&await page.locator('#goai-history-drawer').evaluate(e=>e.open)&&await page.locator('[data-delete]').count()===totalBefore-1);
 const targetDay=page.locator('.goai-day-drawer').filter({has:page.locator('[data-day-delete="'+dayValue+'"]')});
 if(!await targetDay.evaluate(e=>e.open))await targetDay.locator('summary').first().click();
 page.once('dialog',d=>d.accept());
 await targetDay.locator('[data-day-delete]').click();
 check('daily deletion preserves localized tools and unaffected history',await emailHelp.textContent()==='CONTROLLED EMAIL HELP'&&await page.locator('#goai-history-drawer').evaluate(e=>e.open)&&await page.locator('[data-delete]').count()===totalBefore-dayCount);
 await worker.evaluate(async(p)=>{await chrome.storage.local.set({'gmh.preferences':p})},savedFixturePrefs);
 await page.reload();await launch.waitFor();await launch.click();
 await page.locator('#goai-query').focus();
 await page.keyboard.press('Escape');
 check('Escape closes panel',!(await page.locator('#goai-panel').isVisible()));
 check('Escape restores focus to visible launcher',await page.evaluate(()=>document.activeElement.id==='goai-launch')&&await launch.getAttribute('aria-expanded')==='false');
 await page.keyboard.press('Control+Shift+o');
 check('keyboard opens panel',await page.locator('#goai-panel').isVisible());
 check('no page script errors',errs.length===0);
 // Restore an already downloaded synthetic Urdu pack without any remote translation.
 await worker.evaluate(async()=>{await chrome.storage.local.set({'gmh.preferences':{goai_ui_language:'ur',goai_ui_pack_ur:JSON.stringify({'Hoş geldin!':'CONTROLLED RTL'})}});});
 const rtlPage=await context.newPage();
 await rtlPage.goto('https://www.google.com/');
 await rtlPage.locator('#goai-launch').waitFor({timeout:15000});
 await rtlPage.locator('#goai-launch').click();
 check('restored Urdu interface uses RTL',await rtlPage.locator('#goai-panel').getAttribute('dir')==='rtl'&&await rtlPage.locator('#goai-ui-language').inputValue()==='ur');
 await rtlPage.locator('#goai-ui-language').selectOption('tr');
 await rtlPage.locator('#goai-ui-apply').click();
 await rtlPage.waitForFunction(()=>document.getElementById('goai-panel').dir==='ltr');
 check('switch back to Turkish restores LTR',await rtlPage.locator('#goai-panel').getAttribute('dir')==='ltr');
 await worker.evaluate(async()=>{for(let i=0;i<20;i++){const v=(await chrome.storage.local.get('gmh.preferences'))['gmh.preferences'];if(v?.goai_ui_language==='tr')return;await new Promise(r=>setTimeout(r,50));}throw Error('Turkish preference not persisted');});
 await rtlPage.close();
 // Re-select a previously downloaded pack from extension storage, without remote calls or dialogs.
 await worker.evaluate(async()=>{const data=(await chrome.storage.local.get('gmh.preferences'))['gmh.preferences']||{};await chrome.storage.local.set({'gmh.preferences':{...data,goai_ui_language:'tr',goai_ui_pack_en:JSON.stringify({'Hoş geldin!':'CONTROLLED CACHED'})}});});
 await worker.evaluate(()=>{globalThis.__cacheNetworkRequests=0;globalThis.fetch=async()=>{globalThis.__cacheNetworkRequests++;throw Error('unexpected remote call while reusing UI package')};});
 const cachePage=await context.newPage();
 await cachePage.goto('https://www.google.com/');
 await cachePage.locator('#goai-launch').waitFor({timeout:15000});
 await cachePage.locator('#goai-launch').click();
 await cachePage.locator('#goai-ui-language').selectOption('en');
 let cacheDialogs=0;const cacheDialog=d=>{cacheDialogs++;d.dismiss();};
 cachePage.on('dialog',cacheDialog);
 await cachePage.locator('#goai-ui-apply').click();
 await worker.evaluate(async()=>{for(let i=0;i<25;i++){const p=(await chrome.storage.local.get('gmh.preferences'))['gmh.preferences'];if(p?.goai_ui_language==='en')return;await new Promise(r=>setTimeout(r,80))}throw Error('cached UI preference not persisted');});
 check('stored UI language selected without dialog or background fetch',cacheDialogs===0&&(await worker.evaluate(()=>__cacheNetworkRequests))===0);
 check('stored UI package reused without overwrite',await worker.evaluate(async()=>JSON.parse((await chrome.storage.local.get('gmh.preferences'))['gmh.preferences'].goai_ui_pack_en)['Hoş geldin!']==='CONTROLLED CACHED'));
 await cachePage.locator('#goai-ui-language').selectOption('tr');
 await cachePage.locator('#goai-ui-apply').click();
 await worker.evaluate(async()=>{for(let i=0;i<25;i++){const p=(await chrome.storage.local.get('gmh.preferences'))['gmh.preferences'];if(p?.goai_ui_language==='tr')return;await new Promise(r=>setTimeout(r,80))}throw Error('Turkish preference not restored');});
 await cachePage.close();
 // Switching from an already localized toolbar must translate canonical Turkish attributes.
 await worker.evaluate(async()=>{const p=(await chrome.storage.local.get('gmh.preferences'))['gmh.preferences']||{};await chrome.storage.local.set({'gmh.preferences':{...p,goai_ui_language:'en',goai_ui_pack_en:JSON.stringify({'Ne aramak istiyorsun?':'CONTROLLED OLD SEARCH',"Google'da ara":'CONTROLLED OLD TITLE'})}});globalThis.__catalogRequests=[];globalThis.fetch=async u=>{const url=new URL(u);if(url.hostname!=='translate.googleapis.com')throw Error('unexpected network');const parts=url.searchParams.get('q').split('\nGOAI_TRANSLATION_SEPARATOR_7F3A9C\n');__catalogRequests.push(...parts);return {status:200,text:async()=>JSON.stringify([[[parts.map(x=>'FR:'+x).join('\nGOAI_TRANSLATION_SEPARATOR_7F3A9C\n')]]])};};});
 const languagePage=await context.newPage();
 await languagePage.goto('https://www.google.com/');
 await languagePage.locator('#goai-launch').waitFor({timeout:15000});
 await languagePage.locator('#goai-launch').click();
 check('first localized toolbar starts with cached English placeholder',await languagePage.locator('#goai-query').getAttribute('placeholder')==='CONTROLLED OLD SEARCH');
 await languagePage.locator('#goai-ui-language').selectOption('fr');
 languagePage.once('dialog',d=>d.accept());
 await languagePage.locator('#goai-ui-apply').click();
 await languagePage.waitForFunction(()=>document.getElementById('goai-query').getAttribute('placeholder')==='FR:Ne aramak istiyorsun?',{},{timeout:30000});
 check('second localization uses original toolbar title and ARIA label',await languagePage.locator('#goai-search').getAttribute('title')==="FR:Google'da ara"&&await languagePage.locator('#goai-search').getAttribute('aria-label')==="FR:Google'da ara");
 check('controlled catalog receives original Turkish labels not prior English values',await worker.evaluate(()=>__catalogRequests.includes('Ne aramak istiyorsun?')&&__catalogRequests.includes("Google'da ara")&&!__catalogRequests.includes('CONTROLLED OLD SEARCH')&&!__catalogRequests.includes('CONTROLLED OLD TITLE')));
 await languagePage.locator('#goai-ui-language').selectOption('tr');
 await languagePage.locator('#goai-ui-apply').click();
 await worker.evaluate(async()=>{for(let i=0;i<25;i++){const p=(await chrome.storage.local.get('gmh.preferences'))['gmh.preferences'];if(p?.goai_ui_language==='tr')return;await new Promise(r=>setTimeout(r,80))}throw Error('Turkish preference not restored');});
 await languagePage.close();
 // Seed a previously downloaded controlled language pack. No remote calls.
 await worker.evaluate(async()=>{const data=(await chrome.storage.local.get('gmh.preferences'))['gmh.preferences']||{};await chrome.storage.local.set({'gmh.preferences':{...data,goai_ui_language:'en',goai_ui_pack_en:JSON.stringify({'Her pikselinde alın teri var.':'CONTROLLED SLOGAN ONE','Satır satır işlendi.':'CONTROLLED SLOGAN TWO'})}});});
 const sloganPage=await context.newPage();
 await sloganPage.goto('https://www.google.com/');
 await sloganPage.locator('#goai-launch').click();
 const slogan=sloganPage.locator('#goai-dynamic-slogan');
 check('restored translated slogan renders immediately',(await slogan.textContent())==='CONTROLLED SLOGAN ONE');
 await sloganPage.waitForFunction(()=>document.getElementById('goai-dynamic-slogan').textContent==='CONTROLLED SLOGAN TWO',{},{timeout:8000});
 check('translated slogan rotates without reverting to Turkish',(await slogan.textContent())==='CONTROLLED SLOGAN TWO');
 await sloganPage.locator('#goai-ui-language').selectOption('tr');
 await sloganPage.locator('#goai-ui-apply').click();
 check('switching to Turkish restores original slogans',['Her pikselinde alın teri var.','Satır satır işlendi.','Sabırla örüldü, özenle sunuldu.'].includes(await slogan.textContent()));
 await sloganPage.close();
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
