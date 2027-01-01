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
# Panel search must include form-only tools and match hidden rows reliably.
start=s.index('function applyPanelSearch() {')
end=s.index('\npanelSearch.addEventListener',start)
s=s[:start]+'''function applyPanelSearch() {
  const term = (panelSearch.value || '').trim().toLocaleLowerCase('tr-TR');
  // textContent is independent of the previous filter's hidden state.
  const matches = el => !!el && [
    el.textContent || '',
    el.getAttribute('title') || '',
    el.getAttribute('aria-label') || '',
    el.getAttribute('placeholder') || ''
  ].join(' ').toLocaleLowerCase('tr-TR').includes(term);
  const drawers = [...panelContent.querySelectorAll('details.goai-drawer')];
  const days = [...panelContent.querySelectorAll('.goai-day-drawer')];
  const matchedSections = [...drawers,...days].filter(el=>matches(el.querySelector(':scope > summary')));
  const insideMatchedSection = el=>matchedSections.some(section=>section.contains(el));

  panelContent.querySelectorAll('.goai-choice,.goai-history').forEach(el => {
    const grid=el.closest('.goai-grid');
    const title=grid?.previousElementSibling;
    const groupMatches=title?.classList.contains('goai-title') && matches(title);
    el.hidden = !!term && !matches(el) && !insideMatchedSection(el) && !groupMatches;
  });

  days.forEach(day => {
    const visibleRows=[...day.querySelectorAll('.goai-history')].some(el=>!el.hidden);
    day.hidden = !!term && !insideMatchedSection(day) && !visibleRows;
  });

  panelContent.querySelectorAll('.goai-grid').forEach(grid => {
    const choices = [...grid.querySelectorAll('.goai-choice')];
    if(choices.length) grid.hidden = !!term && !choices.some(el => !el.hidden);
  });

  panelContent.querySelectorAll('.goai-title').forEach(title => {
    const next = title.nextElementSibling;
    if(next && next.classList.contains('goai-grid')) {
      title.hidden = !!term && !matches(title) && next.hidden;
    }
  });

  drawers.forEach(drawer => {
    const visibleItems = [...drawer.querySelectorAll('.goai-choice,.goai-history,.goai-day-drawer')].some(el => !el.hidden);
    const formMatches = [...drawer.querySelectorAll('input,textarea,select,button')].some(matches);
    // Form-only drawers (hotel, translation, site filters) are searchable too.
    drawer.hidden = !!term && !matches(drawer) && !formMatches && !visibleItems;
  });
}
'''+s[end:]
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
