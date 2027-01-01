"""Real Firefox temporary install of the exact CI artifact; controlled fixture only."""
import hashlib, json, os, shutil, zipfile
from pathlib import Path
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
    def route(req):
        if any(host in req.url for host in ('translate.googleapis.com','piyasadoviz.com','api.ipify.org','api64.ipify.org','ipwho.is')):
            optional_requests.append(req.url)
        if req.url in ('https://www.google.com/','https://www.google.com.tr/','https://www.google.com/sorry/index'):
            req.provide_response(status=200,headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'},body=html)
        else:req.fail()
    driver.network.add_request_handler(['https://**','http://**'],route)
    # Load the actual options document from the installed, hash-checked package.
    # Wait for real Firefox permission queries; do not click grant dialogs or make remote requests.
    # Use Firefox's documented Add-ons Manager preference entry point, not privileged
    # extension-URL navigation (WebDriver rejected that route).
    # https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Implement_a_settings_page
    from urllib.parse import urlsplit
    driver.get('about:addons')
    wait.until(EC.element_to_be_clickable((By.CSS_SELECTOR,'[viewid="addons://list/extension"]'))).click()
    card_selector='addon-card[addon-id="'+addon+'"]'
    wait.until(EC.element_to_be_clickable((By.CSS_SELECTOR,card_selector+' .more-options-button'))).click()
    manager=driver.current_window_handle
    handles=set(driver.window_handles)
    wait.until(EC.element_to_be_clickable((By.CSS_SELECTOR,card_selector+' panel-item[action="preferences"]'))).click()
    wait.until(lambda d:len(set(d.window_handles)-handles)==1)
    driver.switch_to.window((set(driver.window_handles)-handles).pop())
    def correct_options_page(d):
        url=urlsplit(d.current_url)
        return url.scheme=='moz-extension' and url.path=='/'+m['options_ui']['page']
    wait.until(correct_options_page)
    def permission_controls_ready(d):
        ids=('translate-status','ip-status')
        return all('Not granted' in d.find_element(By.ID,i).text for i in ids)
    wait.until(permission_controls_ready)
    check('native options show both optional data permissions initially denied',
          correct_options_page(driver) and permission_controls_ready(driver))
    check('native options enable grant and disable revoke for both ungranted services',
          all(driver.find_element(By.ID,i).is_enabled() and
              not driver.find_element(By.ID,i+'-off').is_enabled()
              for i in ('translate','ip')))
    check('native options status is accessible and opening the page sends no optional requests',
          all(driver.find_element(By.ID,i+'-status').get_attribute('role')=='status' and
              driver.find_element(By.ID,i).get_attribute('aria-describedby')==i+'-status'
              for i in ('translate','ip')) and not optional_requests)
    driver.refresh()
    wait.until(permission_controls_ready)
    check('native options reload preserves actual denied status and controls',
          all(driver.find_element(By.ID,i).is_enabled() and
              not driver.find_element(By.ID,i+'-off').is_enabled()
              for i in ('translate','ip')) and not optional_requests)
    driver.save_screenshot(str(artifact/'firefox-options.png'))
    driver.close();driver.switch_to.window(manager)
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
