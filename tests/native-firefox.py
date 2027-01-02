"""Real Firefox temporary install of the exact CI artifact; controlled fixture only."""
import hashlib, json, os, shutil, zipfile
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
from selenium.webdriver.support.ui import Select
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.support.wait import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.common.action_chains import ActionChains

artifact=Path('native-evidence');artifact.mkdir(exist_ok=True)
version=json.loads(Path('package.json').read_text())['version']
p=Path(f'exact/google-master-hub-{version}-firefox.xpi')
source=Path(f'exact/google-master-hub-{version}-firefox.zip')
shutil.copyfile(source,p)
digest=hashlib.sha256(p.read_bytes()).hexdigest()
expected=os.environ['FIREFOX_PACKAGE_SHA']
assert digest==expected
with zipfile.ZipFile(p) as z:
    m=json.loads(z.read('manifest.json'))
    assert m['manifest_version']==3 and m['version']==version
    assert 'AUTHORS.md' in z.namelist() and 'LICENSE' in z.namelist()
    if os.environ.get('EXPECT_LOCALIZED')=='1':
        assert m['default_locale']=='tr'
        assert len([n for n in z.namelist() if n.startswith('_locales/') and n.endswith('/messages.json')])==56
        assert '_locales/km/messages.json' in z.namelist()
opts=Options()
opts.binary_location=os.getenv('FIREFOX_BINARY') or shutil.which('firefox')
opts.set_capability('unhandledPromptBehavior','ignore')
opts.add_argument('--headless');opts.accept_insecure_certs=False;opts.enable_bidi=True;opts.page_load_strategy='eager'
opts.set_preference('browser.startup.homepage','about:blank')
driver_path=os.getenv('GECKODRIVER_BINARY') or shutil.which('geckodriver')
assert opts.binary_location and driver_path, 'Expected actual Firefox and geckodriver'
result={'status':'FAIL','source_commit':os.environ['SOURCE_SHA'],'package_sha256':digest,'checks':[]}
driver=None
try:
    driver=webdriver.Firefox(service=Service(driver_path,log_output=os.devnull),options=opts)
    assert driver.capabilities.get('browserName')=='firefox'
    result['browserVersion']=driver.capabilities.get('browserVersion','unknown')
    driver.set_page_load_timeout(25);driver.set_window_size(1280,900)
    wait=WebDriverWait(driver,15)
    def check(name,condition):
        assert condition,name
        result['checks'].append(name)
        print('PASS',len(result['checks']),name,flush=True)
    addon=driver.install_addon(str(p.resolve()),temporary=True)
    check('exact native MV3 add-on id',addon=='google-master-hub@efem360')
    html='<!doctype html><html><head><title>Google Master Hub controlled fixture</title></head><body><h1>Controlled search fixture</h1></body></html>'
    optional_requests=[]
    expected_search='intitle:"controlled fixture" site:example.com filetype:pdf'
    def controlled_search_url(url):
        u=urlsplit(url)
        return u.scheme=='https' and u.netloc=='www.google.com' and u.path=='/search' and parse_qs(u.query)=={'q':[expected_search],'gl':['us'],'hl':['en'],'lr':['lang_en'],'pws':['0'],'udm':['14']}
    def route(req):
        if any(host in req.url for host in ('translate.googleapis.com','piyasadoviz.com','api.ipify.org','api64.ipify.org','ipwho.is')):
            optional_requests.append(req.url)
        if req.url in ('https://www.google.com/','https://www.google.com.tr/','https://www.google.com/sorry/index') or controlled_search_url(req.url):
            req.provide_response(status=200,headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'},body=html)
        else:req.fail()
    driver.network.add_request_handler(['https://**','http://**'],route)
    driver.get('https://www.google.com/')
    el=lambda q:driver.find_element(By.CSS_SELECTOR,q)
    wait.until(lambda d:len(d.find_elements(By.ID,'goai-launch'))==1)
    check('native launcher installed once',len(driver.find_elements(By.ID,'goai-launch'))==1)
    el('#goai-launch').click()
    wait.until(lambda _:el('#goai-panel').is_displayed())
    check('existing panel opens',el('#goai-panel').is_displayed())
    check('original background preserved',el('#goai-panel').value_of_css_property('background-color') in ('rgb(16, 22, 38)','rgba(16, 22, 38, 1)'))
    el('#goai-query').send_keys('controlled fixture')
    el('#goai-content details summary').click()
    el('[data-op="intitle:"]').click()
    check('operator preview',len(driver.find_elements(By.CSS_SELECTOR,'[data-remove-token="operator:intitle:"]'))==1)
    # Exercise a real native search navigation against one exact synthetic URL.
    el('details:has(#goai-site) > summary').click()
    el('#goai-site').send_keys('example.com');el('#goai-filetype').send_keys('pdf')
    el('details:has(#goai-country) > summary').click()
    Select(el('#goai-country')).select_by_value('www.google.com')
    Select(el('#goai-result-language')).select_by_value('lang_en')
    original=driver.current_window_handle
    old_handles=set(driver.window_handles)
    el('#goai-search').click()
    wait.until(lambda d:len(set(d.window_handles)-old_handles)==1)
    popup=(set(driver.window_handles)-old_handles).pop()
    driver.switch_to.window(popup)
    wait.until(lambda d:controlled_search_url(d.current_url) and d.title=='Google Master Hub controlled fixture')
    check('native advanced search sends exact selected region, language and filters',controlled_search_url(driver.current_url))
    exact_search_url=driver.current_url
    driver.close();driver.switch_to.window(original)
    check('native search leaves originating panel query intact',el('#goai-query').get_attribute('value')=='controlled fixture')
    el('[data-tab="tools"]').click();el('#goai-history-drawer > summary').click()
    el('.goai-day-drawer > summary').click()
    check('native history records the performed synthetic search',len(driver.find_elements(By.CSS_SELECTOR,'[data-delete]'))==1 and 'controlled fixture' in el('#goai-history-list').get_attribute('textContent') and len(driver.find_elements(By.CSS_SELECTOR,'[data-open-link]'))==1)
    old_handles=set(driver.window_handles);el('[data-open-link]').click()
    wait.until(lambda d:len(set(d.window_handles)-old_handles)==1)
    reopen=(set(driver.window_handles)-old_handles).pop();driver.switch_to.window(reopen)
    wait.until(lambda d:controlled_search_url(d.current_url) and d.title=='Google Master Hub controlled fixture')
    check('native history reopens exact saved search URL',driver.current_url==exact_search_url and controlled_search_url(driver.current_url))
    driver.close();driver.switch_to.window(original)
    el('[data-delete]').click()
    check('native history deletion keeps drawer and search settings',el('#goai-history-drawer').get_attribute('open') is not None and len(driver.find_elements(By.CSS_SELECTOR,'[data-delete]'))==0 and el('#goai-query').get_attribute('value')=='controlled fixture')
    el('[data-tab="search"]').click()
    if not el('#goai-site').is_displayed():el('details:has(#goai-site) > summary').click()
    check('native site and file selection survive history deletion',el('#goai-site').get_attribute('value')=='example.com' and el('#goai-filetype').get_attribute('value')=='pdf')
    if not el('#goai-country').is_displayed():el('details:has(#goai-country) > summary').click()
    check('native region and language survive history deletion',el('#goai-country').get_attribute('value')=='www.google.com' and el('#goai-result-language').get_attribute('value')=='lang_en')
    for tab in ('search','tactics','translate','tools'):
        el('[data-tab="'+tab+'"]').click()
        check(tab+' tab renders',len(el('#goai-content').get_attribute('textContent'))>50)
        driver.save_screenshot(str(artifact/('firefox-'+tab+'.png')))
    el('[data-tab="translate"]').click()
    el('#goai-content details summary').click();el('#goai-translate-text').send_keys('controlled text')
    el('#goai-translate').click()
    # Firefox headless may dismiss/suppress content-script prompts before WebDriver exposes one.
    # Record the actual outcome explicitly; never pretend an unobserved dialog was shown.
    try:
        prompt=WebDriverWait(driver,4).until(EC.alert_is_present());prompt.dismiss()
        result['consent_dialog']='observed_and_dismissed'
    except Exception:
        result['consent_dialog']='not_exposed_by_headless_webdriver; permission remains denied'
    check('optional translation blocked without permission and confirmation',not optional_requests and 'Çeviri burada görüntülenecek' in el('#goai-translation-result').text)
    check('Google-origin storage untouched',driver.execute_script("return !localStorage.getItem('goai_ui_language')&&!sessionStorage.getItem('goai_mini_v3')"))
    driver.refresh();wait.until(lambda d:len(d.find_elements(By.ID,'goai-launch'))==1);el('#goai-launch').click()
    check('native tab session restore',el('#goai-query').get_attribute('value')=='controlled fixture')
    # Two tabs on the same origin must never inherit one another's private search or translation draft.
    first_handle=driver.current_window_handle
    el('[data-tab="translate"]').click()
    check('original tab keeps its own translation draft',el('#goai-translate-text').get_attribute('value')=='controlled text')
    driver.switch_to.new_window('tab')
    driver.get('https://www.google.com/');wait.until(lambda d:len(d.find_elements(By.ID,'goai-launch'))==1)
    el('#goai-launch').click();wait.until(lambda _:el('#goai-panel').is_displayed())
    check('new same-origin tab starts without previous query',el('#goai-query').get_attribute('value')=='')
    el('[data-tab="translate"]').click()
    check('new same-origin tab does not inherit translation draft',el('#goai-translate-text').get_attribute('value')=='')
    el('#goai-query').send_keys('second controlled Firefox tab')
    if not el('#goai-translate-text').is_displayed():el('details:has(#goai-translate-text) > summary').click()
    el('#goai-translate-text').send_keys('second synthetic Firefox draft')
    check('second tab can enter independent query and draft',el('#goai-query').get_attribute('value')=='second controlled Firefox tab' and el('#goai-translate-text').get_attribute('value')=='second synthetic Firefox draft')
    driver.close();driver.switch_to.window(first_handle)
    check('original tab query and draft remain isolated',el('#goai-query').get_attribute('value')=='controlled fixture' and el('#goai-translate-text').get_attribute('value')=='controlled text')
    el('#goai-close').click()
    check('close panel',not el('#goai-panel').is_displayed())
    driver.set_window_size(350,720);el('#goai-launch').click()
    check('small viewport panel visible',el('#goai-panel').is_displayed())
    driver.get('https://www.google.com/sorry/index')
    wait.until(lambda d:d.title=='Google Master Hub controlled fixture')
    check('excluded challenge no panel',len(driver.find_elements(By.ID,'goai-root'))==0)
    driver.uninstall_addon(addon)
    result['status']='PASS'
finally:
    if driver:driver.quit()
    (artifact/'firefox-result.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
    print('Native Firefox',result['status'],'checks',len(result['checks']),flush=True)
if result['status']!='PASS':raise SystemExit(1)
