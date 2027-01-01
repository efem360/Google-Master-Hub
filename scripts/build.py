from pathlib import Path
import hashlib,json,re,shutil,zipfile
P=Path(__file__).resolve().parents[1]
version=json.loads((P/'package.json').read_text())['version']
assert isinstance(version,str) and re.fullmatch(r'(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})',version), 'Numeric browser version required'
src=(P/'vendor/google-control-panel-4.2.0.js').read_bytes()
assert hashlib.sha1(b'blob '+str(len(src)).encode()+b'\0'+src).hexdigest()=='ba54d6d2cec2c3d8f9a1e94c51bacaef180d6f57'
s=src.decode('utf-8')
def replace(old,new):
    global s
    assert s.count(old)==1, old[:100]
    s=s.replace(old,new,1)
s=s[s.index('(() => {'):]
s=s.replace('(() => {','(async () => {',1)
replace("if (window.top !== window.self || document.getElementById('goai-root')) return;","if (window.top !== window.self || document.getElementById('goai-root') || !GMH.allowedPage(location.href)) return;\nconst restored = await GMH.initialize();\nif (!restored || document.getElementById('goai-root')) return;")
replace('const $ = (s,r=document) => r.querySelector(s);\nconst $$ = (s,r=document) => [...r.querySelectorAll(s)];','const $ = (s,r=root) => r.querySelector(s);\nconst $$ = (s,r=root) => [...r.querySelectorAll(s)];')
a=s.index("const persistentGet")
b=s.index("const STORE",a)
s=s[:a]+"""const persistentGet=(key,fallback='')=>GMH.getPreference(key,fallback);
const persistentSet=(key,value)=>GMH.setPreference(key,value);

"""+s[b:]
replace("Object.assign(state,JSON.parse(sessionStorage.getItem(STORE)||'{}'));","Object.assign(state,restored.state || {});")
replace("try { sessionStorage.setItem(STORE,JSON.stringify(state)); } catch(_) {}","GMH.saveState(state);")
a=s.index("const style = document.createElement('style');")
b=s.index("root.innerHTML",a)
style=s[a:b]
m=re.search(r'style\.textContent = `([\s\S]*?)`;\s*document\.head\.appendChild\(style\);',style)
assert m and '${' not in m.group(1)
css=m.group(1)
s=s[:a]+s[b:]
s=s.replace('GM_xmlhttpRequest({','GMH.request({')
replace('onclick="navigator.clipboard.writeText(this.dataset.copy).then(()=>{this.textContent=\'✓\'}).catch(()=>{this.textContent=\'×\'})"','')
replace("    const timestamp=src.t||currencyFeed.generated;","""    const copy=currencyResult.querySelector('[data-copy]');
    if(copy) copy.addEventListener('click',async()=>{
      try { await navigator.clipboard.writeText(copy.dataset.copy); copy.textContent='✓'; }
      catch (_) { copy.textContent='×'; }
    });
    const timestamp=src.t||currencyFeed.generated;""")
replace("const r=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});\n      if(!r.ok) continue;\n      const data=await r.json();","const response=await GMH.remote(url,15000);\n      if(response.status<200||response.status>=300) continue;\n      const data=JSON.parse(response.responseText);")
replace("render();\n\nexplain(\n  'Hoş geldin!',","GMH.onToggle(()=>{ if(panel.classList.contains('open')) closePanel(); else $('#goai-launch').click(); });\nrender();\n\nexplain(\n  'Hoş geldin!',")
# Invalidate obsolete translation work whenever a request's inputs change.
start=s.index("  $('#goai-source').onchange=")
end=s.index("  const currencyFeedUrl=",start)
old=s[start:end]
new=old.replace("  $('#goai-source').onchange=e=>{state.sourceLang=e.target.value;save();};", "  $('#goai-source').onchange=e=>{state.sourceLang=e.target.value;invalidateTranslation();save();};")
new=new.replace("  $('#goai-target').onchange=e=>{state.targetLang=e.target.value;save();};", "  $('#goai-target').onchange=e=>{state.targetLang=e.target.value;invalidateTranslation();save();};")
new=new.replace("    $('#goai-target').value=state.targetLang;\n    save();", "    $('#goai-target').value=state.targetLang;\n    invalidateTranslation();\n    save();")
new=new.replace("  let textTranslationRun=0;",'''  let textTranslationRun=0;

  function invalidateTranslation() {
    textTranslationRun++;
    translationResult.textContent='Çeviri burada görüntülenecek.';
    translationResult.classList.add('empty');
    translationStatus.textContent='Çeviri doğrudan panel içinde yapılır.';
  }''')
new=new.replace("state.translateText=e.target.value;save();", "state.translateText=e.target.value;invalidateTranslation();save();")
new=new.replace("    const myRun=++textTranslationRun;\n    translationStatus.textContent='Çevriliyor...';\n    translationResult.classList.remove('empty');", '''    const myRun=++textTranslationRun;
    const {sourceLang,targetLang}=state;
    translationStatus.textContent='Çevriliyor...';
    translationResult.textContent='';
    translationResult.classList.add('empty');''')
new=new.replace("googleTranslateText(state.sourceLang,state.targetLang,text)", "googleTranslateText(sourceLang,targetLang,text)")
new=new.replace("if(myRun!==textTranslationRun) return;", "if(myRun!==textTranslationRun || !translationResult.isConnected) return;")
new=new.replace("      translationResult.textContent=translated || '(Boş sonuç)';", "      translationResult.textContent=translated || '(Boş sonuç)';\n      if(translated) translationResult.classList.remove('empty');")
new=new.replace("'Çeviri: '+state.sourceLang+' → '+state.targetLang", "'Çeviri: '+sourceLang+' → '+targetLang")
new=new.replace("sourceLang:state.sourceLang,","sourceLang,").replace("targetLang:state.targetLang,","targetLang,")
new=new.replace("String(state.sourceLang).toLowerCase()","String(sourceLang).toLowerCase()").replace("String(state.targetLang).toLowerCase()","String(targetLang).toLowerCase()")
# Do not let a late clipboard completion replace a newer request's status.
new=new.replace("    try {\n      await navigator.clipboard.writeText(text);\n      translationStatus.textContent='Kopyalandı ✓';", "    const copyRun=textTranslationRun;\n    try {\n      await navigator.clipboard.writeText(text);\n      if(copyRun===textTranslationRun && translationResult.isConnected) translationStatus.textContent='Kopyalandı ✓';")
new=new.replace("      const temp=document.createElement('textarea');", "      if(copyRun!==textTranslationRun || !translationResult.isConnected) return;\n      const temp=document.createElement('textarea');")
assert new!=old and new.count('invalidateTranslation()')==5 and 'const {sourceLang,targetLang}=state;' in new
s=s[:start]+new+s[end:]
s='// SPDX-License-Identifier: GPL-3.0-only\n// Copyright 2026 Kemal Kalender (efem360). Native adapter of source 4.2.0.\n// Original project creator: Gülşen Kalender (gulsenkalender); continued development: Kemal Kalender (efem360).\n// Contribution rights preserved; see AUTHORS.md. Archived original header unchanged.\n'+s
(P/'src/panel.js').write_text(s)
(P/'src/panel.css').write_text(css)
for browser in ('chrome','firefox'):
    dist=P/'dist'/browser
    if dist.exists(): shutil.rmtree(dist)
    dist.mkdir(parents=True,exist_ok=True)
    shutil.copytree(P/'src',dist/'src',dirs_exist_ok=True)
    shutil.copytree(P/'icons',dist/'icons',dirs_exist_ok=True)
    shutil.copytree(P/'_locales',dist/'_locales',dirs_exist_ok=True)
    if browser=='firefox': shutil.copytree(P/'_locales-firefox',dist/'_locales',dirs_exist_ok=True)
    for name in ('LICENSE','AUTHORS.md','PRIVACY.md'):
        shutil.copy2(P/name,dist/name)
    manifest=json.loads((P/f'manifest.{browser}.json').read_text())
    assert manifest['version']==version, 'Manifest/package version mismatch'
    (dist/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
    with zipfile.ZipFile(P/'dist'/f'google-master-hub-{version}-{browser}.zip','w',zipfile.ZIP_DEFLATED) as z:
        for file in sorted(dist.rglob('*')):
            if file.is_file():z.write(file,file.relative_to(dist))
print('Pinned source verified; Chrome and Firefox packages generated.')
