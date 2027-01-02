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

 // Real extension controls: incomplete site input must not navigate, valid
 // mixed-case URL prefixes and one-character extensions must survive the query.
 const filtersPage=await context.newPage();await filtersPage.goto('https://www.google.com/');
 await filtersPage.locator('#goai-launch').click();
 await filtersPage.locator('details:has(#goai-site) > summary').click();
 await filtersPage.locator('#goai-site').fill('https://');
 const invalidSitePopup=context.waitForEvent('page',{timeout:500}).then(()=>true,()=>false);
 await filtersPage.locator('#goai-search').click();
 check('empty normalized site filter does not open a search tab',!(await invalidSitePopup)&&await filtersPage.evaluate(()=>document.activeElement.id==='goai-query'));
 await filtersPage.locator('#goai-site').fill('HTTPS://example.org/docs/');
 const [sitePopup]=await Promise.all([context.waitForEvent('page'),filtersPage.locator('#goai-search').click()]);
 await sitePopup.waitForURL(u=>u.pathname==='/search');
 check('valid mixed-case site-only input opens normalized controlled query',new URL(sitePopup.url()).searchParams.get('q')==='site:example.org/docs');
 await sitePopup.close();
 await filtersPage.locator('#goai-query').fill('fixture');await filtersPage.locator('#goai-filetype').fill('.C,h,PDF');
 const [filePopup]=await Promise.all([context.waitForEvent('page'),filtersPage.locator('#goai-search').click()]);
 await filePopup.waitForURL(u=>u.pathname==='/search');
 check('native search keeps site prefix and one-character filetypes',new URL(filePopup.url()).searchParams.get('q')==='fixture site:example.org/docs (filetype:c OR filetype:h OR filetype:pdf)');
 await filePopup.close();
 // The real excluded-words field must ignore standalone minus markers without
 // suppressing ordinary exclusions or changing the selected page.
 await filtersPage.locator('#goai-query').fill('');
 await filtersPage.locator('#goai-site').fill('');
 await filtersPage.locator('#goai-filetype').fill('');
 await filtersPage.locator('#goai-exclude').fill('- --');
 const invalidExcludePopup=context.waitForEvent('page',{timeout:500}).then(()=>true,()=>false);
 await filtersPage.locator('#goai-search').click();
 check('bare exclusion markers do not open a search tab',!(await invalidExcludePopup)&&await filtersPage.evaluate(()=>document.activeElement.id==='goai-query'));
 await filtersPage.locator('#goai-query').fill('fixture');
 await filtersPage.locator('#goai-exclude').fill('demo - -- -spam');
 const [excludePopup]=await Promise.all([context.waitForEvent('page'),filtersPage.locator('#goai-search').click()]);
 await excludePopup.waitForURL(u=>u.pathname==='/search');
 check('native search keeps valid exclusion terms only',new URL(excludePopup.url()).searchParams.get('q')==='fixture -demo -spam');
 await excludePopup.close();await filtersPage.close();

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
 await q.fill('controlled local test');
 await page.locator('[data-tab="tactics"]').click();
 check('discover/tactics tools render',(await page.locator('#goai-content').textContent()).length>100);
 // The default Web result mode must not override an explicit image tactic.
 const imagePopupPromise=context.waitForEvent('page');
 await page.locator('[data-tactic="images"]').click();
 const imagePopup=await imagePopupPromise;
 await imagePopup.waitForURL(u=>u.pathname==='/search');
 const imageQuery=new URL(imagePopup.url()).searchParams;
 check('image tactic opens only the explicit vertical',imageQuery.get('tbm')==='isch'&&!imageQuery.has('udm'));
 await imagePopup.close();

 await page.locator('[data-tab="translate"]').click();
 check('translation and travel render',await page.locator('#goai-translate').count()===1&&await page.locator('#goai-hotel-search').count()===1);
 // A reversed hotel date range must be rejected without opening any travel tab.
 const hotelSummary=page.locator('details:has(#goai-hotel-search) > summary');
 await hotelSummary.click();
 await page.locator('#goai-hotel-city').fill('Ankara');
 await page.locator('#goai-hotel-checkin').fill('2027-02-08');
 await page.locator('#goai-hotel-checkout').fill('2027-02-07');
 const tabsBeforeHotel=context.pages().length;
 await page.locator('#goai-hotel-search').click();
 check('reversed hotel dates rejected in panel',await page.locator('#goai-explain-body').textContent().then(t=>t.includes('Çıkış tarihi geçersiz')));
 check('invalid hotel dates do not open a browser tab',context.pages().length===tabsBeforeHotel);
 await hotelSummary.click();
 // Form-only drawers must be searchable by visible labels, not just by summary.
 await page.locator('#goai-panel-search').fill('Çevrilecek metin');
 check('panel search finds form-only translation drawer',await page.locator('details:has(#goai-translate-text)').isVisible());
 check('panel search hides unrelated hotel drawer',!(await page.locator('details:has(#goai-hotel-search)').isVisible()));
 await page.locator('#goai-panel-search').fill('');
 check('clearing panel search restores hotel drawer',await page.locator('details:has(#goai-hotel-search)').isVisible());
 // Identical endpoints must not open a travel page or permit copying an invalid route.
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
 // Historic dates must be rejected locally before any Google Travel tab or clipboard action.
 const travelFlightSummary=page.locator('details:has(#goai-flight-search) > summary');
 await travelFlightSummary.click();
 await page.locator('#goai-flight-from').fill('ESB');await page.locator('#goai-flight-to').fill('IST');
 await page.locator('#goai-flight-date').fill('2000-01-01');await page.locator('#goai-flight-oneway').click();
 const travelPageCount=context.pages().length;
 await page.locator('#goai-flight-search').click();
 check('past flight date blocked before opening a tab',context.pages().length===travelPageCount&&(await page.locator('#goai-explain-body').textContent()).includes('Geçmiş uçuş tarihi'));
 await page.locator('#goai-flight-copy').click();
 check('past flight date blocked before copy',(await page.locator('#goai-explain-body').textContent()).includes('Geçmiş uçuş tarihi'));
 await travelFlightSummary.click();
 const travelHotelSummary=page.locator('details:has(#goai-hotel-search) > summary');
 await travelHotelSummary.click();await page.locator('#goai-hotel-city').fill('Ankara');
 await page.locator('#goai-hotel-checkin').fill('2000-01-01');
 await page.locator('#goai-hotel-checkout').fill('2000-01-02');
 await page.locator('#goai-hotel-search').click();
 check('past hotel dates blocked before opening a tab',context.pages().length===travelPageCount&&(await page.locator('#goai-explain-body').textContent()).includes('Geçmiş konaklama tarihi'));
 await travelHotelSummary.click();

 // No actual remote request: substitute service-worker fetch with a controlled response.
 await worker.evaluate(()=>{globalThis.__calls=[];globalThis.fetch=async (u,opts)=>{__calls.push({u,credentials:opts.credentials,redirect:opts.redirect});return {status:200,text:async()=>JSON.stringify([[['CONTROLLED TRANSLATION']]])};};});
 await page.locator('#goai-content details').first().locator('summary').click();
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
 await page.locator('#goai-translate-text').fill('non-private synthetic text');
 page.once('dialog',d=>d.dismiss());
 await page.locator('#goai-translate').click();
 check('translation rejection produces no fetch',await worker.evaluate(()=>__calls.length)===0);
 page.once('dialog',d=>d.accept());
 await page.locator('#goai-translate').click();
 await page.waitForFunction(()=>document.getElementById('goai-translation-result').textContent==='CONTROLLED TRANSLATION');
 check('consented native background translation works',await worker.evaluate(()=>__calls.length)===1);
 check('network no cookies or redirects',await worker.evaluate(()=>__calls[0].credentials==='omit'&&__calls[0].redirect==='error'));
 // A whitespace-only service response must be treated as failure, not a result.
 await worker.evaluate(()=>{globalThis.fetch=async()=>({status:200,text:async()=>JSON.stringify([[['   ']]])});});
 await page.locator('#goai-translate-text').fill('controlled blank response');
 page.once('dialog',d=>d.accept());
 await page.locator('#goai-translate').click();
 await page.waitForFunction(()=>document.getElementById('goai-translation-status').textContent.includes('Çeviri alınamadı'));
 check('blank service response is rejected and result remains empty',await page.locator('#goai-translation-result.empty').count()===1&&!(await page.locator('#goai-translation-result').textContent()).trim());
 // Google mode must allow direct pair selection, without a local-rate request.
 await page.locator('#goai-currency-drawer summary').click();
 await page.locator('#goai-currency-source').selectOption('google');
 check('Google currency selectors enabled; bank rate side disabled',await page.locator('#goai-from').isEnabled()&&await page.locator('#goai-to').isEnabled()&&await page.locator('#goai-currency-type').isDisabled());
 await page.locator('#goai-from').selectOption('GBP');
 await page.locator('#goai-to').selectOption('JPY');
 await page.locator('#goai-amount').fill('100');
 const [currencyPopup]=await Promise.all([context.waitForEvent('page'),page.locator('#goai-currency-action').click()]);
 await currencyPopup.waitForURL(u=>u.pathname==='/search');
 check('Google converter uses selected pair in controlled popup',new URL(currencyPopup.url()).searchParams.get('q')==='100 GBP to JPY');
 check('Google mode makes no background currency feed request',await worker.evaluate(()=>__calls.length)===1);
 await currencyPopup.close();
 await page.locator('#goai-currency-source').selectOption('serbest');
 await page.locator('#goai-from').selectOption('USD');
 await page.locator('#goai-to').selectOption('TRY');
 // Use a synthetic rate feed to verify stale rates never survive a failed refresh.
 await worker.evaluate(()=>{globalThis.__currencyFail=false;globalThis.fetch=async(u)=>{if(!u.startsWith('https://www.piyasadoviz.com/'))throw Error('unexpected request');if(__currencyFail)throw Error('controlled network failure');return {status:200,text:async()=>JSON.stringify({sources:{serbest:{label:'Fixture',rows:{USD:{b:35,s:36,u:1},EUR:{b:38,s:39,u:1}}}},generated:'2026-12-31T00:00:00Z'})};};});
 await page.locator('#goai-amount').fill('0.125');
 page.once('dialog',d=>d.accept());
 await page.locator('#goai-currency-action').click();
 await page.waitForFunction(()=>document.querySelector('#goai-currency-result [data-copy]'));
 check('synthetic currency refresh yields a result',await page.locator('#goai-currency-result [data-copy]').count()===1);
 check('currency preserves fractional dot amount',await page.locator('#goai-currency-result [data-copy]').getAttribute('data-copy')==='4,375 TRY');
 await worker.evaluate(()=>{globalThis.__currencyFail=true;});
 page.once('dialog',d=>d.accept());
 await page.locator('#goai-currency-action').click();
 await page.waitForFunction(()=>document.getElementById('goai-currency-status').textContent==='Bağlantı hatası');
 await page.locator('#goai-amount').fill('101');
 check('failed currency refresh cannot reveal previously cached rate after amount changes',await page.locator('#goai-currency-result [data-copy]').count()===0);
 // A missing bank rate must not silently use a different source.
 await worker.evaluate(()=>{globalThis.__bankAvailable=false;globalThis.fetch=async(u)=>{if(!u.startsWith('https://www.piyasadoviz.com/'))throw Error('unexpected request');const sources={serbest:{label:'Controlled Free Market',rows:{USD:{b:35,s:36,u:1}}}};if(__bankAvailable)sources.akbank={label:'Controlled Akbank',rows:{USD:{b:34,s:35,u:1}}};return {status:200,text:async()=>JSON.stringify({sources,generated:'2027-01-01T00:00:00Z'})};};});
 await page.locator('#goai-amount').fill('100');
 await page.locator('#goai-currency-source').selectOption('akbank');
 page.once('dialog',d=>d.accept());
 await page.locator('#goai-currency-action').click();
 await page.waitForFunction(()=>document.getElementById('goai-currency-status').textContent==='Kur kaynağı mevcut değil');
 check('missing selected bank has no converted amount',await page.locator('#goai-currency-result [data-copy]').count()===0&&await page.locator('#goai-currency-source').inputValue()==='akbank');
 await worker.evaluate(()=>{globalThis.__bankAvailable=true;});
 page.once('dialog',d=>d.accept());
 await page.locator('#goai-currency-action').click();
 await page.waitForFunction(()=>document.getElementById('goai-currency-status').textContent.includes('Controlled Akbank'));
 check('same bank selection recovers on a successful retry',await page.locator('#goai-currency-source').inputValue()==='akbank'&&await page.locator('#goai-currency-result [data-copy]').getAttribute('data-copy')==='3.400 TRY');
 // Reject malformed units from the controlled rate feed, then accept a legitimate multi-unit quote.
 await worker.evaluate(()=>{globalThis.__validUnit=false;globalThis.fetch=async(u)=>{if(!u.startsWith('https://www.piyasadoviz.com/'))throw Error('unexpected request');return {status:200,text:async()=>JSON.stringify({sources:{serbest:{label:'Controlled rate',rows:{USD:{b:350,s:360,u:__validUnit?100:-1}}}},generated:'2027-01-01T00:00:00Z'})};};});
 await page.locator('#goai-currency-source').selectOption('serbest');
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
 // A provider may omit a selected currency without omitting the provider itself.
 await worker.evaluate(()=>{globalThis.fetch=async u=>{if(!u.startsWith('https://www.piyasadoviz.com/'))throw Error('unexpected request');return {status:200,text:async()=>JSON.stringify({sources:{serbest:{label:'Controlled Free',rows:{USD:{b:35,s:36,u:1},EUR:{b:40,s:41,u:1}}},akbank:{label:'Controlled Bank',rows:{USD:{b:34,s:35,u:1}}}},generated:'2027-01-01T00:00:00Z'})};};});
 await page.locator('#goai-currency-source').selectOption('serbest');
 await page.locator('#goai-amount').fill('100');
 page.once('dialog',d=>d.accept());await page.locator('#goai-currency-action').click();
 await page.waitForFunction(()=>document.getElementById('goai-currency-status').textContent.includes('Controlled Free'));
 await page.locator('#goai-from').selectOption('EUR');await page.locator('#goai-to').selectOption('TRY');
 check('supported original currency pair computes normally',await page.locator('#goai-currency-result [data-copy]').getAttribute('data-copy')==='4.000 TRY');
 await page.locator('#goai-currency-source').selectOption('akbank');
 check('missing currency quotation retains original pair and no amount',await page.locator('#goai-from').inputValue()==='EUR'&&await page.locator('#goai-to').inputValue()==='TRY'&&await page.locator('#goai-currency-result [data-copy]').count()===0);
 await page.locator('#goai-currency-swap').click();
 check('unavailable pair can still swap without changing currency identity',await page.locator('#goai-from').inputValue()==='TRY'&&await page.locator('#goai-to').inputValue()==='EUR'&&await page.locator('#goai-currency-result [data-copy]').count()===0);
 await page.locator('#goai-currency-swap').click();
 await page.locator('#goai-currency-source').selectOption('serbest');
 check('returning to supporting provider restores exact original conversion',await page.locator('#goai-from').inputValue()==='EUR'&&await page.locator('#goai-currency-result [data-copy]').getAttribute('data-copy')==='4.000 TRY');
 await page.locator('[data-tab="tools"]').click();
 check('tools/history render',(await page.locator('#goai-content').textContent()).length>100);
 await page.locator('#goai-history-drawer > summary').click();
 const [csvFile]=await Promise.all([page.waitForEvent('download'),page.locator('#goai-export-csv').click()]);
 const csvText=fs.readFileSync(await csvFile.path(),'utf8');
 check('explicit CSV export retains saved translation input and output',csvText.includes('non-private synthetic text')&&csvText.includes('CONTROLLED TRANSLATION'));
 const [txtFile]=await Promise.all([page.waitForEvent('download'),page.locator('#goai-export-txt').click()]);
 const txtText=fs.readFileSync(await txtFile.path(),'utf8');
 check('explicit TXT export retains saved translation contents',txtText.includes('non-private synthetic text')&&txtText.includes('CONTROLLED TRANSLATION'));

 // The original global clear button must require consent, persist deletion, and keep other tab state.
 const historySummary=page.locator('#goai-history-drawer > summary');
 check('controlled translation appears in history',/\([1-9]\d*\)/.test(await historySummary.textContent()));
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

 // Same-origin browser tabs have private independent drafts, and closure clears only that tab.
 await page.locator('[data-tab="translate"]').click();
 check('original tab keeps its own translation draft',await page.locator('#goai-translate-text').inputValue()==='controlled blank response');
 const second=await context.newPage();
 await second.goto('https://www.google.com/');
 await second.locator('#goai-launch').click();
 check('new same-origin tab starts without previous query',await second.locator('#goai-query').inputValue()==='');
 await second.locator('[data-tab="translate"]').click();
 check('new same-origin tab does not inherit translation draft',await second.locator('#goai-translate-text').inputValue()==='');
 await second.locator('#goai-query').fill('second controlled Chromium tab');
 await worker.evaluate(async()=>{for(let i=0;i<30;i++){const s=await chrome.storage.session.get(null);if(Object.values(s).some(x=>x?.q==='second controlled Chromium tab'))return;await new Promise(r=>setTimeout(r,50));}throw Error('second tab state not persisted')});
 await second.close();await page.bringToFront();
 check('original tab query and draft remain isolated',await page.locator('#goai-query').inputValue()==='controlled local test'&&await page.locator('#goai-translate-text').inputValue()==='controlled blank response');
 await worker.evaluate(async()=>{for(let i=0;i<30;i++){const s=await chrome.storage.session.get(null);if(!Object.values(s).some(x=>x?.q==='second controlled Chromium tab'))return;await new Promise(r=>setTimeout(r,50));}throw Error('closed tab state not cleared')});
 check('closed tab clears only its own stored state',await worker.evaluate(async()=>Object.values(await chrome.storage.session.get(null)).some(x=>x?.q==='controlled local test')));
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
 await worker.evaluate(()=>{globalThis.__cachedNetwork=0;globalThis.fetch=async()=>{__cachedNetwork++;throw Error('unexpected cache request');};});
 const cachePage=await context.newPage();
 await cachePage.goto('https://www.google.com/');
 await cachePage.locator('#goai-launch').click();
 await cachePage.locator('#goai-ui-language').selectOption('en');
 let cacheDialogs=0;const cacheDialog=d=>{cacheDialogs++;d.dismiss();};
 cachePage.on('dialog',cacheDialog);
 await cachePage.locator('#goai-ui-apply').click();
 await worker.evaluate(async()=>{for(let i=0;i<25;i++){const p=(await chrome.storage.local.get('gmh.preferences'))['gmh.preferences'];if(p?.goai_ui_language==='en')return;await new Promise(r=>setTimeout(r,80))}throw Error('cached UI preference not persisted');});
 check('stored UI language selected without dialog or background fetch',cacheDialogs===0&&(await worker.evaluate(()=>__cachedNetwork))===0);
 check('stored UI package reused without overwrite',await worker.evaluate(async()=>JSON.parse((await chrome.storage.local.get('gmh.preferences'))['gmh.preferences'].goai_ui_pack_en)['Hoş geldin!']==='CONTROLLED CACHED'));
 await cachePage.close();
 // Switching from an already localized toolbar must translate canonical Turkish attributes.
 await worker.evaluate(async()=>{const p=(await chrome.storage.local.get('gmh.preferences'))['gmh.preferences']||{};await chrome.storage.local.set({'gmh.preferences':{...p,goai_ui_language:'en',goai_ui_pack_en:JSON.stringify({'Ne aramak istiyorsun?':'CONTROLLED OLD SEARCH',"Google'da ara":'CONTROLLED OLD TITLE'})}});globalThis.__catalogRequests=[];globalThis.fetch=async u=>{const url=new URL(u);if(url.hostname!=='translate.googleapis.com')throw Error('unexpected network');const parts=url.searchParams.get('q').split('\nGOAI_TRANSLATION_SEPARATOR_7F3A9C\n');__catalogRequests.push(...parts);return {status:200,text:async()=>JSON.stringify([[[parts.map(x=>'FR:'+x).join('\nGOAI_TRANSLATION_SEPARATOR_7F3A9C\n')]]])};};});
 const languagePage=await context.newPage();
 await languagePage.goto('https://www.google.com/');
 await languagePage.locator('#goai-launch').click();
 check('first localized toolbar starts with cached English placeholder',await languagePage.locator('#goai-query').getAttribute('placeholder')==='CONTROLLED OLD SEARCH');
 await languagePage.locator('#goai-ui-language').selectOption('fr');
 languagePage.once('dialog',d=>d.accept());
 await languagePage.locator('#goai-ui-apply').click();
 await languagePage.waitForFunction(()=>document.getElementById('goai-query').getAttribute('placeholder')==='FR:Ne aramak istiyorsun?',{},{timeout:30000});
 check('second localization uses original toolbar title and ARIA label',await languagePage.locator('#goai-search').getAttribute('title')==="FR:Google'da ara"&&await languagePage.locator('#goai-search').getAttribute('aria-label')==="FR:Google'da ara");
 check('controlled catalog receives original Turkish labels not prior English values',await worker.evaluate(()=>__catalogRequests.includes('Ne aramak istiyorsun?')&&__catalogRequests.includes("Google'da ara")&&!__catalogRequests.includes('CONTROLLED OLD SEARCH')&&!__catalogRequests.includes('CONTROLLED OLD TITLE')));
 await languagePage.close();

 // Independent locale/history fixture. Populate real local records via the UI, not a racing storage seed.
 await worker.evaluate(async()=>{const p=(await chrome.storage.local.get('gmh.preferences'))['gmh.preferences']||{};await chrome.storage.local.set({'gmh.preferences':{...p,goai_ui_language:'en',goai_ui_pack_en:JSON.stringify({'E-posta gönder, al ve yönet.':'CONTROLLED EMAIL HELP'})}});globalThis.fetch=async u=>{if(new URL(u).hostname!=='translate.googleapis.com')throw Error('unexpected network');return {status:200,text:async()=>JSON.stringify([[['LOCALE FIXTURE TRANSLATION']]])};};});
 const historyLocalePage=await context.newPage();await historyLocalePage.goto('https://www.google.com/');await historyLocalePage.locator('#goai-launch').click();
 await historyLocalePage.locator('#goai-query').fill('synthetic locale fixture');
 const addLocaleRecord=async text=>{
   await historyLocalePage.locator('[data-tab="translate"]').click();
   await historyLocalePage.locator('#goai-content details').first().locator('summary').click();
   await historyLocalePage.locator('#goai-translate-text').fill(text);
   historyLocalePage.once('dialog',d=>d.accept());
   await historyLocalePage.locator('#goai-translate').click();
   await historyLocalePage.waitForFunction(()=>document.getElementById('goai-translation-result').textContent==='LOCALE FIXTURE TRANSLATION');
 };
 await addLocaleRecord('first synthetic locale text');
 // The translation drawer is already open; the second explicit action does not toggle it.
 await historyLocalePage.locator('#goai-translate-text').fill('second synthetic locale text');
 historyLocalePage.once('dialog',d=>d.accept());await historyLocalePage.locator('#goai-translate').click();
 await worker.evaluate(async()=>{for(let i=0;i<60;i++){const data=await chrome.storage.session.get(null);if(Object.values(data).some(x=>x?.q==='synthetic locale fixture'&&x.history?.length===2))return;await new Promise(r=>setTimeout(r,50))}throw Error('two fixture histories did not persist')});
 await historyLocalePage.locator('[data-tab="tools"]').click();
 const emailHelp=historyLocalePage.locator('[data-link="https://mail.google.com/"] small');
 check('tools starts with cached localized label',await emailHelp.textContent()==='CONTROLLED EMAIL HELP');
 await historyLocalePage.locator('#goai-history-drawer > summary').click();
 await historyLocalePage.locator('.goai-day-drawer > summary').first().click();
 await historyLocalePage.locator('[data-delete]').first().click();
 check('individual history deletion preserves localized tools and open drawer',await emailHelp.textContent()==='CONTROLLED EMAIL HELP'&&await historyLocalePage.locator('#goai-history-drawer').evaluate(e=>e.open)&&await historyLocalePage.locator('[data-delete]').count()===1);
 await historyLocalePage.locator('.goai-day-drawer > summary').first().click();
 historyLocalePage.once('dialog',d=>d.accept());await historyLocalePage.locator('[data-day-delete]').first().click();
 check('daily deletion preserves localized tools and open drawer',await emailHelp.textContent()==='CONTROLLED EMAIL HELP'&&await historyLocalePage.locator('#goai-history-drawer').evaluate(e=>e.open)&&await historyLocalePage.locator('[data-delete]').count()===0);
 // Generate a fresh fixture record and independently verify the overlap with global clear.
 await addLocaleRecord('third synthetic locale text');
 await historyLocalePage.locator('[data-tab="tools"]').click();
 await historyLocalePage.locator('#goai-history-drawer > summary').click();
 historyLocalePage.once('dialog',d=>d.accept());await historyLocalePage.locator('#goai-clear-history').click();
 check('combined global clear preserves localized tools and open drawer',await emailHelp.textContent()==='CONTROLLED EMAIL HELP'&&await historyLocalePage.locator('#goai-history-drawer').evaluate(e=>e.open)&&await historyLocalePage.locator('[data-delete]').count()===0);
 await historyLocalePage.close();

 await worker.evaluate(async()=>{const p=(await chrome.storage.local.get('gmh.preferences'))['gmh.preferences']||{};await chrome.storage.local.set({'gmh.preferences':{...p,goai_ui_language:'tr'}});});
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
 await sloganPage.waitForFunction(()=>['Her pikselinde alın teri var.','Satır satır işlendi.','Sabırla örüldü, özenle sunuldu.'].includes(document.getElementById('goai-dynamic-slogan').textContent));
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
