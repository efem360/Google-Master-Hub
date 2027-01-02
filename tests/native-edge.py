"""Actual native Edge installation of the exact checked CI artifact; isolated fixture only."""
import hashlib, json, os, re, shutil, time, zipfile
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
from selenium import webdriver
from selenium.webdriver.edge.options import Options
from selenium.webdriver.edge.service import Service
from playwright.sync_api import sync_playwright

evidence=Path('native-evidence');evidence.mkdir(exist_ok=True)
version=json.loads(Path('package.json').read_text(encoding='utf-8'))['version']
package=Path(f'exact/google-master-hub-{version}-chrome.zip')
crx=Path('exact/edge-candidate.crx')
result={'status':'BLOCKED','source_commit':os.environ['SOURCE_SHA'],'scope':'Native Microsoft Edge; exact test-packed CI ZIP; synthetic Google pages; no user account, vendor or storefront traffic','checks':[]}
stage='artifact verification';driver=None
def check(name,condition):
    assert condition,name
    result['checks'].append(name)
    print('PASS',len(result['checks']),name,flush=True)
try:
    digest=hashlib.sha256(package.read_bytes()).hexdigest()
    assert digest==os.environ['CHROME_PACKAGE_SHA']
    result['package_sha256']=digest
    result['crx_sha256']=hashlib.sha256(crx.read_bytes()).hexdigest()
    with zipfile.ZipFile(package) as z:
        m=json.loads(z.read('manifest.json'))
        assert m['manifest_version']==3 and m['version']==version and m['default_locale']=='tr'
        assert m['name']=='__MSG_extensionName__' and json.loads(z.read('_locales/tr/messages.json'))['extensionName']['message']=='Google Master Hub'
        assert len([n for n in z.namelist() if n.startswith('_locales/') and n.endswith('/messages.json')])==55
        assert 'AUTHORS.md' in z.namelist() and 'LICENSE' in z.namelist()
    edge=Path(os.environ['EDGE_BINARY'])
    edgedriver=shutil.which('msedgedriver') or os.environ.get('EDGEDRIVER_BINARY')
    assert edge.is_file() and edgedriver
    opts=Options();opts.binary_location=str(edge);opts.add_extension(str(crx.resolve()));opts.add_argument('--no-first-run')
    stage='native Edge session'
    driver=webdriver.Edge(service=Service(edgedriver,log_output=os.devnull),options=opts)
    cap=driver.capabilities
    assert str(cap.get('browserName','')).lower() in ('microsoftedge','msedge')
    result['browserVersion']=cap.get('browserVersion','unknown')
    addr=cap.get('ms:edgeOptions',{}).get('debuggerAddress','')
    assert re.fullmatch(r'(?:127\.0\.0\.1|localhost):\d+',addr)
    allowed=['https://www.google.com/','https://www.google.com.tr/','https://www.google.com/sorry/index']
    fixture='<!doctype html><html><head><title>GMH controlled Edge fixture</title></head><body><h1>Controlled search fixture</h1></body></html>'
    expected_search='intitle:"controlled Edge fixture" site:example.com filetype:pdf'
    def controlled_search_url(url):
        u=urlsplit(url)
        return u.scheme=='https' and u.netloc=='www.google.com' and u.path=='/search' and parse_qs(u.query)=={'q':[expected_search],'gl':['us'],'hl':['en'],'lr':['lang_en'],'pws':['0'],'udm':['14']}

    summaries=list(json.loads(Path('docs/metadata-short-descriptions.json').read_text(encoding='utf-8')).values())
    with sync_playwright() as p:
        browser=p.chromium.connect_over_cdp('http://'+addr,timeout=15000)
        context=browser.contexts[0]
        context.route('**/*',lambda r:r.fulfill(status=200,content_type='text/html; charset=utf-8',body=fixture) if (r.request.url in allowed or controlled_search_url(r.request.url)) and r.request.resource_type=='document' else r.abort())
        page=context.new_page();page.set_viewport_size({'width':1280,'height':800})
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        response=page.goto(allowed[0],wait_until='domcontentloaded',timeout=15000)
        assert response.status==200 and page.title()=='GMH controlled Edge fixture'
        stage='runtime identity'
        deadline=time.monotonic()+15;worker=None
        while time.monotonic()<deadline:
            for w in context.service_workers:
                if not w.url.startswith('chrome-extension://'):continue
                try:
                    identity=w.evaluate("() => ({name:chrome.i18n.getMessage('extensionName'),description:chrome.i18n.getMessage('extensionDescription'),version:chrome.runtime.getManifest().version})")
                except Exception:continue
                if identity['name']=='Google Master Hub' and identity['version']==version and identity['description'] in summaries:
                    worker=w;break
            if worker:break
            page.wait_for_timeout(100)
        assert worker is not None
        result['status']='FAIL'
        check('actual Edge localized MV3 runtime and exact version',True)
        stage='panel launch and operations'
        launch=page.locator('#goai-launch');panel=page.locator('#goai-panel')
        launch.wait_for(timeout=15000)
        check('launcher injects once',launch.count()==1)
        check('panel hidden initially',not panel.is_visible())
        page.bring_to_front();launch.click();panel.wait_for(state='visible')
        check('panel opens with original style',panel.evaluate('(x)=>getComputedStyle(x).backgroundColor')=='rgb(16, 22, 38)')
        query=page.locator('#goai-query');query.fill('controlled Edge fixture')
        page.locator('#goai-content details').first.locator('summary').click()
        page.locator('[data-op="intitle:"]').click()
        check('advanced search operator preview',page.locator('[data-remove-token="operator:intitle:"]').count()==1)
        page.locator('details:has(#goai-site) > summary').click()
        page.locator('#goai-site').fill('example.com');page.locator('#goai-filetype').fill('pdf')
        page.locator('details:has(#goai-country) > summary').click()
        page.locator('#goai-country').select_option('www.google.com')
        page.locator('#goai-result-language').select_option('lang_en')
        with context.expect_page() as popup_info:
            page.locator('#goai-search').click()
        popup=popup_info.value;popup.wait_for_load_state('domcontentloaded')
        check('native advanced search sends exact selected region, language and filters',controlled_search_url(popup.url) and popup.title()=='GMH controlled Edge fixture')
        exact_search_url=popup.url
        popup.close();page.bring_to_front()
        check('native search leaves originating panel query intact',query.input_value()=='controlled Edge fixture')
        page.locator('[data-tab="tools"]').click();page.locator('#goai-history-drawer > summary').click()
        page.locator('.goai-day-drawer > summary').click()
        check('native history records the performed synthetic search',page.locator('[data-delete]').count()==1 and 'controlled Edge fixture' in (page.locator('#goai-history-list').text_content() or '') and page.locator('[data-open-link]').count()==1)
        with context.expect_page() as history_popup_info:
            page.locator('[data-open-link]').click()
        history_popup=history_popup_info.value;history_popup.wait_for_load_state('domcontentloaded')
        check('native history reopens exact saved search URL',history_popup.url==exact_search_url and controlled_search_url(history_popup.url) and history_popup.title()=='GMH controlled Edge fixture')
        history_popup.close();page.bring_to_front()
        page.locator('[data-delete]').click()
        check('native history deletion keeps drawer and search settings',page.locator('#goai-history-drawer').evaluate('(e)=>e.open') and page.locator('[data-delete]').count()==0 and query.input_value()=='controlled Edge fixture')
        page.locator('[data-tab="search"]').click()
        if not page.locator('#goai-site').is_visible():page.locator('details:has(#goai-site) > summary').click()
        check('native site and file selection survive history deletion',page.locator('#goai-site').input_value()=='example.com' and page.locator('#goai-filetype').input_value()=='pdf')
        if not page.locator('#goai-country').is_visible():page.locator('details:has(#goai-country) > summary').click()
        check('native region and language survive history deletion',page.locator('#goai-country').input_value()=='www.google.com' and page.locator('#goai-result-language').input_value()=='lang_en')
        for name in ('search','tactics','translate','tools'):
            page.locator('#goai-root [data-tab="'+name+'"]').click()
            check(name+' tab renders',len(page.locator('#goai-content').text_content() or '')>50)
            page.screenshot(path=str(evidence/('edge-'+name+'.png')))
        page.locator('#goai-root [data-tab="translate"]').click()
        page.locator('#goai-content details').first.locator('summary').click()
        page.locator('#goai-translate-text').fill('non-private synthetic text')
        # Deliberately reject the optional operation; monitor only this test worker.
        worker.evaluate("() => { globalThis.__gmhFixtureCalls=0; globalThis.fetch=async()=>{globalThis.__gmhFixtureCalls++;throw Error('controlled network rejected')}; }")
        page.once('dialog',lambda d:d.dismiss())
        page.locator('#goai-translate').click()
        check('optional translation denied produces no network call',worker.evaluate('()=>globalThis.__gmhFixtureCalls')==0)
        check('Google-origin storage untouched',page.evaluate("()=>!localStorage.getItem('goai_ui_language')&&!sessionStorage.getItem('goai_mini_v3')"))
        worker.evaluate("async()=>{for(let i=0;i<30;i++){const state=await chrome.storage.session.get(null);if(Object.values(state).some(x=>x?.q==='controlled Edge fixture'))return;await new Promise(r=>setTimeout(r,50));}throw Error('state not persisted')}")
        page.reload();launch.wait_for();launch.click();panel.wait_for(state='visible')
        check('native session restores query after reload',query.input_value()=='controlled Edge fixture')
        # Same-origin tabs have independent tab-session state, including private drafts.
        page.locator('#goai-root [data-tab="translate"]').click()
        check('original tab keeps its own translation draft',page.locator('#goai-translate-text').input_value()=='non-private synthetic text')
        second=context.new_page();second.goto(allowed[0],wait_until='domcontentloaded')
        second.locator('#goai-launch').click()
        check('new same-origin tab starts without previous query',second.locator('#goai-query').input_value()=='')
        second.locator('#goai-root [data-tab="translate"]').click()
        check('new same-origin tab does not inherit translation draft',second.locator('#goai-translate-text').input_value()=='')
        second.locator('#goai-query').fill('second controlled Edge tab')
        if not second.locator('#goai-translate-text').is_visible():second.locator('details:has(#goai-translate-text) > summary').click()
        second.locator('#goai-translate-text').fill('second synthetic Edge draft')
        worker.evaluate("async()=>{for(let i=0;i<30;i++){const s=await chrome.storage.session.get(null);if(Object.values(s).some(x=>x?.q==='second controlled Edge tab'&&x?.translateText==='second synthetic Edge draft'))return;await new Promise(r=>setTimeout(r,50));}throw Error('second tab state not persisted')}")
        second.close();page.bring_to_front()
        check('original tab query and draft remain isolated',query.input_value()=='controlled Edge fixture' and page.locator('#goai-translate-text').input_value()=='non-private synthetic text')
        worker.evaluate("async()=>{for(let i=0;i<30;i++){const s=await chrome.storage.session.get(null);if(!Object.values(s).some(x=>x?.q==='second controlled Edge tab'))return;await new Promise(r=>setTimeout(r,50));}throw Error('closed tab state not cleared')}")
        check('closed tab clears only its own stored state',worker.evaluate("async()=>Object.values(await chrome.storage.session.get(null)).some(x=>x?.q==='controlled Edge fixture')"))
        page.keyboard.press('Escape');panel.wait_for(state='hidden')
        check('Escape closes panel',not panel.is_visible())
        page.keyboard.press('Control+Shift+o');panel.wait_for(state='visible')
        check('keyboard opens panel',panel.is_visible())
        page.set_viewport_size({'width':350,'height':720});box=panel.bounding_box()
        check('narrow native panel fits viewport',box and box['x']>=0 and box['x']+box['width']<=350)
        check('no page script errors',not errors)
        page.goto(allowed[2],wait_until='domcontentloaded',timeout=15000);page.wait_for_timeout(300)
        check('challenge path excluded',page.locator('#goai-root').count()==0)
        result['status']='PASS';stage='completed'
finally:
    if driver:
        try:driver.quit()
        except Exception:pass
    result['stage']=stage
    (evidence/'edge-result.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
    print('Native Edge',result['status'],'checks',len(result['checks']),flush=True)
if result['status']!='PASS':raise SystemExit(1)
