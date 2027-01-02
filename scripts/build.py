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
# Preserve documented one-character file extensions such as C source/header files.
replace('^[a-z0-9]{2,10}
replace('onclick="navigator.clipboard.writeText(this.dataset.copy).then(()=>{this.textContent=\'✓\'}).catch(()=>{this.textContent=\'×\'})"','')
replace("    const timestamp=src.t||currencyFeed.generated;","""    const copy=currencyResult.querySelector('[data-copy]');
    if(copy) copy.addEventListener('click',async()=>{
      try { await navigator.clipboard.writeText(copy.dataset.copy); copy.textContent='✓'; }
      catch (_) { copy.textContent='×'; }
    });
    const timestamp=src.t||currencyFeed.generated;""")
replace("const r=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});\n      if(!r.ok) continue;\n      const data=await r.json();","const response=await GMH.remote(url,15000);\n      if(response.status<200||response.status>=300) continue;\n      const data=JSON.parse(response.responseText);")
replace("render();\n\nexplain(\n  'Hoş geldin!',","GMH.onToggle(()=>{ if(panel.classList.contains('open')) closePanel(); else $('#goai-launch').click(); });\nrender();\n\nexplain(\n  'Hoş geldin!',")
# Interpret decimal and thousands separators without changing ambiguous Turkish defaults.
number_start=s.index("  const currencyNumber=value=>{")
number_end=s.index("  const currencyFormat=",number_start)
s=s[:number_start]+r"""  const currencyNumber=value=>{
    let raw=String(value??'').trim();
    if(/\s/.test(raw)){
      if(!/^[+-]?\d{1,3}(?:\s+\d{3})+(?:[.,]\d+)?$/.test(raw)) return NaN;
      raw=raw.replace(/\s/g,'');
    }
    if(!/^[+-]?(?:\d+(?:[.,]\d+)*|[.,]\d+)$/.test(raw)) return NaN;
    const sign=raw.startsWith('-')?-1:1;
    raw=raw.replace(/^[+-]/,'');
    let normalized=raw;
    const dot=raw.lastIndexOf('.'),comma=raw.lastIndexOf(',');
    const grouped=(parts)=>/^[1-9]\d{0,2}$/.test(parts[0])&&parts.slice(1).every(part=>/^\d{3}$/.test(part));
    if(dot>=0&&comma>=0){
      const decimal=dot>comma?'.':',';
      const grouping=decimal==='.'?',':'.';
      const pieces=raw.split(decimal);
      if(pieces.length!==2||!/^\d+$/.test(pieces[1])) return NaN;
      const groups=pieces[0].split(grouping);
      if(!grouped(groups)) return NaN;
      normalized=groups.join('')+'.'+pieces[1];
    }else if(dot>=0||comma>=0){
      const separator=dot>=0?'.':',';
      const parts=raw.split(separator);
      if(parts.length>2){
        if(!grouped(parts)) return NaN;
        normalized=parts.join('');
      }else if(separator==='.'&&grouped(parts)){
        // A single dot with three trailing digits retains Turkish grouping.
        // A leading zero or a longer integer part is a decimal, not grouping.
        normalized=parts.join('');
      }else normalized=parts.join('.');
    }
    const amount=sign*Number(normalized);
    return Number.isFinite(amount)?amount:NaN;
  };

"""+s[number_end:]
replace("const q=`${amount} ${state.from} to ${state.to}`;","const q=`${currencyNumber(amount)} ${state.from} to ${state.to}`;")
# Validate actual rate units and finite positive arithmetic before rendering or history.
replace("  const renderCurrencyResult=()=>{", """  const currencyRate=(src,code,side)=>{
    if(code==='TRY') return 1;
    const row=src?.rows?.[code];
    if(!row) return null;
    const numeric=value=>typeof value==='number'||(typeof value==='string'&&value.trim()!=='');
    if(!numeric(row[side])||(row.u!=null&&!numeric(row.u))) return null;
    const value=Number(row[side]);
    const unit=row.u==null?1:Number(row.u);
    if(!Number.isFinite(value)||value<=0||!Number.isFinite(unit)||unit<=0) return null;
    const rate=value/unit;
    return Number.isFinite(rate)&&rate>0?rate:null;
  };

  const renderCurrencyResult=()=>{""")
for indent,row in [('    ','src.rows[code]'),('    ','src?.rows?.[code]')]:
    old=indent+"""const rate=code=>{
      if(code==='TRY') return 1;

      const row="""+row+""";
      if(!row) return null;

      const value=Number(row[side]);
      const unit=Number(row.u)||1;

      return Number.isFinite(value)&&value>0
        ?value/unit
        :null;
    };"""
    replace(old,indent+"const rate=code=>currencyRate(src,code,side);")
replace("""    const converted=amount*fromRate/toRate;
    const unitRate=fromRate/toRate;""","""    const unitRate=fromRate/toRate;
    const converted=amount*unitRate;
    if(!Number.isFinite(unitRate)||unitRate<=0||!Number.isFinite(converted)||converted<=0){
      currencyResult.textContent='Dönüşüm sonucu hesaplanamadı.';
      currencyStatus.textContent='Veri hatası';
      return;
    }""")
replace("""    if(src?.rows&&fromRate!==null&&toRate!==null&&toRate) {
      const converted=amount*fromRate/toRate;""","""    const unitRate=(fromRate!==null&&toRate!==null)?fromRate/toRate:NaN;
    const converted=amount*unitRate;
    if(src?.rows&&Number.isFinite(unitRate)&&unitRate>0&&Number.isFinite(converted)&&converted>0) {""")
replace("      'Çeviri doğrudan panel içinde yapılır.',","      'Çeviri doğrudan panel içinde yapılır.',\n      'Dönüşüm sonucu hesaplanamadı.',")
# Missing providers must not silently substitute a different rate source.
replace("          if(!data.sources[state.currencySource]&&state.currencySource!=='google')\n            state.currencySource='serbest';\n","")
replace("  const fillCurrencySelects=()=>{\n    const codes=currencyOptions();",'''  const fillCurrencySelects=()=>{
    if(currencyFeed && state.currencySource!=='google' && !currencySource()?.rows) return;
    const codes=currencyOptions();''')
replace("      currencyResult.textContent='Seçilen kaynak için veri bulunamadı.';\n      return;","      currencyResult.textContent='Seçilen kaynak için veri bulunamadı.';\n      currencyStatus.textContent='Kur kaynağı mevcut değil';\n      return;")
replace("      'Çeviri doğrudan panel içinde yapılır.',","      'Çeviri doğrudan panel içinde yapılır.',\n      'Seçilen kaynak için veri bulunamadı.','Kur kaynağı mevcut değil',")
# Keep selected codes while respecting the missing-provider guard.
replace("    const codes=currencyOptions();", "    // Preserve an explicitly selected currency even when the current provider\n    // temporarily has no quote. The result renderer will show the missing rate.\n    const codes=[...new Set([...currencyOptions(),state.from,state.to]\n      .filter(code=>typeof code==='string'&&code.trim()))];")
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
# Wait for the native extension's persistent writes before switching the UI.
# The pinned userscript is immutable; apply the native adapter change here.
start=s.index('async function applySelectedUiLanguage() {')
end=s.index('\nfunction render()',start)
old=s[start:end]
new=old.replace('''  if(nextLanguage==='tr') {
    uiApplyGeneration++;
    state.uiLanguage='tr';
    activeUiDictionary={};
    persistentSet('goai_ui_language','tr');
    save();
    panel.dir='ltr';
    render();
    explain('Dil uygulandı','Panelin sabit dili Türkçe olarak ayarlandı.');

    if(applyButton) applyButton.textContent='Uygula';
    return;
  }

  if(!confirm(''', '''  if(nextLanguage!=='tr' && !confirm(''')
new=new.replace('''    const strings=collectPanelStrings();

    if(applyButton) applyButton.textContent='İndiriliyor';

    const dictionary=await translateUiCatalog(strings,nextLanguage,generation);

    if(generation!==uiApplyGeneration) return;

    // Paket tek seferde yazılır; yarım paket aktif dile geçirilmez.
    persistentSet(UI_PACKAGE_PREFIX+nextLanguage,JSON.stringify(dictionary));

    activeUiDictionary=dictionary;
    state.uiLanguage=nextLanguage;

    persistentSet('goai_ui_language',nextLanguage);
    save();''','''    let dictionary={};
    if(nextLanguage!=='tr') {
      const strings=collectPanelStrings();
      if(applyButton) applyButton.textContent='İndiriliyor';
      dictionary=await translateUiCatalog(strings,nextLanguage,generation);
      if(generation!==uiApplyGeneration) return;

      // Activate only after the entire package has been acknowledged.
      await persistentSet(UI_PACKAGE_PREFIX+nextLanguage,JSON.stringify(dictionary));
    }

    await persistentSet('goai_ui_language',nextLanguage);
    activeUiDictionary=dictionary;
    state.uiLanguage=nextLanguage;
    save();''')
new=new.replace('''    render();

  } catch(error) {''','''    render();
    if(nextLanguage==='tr') explain('Dil uygulandı','Panelin sabit dili Türkçe olarak ayarlandı.');

  } catch(error) {''')
assert new!=old and "await persistentSet(UI_PACKAGE_PREFIX" in new and "await persistentSet('goai_ui_language'" in new
s=s[:start]+new+s[end:]
# Preserve formula-like exported CSV cells as text without changing saved history.
replace("      const quote = v => '\"' + String(v ?? '').replace(/\"/g, '\"\"') + '\"';", "      // Quoting alone does not prevent spreadsheet applications interpreting formulas.\n      // Mark formula-like CSV cells as text; the saved history and TXT stay unchanged.\n      const quote = v => {\n        const text=String(v ?? '');\n        const formulaLike=/^[\\t\\r\\n]|^[\\s\\uFEFF\\u200B-\\u200D\\u2060]*[=+\\-@\\uFF1D\\uFF0B\\uFF0D\\uFF20]/u.test(text);\n        const literal=formulaLike?\"'\"+text:text;\n        return '\"'+literal.replace(/\"/g,'\"\"')+'\"';\n      };")
# Preserve the exact explicitly selected search field operator.
replace("  const operatorMap = {\n    'intitle:':'allintitle:',\n    'inurl:':'allinurl:',\n    'intext:':'allintext:'\n  };\n\n  q = selectedOperators.map(op => {\n    const normalizedOperator = operatorMap[op] || op;\n    return normalizedOperator + phrase;\n  }).join(' ');", "  // Keep explicitly selected basic and all-word operators distinct.\n  q = selectedOperators.map(op => op + phrase).join(' ');")
replace("    q+=' '+state.exclude.trim().split(/[,\\s]+/).filter(Boolean)\n      .map(x=>x.startsWith('-')?x:'-'+x).join(' ');","    q+=' '+state.exclude.trim().split(/[,\\s]+/).filter(x=>x&&!/^-+$/.test(x))\n      .map(x=>x.startsWith('-')?x:'-'+x).join(' ');")
# Do not wrap an empty normalized phrase/alternative list as a usable query.
replace("      q='\"'+q.replace(/\"/g,'')+'\"';", "      const phrase=q.replace(/\"/g,'');\n      q=phrase.trim()?'\"'+phrase+'\"':'';")
replace("      q='\"'+q.replace(/\"/g,'').trim().split(/\\s+/).join(' * ')+'\"';", "      const words=q.replace(/\"/g,'').trim().split(/\\s+/).filter(Boolean);\n      q=words.length?'\"'+words.join(' * ')+'\"':'';")
replace("    if(selectedLogic.includes('group')) {", "    if(q && selectedLogic.includes('group')) {")
replace("if(selectedOperators.length) {", "if(q && selectedOperators.length) {")
# Reject contradictory advanced search filters before navigation or clipboard.
replace("function query() {",'''function validateSearchDates() {
  const after=state.after||'';
  const before=state.before||'';
  if((after&&!validDate(after))||(before&&!validDate(before))){
    explain('Arama tarihi geçersiz','Geçerli bir başlangıç veya bitiş tarihi seç.');
    return false;
  }
  if(after&&before&&after>before){
    explain('Arama tarih aralığı geçersiz','Bitiş tarihi, başlangıç tarihinden önce olamaz.');
    return false;
  }
  return true;
}

function query() {''')
replace("function runSearch() {\n  const q=query();","function runSearch() {\n  if(!validateSearchDates()) return;\n  const q=query();")
replace("$('#goai-copy').onclick=async()=>{\n  const text=query();","$('#goai-copy').onclick=async()=>{\n  if(!validateSearchDates()) return;\n  const text=query();")
replace("      'Operatör kaldırıldı','Arama operatörü kaldırıldı.',","      'Operatör kaldırıldı','Arama operatörü kaldırıldı.',\n      'Arama tarihi geçersiz','Geçerli bir başlangıç veya bitiş tarihi seç.',\n      'Arama tarih aralığı geçersiz','Bitiş tarihi, başlangıç tarihinden önce olamaz.',")
# Preserve Boolean alternatives with field operators without aliasing ordinary selected tokens.
replace("  q = selectedOperators.map(op => op + phrase).join(' ');", "  const fieldOperators=['intitle:','allintitle:','inurl:','allinurl:','intext:','allintext:'];\n  const alternatives=state.q.trim().split(/[\\s,]+/).map(term=>term.replace(/\"/g,'')).filter(Boolean);\n  if(selectedLogic.includes('or') && !selectedLogic.includes('exact') &&\n     alternatives.length>1 && selectedOperators.every(op=>fieldOperators.includes(op))){\n    const branches=alternatives.map(term=>{\n      const fields=selectedOperators.map(op=>op.replace(/^allin/,'in')+'\"'+term+'\"').join(' ');\n      return selectedOperators.length>1?'('+fields+')':fields;\n    });\n    q='('+branches.join(' OR ')+')';\n  }else{\n    q=selectedOperators.map(op=>op+phrase).join(' ');\n  }")
# Normalize the site field before deciding whether a filter exists.
replace("  if(state.site.trim()) {\n    q+=' site:'+state.site.trim().replace(/^https?:\\/\\//,'').replace(/\\/+$/,'');\n  }","  const site=state.site.trim().replace(/^https?:\\/\\//i,'').replace(/\\/+$/,'').trim();\n  if(site) q+=' site:'+site;")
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
    for name in ('LICENSE','AUTHORS.md','PRIVACY.md','THIRD-PARTY-NOTICES.md'):
        shutil.copy2(P/name,dist/name)
    manifest=json.loads((P/f'manifest.{browser}.json').read_text())
    assert manifest['version']==version, 'Manifest/package version mismatch'
    (dist/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
    with zipfile.ZipFile(P/'dist'/f'google-master-hub-{version}-{browser}.zip','w',zipfile.ZIP_DEFLATED) as z:
        for file in sorted(dist.rglob('*')):
            if file.is_file():z.write(file,file.relative_to(dist))
print('Pinned source verified; Chrome and Firefox packages generated.')
,'^[a-z0-9]{1,10}
replace('onclick="navigator.clipboard.writeText(this.dataset.copy).then(()=>{this.textContent=\'✓\'}).catch(()=>{this.textContent=\'×\'})"','')
replace("    const timestamp=src.t||currencyFeed.generated;","""    const copy=currencyResult.querySelector('[data-copy]');
    if(copy) copy.addEventListener('click',async()=>{
      try { await navigator.clipboard.writeText(copy.dataset.copy); copy.textContent='✓'; }
      catch (_) { copy.textContent='×'; }
    });
    const timestamp=src.t||currencyFeed.generated;""")
replace("const r=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});\n      if(!r.ok) continue;\n      const data=await r.json();","const response=await GMH.remote(url,15000);\n      if(response.status<200||response.status>=300) continue;\n      const data=JSON.parse(response.responseText);")
replace("render();\n\nexplain(\n  'Hoş geldin!',","GMH.onToggle(()=>{ if(panel.classList.contains('open')) closePanel(); else $('#goai-launch').click(); });\nrender();\n\nexplain(\n  'Hoş geldin!',")
# Interpret decimal and thousands separators without changing ambiguous Turkish defaults.
number_start=s.index("  const currencyNumber=value=>{")
number_end=s.index("  const currencyFormat=",number_start)
s=s[:number_start]+r"""  const currencyNumber=value=>{
    let raw=String(value??'').trim();
    if(/\s/.test(raw)){
      if(!/^[+-]?\d{1,3}(?:\s+\d{3})+(?:[.,]\d+)?$/.test(raw)) return NaN;
      raw=raw.replace(/\s/g,'');
    }
    if(!/^[+-]?(?:\d+(?:[.,]\d+)*|[.,]\d+)$/.test(raw)) return NaN;
    const sign=raw.startsWith('-')?-1:1;
    raw=raw.replace(/^[+-]/,'');
    let normalized=raw;
    const dot=raw.lastIndexOf('.'),comma=raw.lastIndexOf(',');
    const grouped=(parts)=>/^[1-9]\d{0,2}$/.test(parts[0])&&parts.slice(1).every(part=>/^\d{3}$/.test(part));
    if(dot>=0&&comma>=0){
      const decimal=dot>comma?'.':',';
      const grouping=decimal==='.'?',':'.';
      const pieces=raw.split(decimal);
      if(pieces.length!==2||!/^\d+$/.test(pieces[1])) return NaN;
      const groups=pieces[0].split(grouping);
      if(!grouped(groups)) return NaN;
      normalized=groups.join('')+'.'+pieces[1];
    }else if(dot>=0||comma>=0){
      const separator=dot>=0?'.':',';
      const parts=raw.split(separator);
      if(parts.length>2){
        if(!grouped(parts)) return NaN;
        normalized=parts.join('');
      }else if(separator==='.'&&grouped(parts)){
        // A single dot with three trailing digits retains Turkish grouping.
        // A leading zero or a longer integer part is a decimal, not grouping.
        normalized=parts.join('');
      }else normalized=parts.join('.');
    }
    const amount=sign*Number(normalized);
    return Number.isFinite(amount)?amount:NaN;
  };

"""+s[number_end:]
replace("const q=`${amount} ${state.from} to ${state.to}`;","const q=`${currencyNumber(amount)} ${state.from} to ${state.to}`;")
# Validate actual rate units and finite positive arithmetic before rendering or history.
replace("  const renderCurrencyResult=()=>{", """  const currencyRate=(src,code,side)=>{
    if(code==='TRY') return 1;
    const row=src?.rows?.[code];
    if(!row) return null;
    const numeric=value=>typeof value==='number'||(typeof value==='string'&&value.trim()!=='');
    if(!numeric(row[side])||(row.u!=null&&!numeric(row.u))) return null;
    const value=Number(row[side]);
    const unit=row.u==null?1:Number(row.u);
    if(!Number.isFinite(value)||value<=0||!Number.isFinite(unit)||unit<=0) return null;
    const rate=value/unit;
    return Number.isFinite(rate)&&rate>0?rate:null;
  };

  const renderCurrencyResult=()=>{""")
for indent,row in [('    ','src.rows[code]'),('    ','src?.rows?.[code]')]:
    old=indent+"""const rate=code=>{
      if(code==='TRY') return 1;

      const row="""+row+""";
      if(!row) return null;

      const value=Number(row[side]);
      const unit=Number(row.u)||1;

      return Number.isFinite(value)&&value>0
        ?value/unit
        :null;
    };"""
    replace(old,indent+"const rate=code=>currencyRate(src,code,side);")
replace("""    const converted=amount*fromRate/toRate;
    const unitRate=fromRate/toRate;""","""    const unitRate=fromRate/toRate;
    const converted=amount*unitRate;
    if(!Number.isFinite(unitRate)||unitRate<=0||!Number.isFinite(converted)||converted<=0){
      currencyResult.textContent='Dönüşüm sonucu hesaplanamadı.';
      currencyStatus.textContent='Veri hatası';
      return;
    }""")
replace("""    if(src?.rows&&fromRate!==null&&toRate!==null&&toRate) {
      const converted=amount*fromRate/toRate;""","""    const unitRate=(fromRate!==null&&toRate!==null)?fromRate/toRate:NaN;
    const converted=amount*unitRate;
    if(src?.rows&&Number.isFinite(unitRate)&&unitRate>0&&Number.isFinite(converted)&&converted>0) {""")
replace("      'Çeviri doğrudan panel içinde yapılır.',","      'Çeviri doğrudan panel içinde yapılır.',\n      'Dönüşüm sonucu hesaplanamadı.',")
# Missing providers must not silently substitute a different rate source.
replace("          if(!data.sources[state.currencySource]&&state.currencySource!=='google')\n            state.currencySource='serbest';\n","")
replace("  const fillCurrencySelects=()=>{\n    const codes=currencyOptions();",'''  const fillCurrencySelects=()=>{
    if(currencyFeed && state.currencySource!=='google' && !currencySource()?.rows) return;
    const codes=currencyOptions();''')
replace("      currencyResult.textContent='Seçilen kaynak için veri bulunamadı.';\n      return;","      currencyResult.textContent='Seçilen kaynak için veri bulunamadı.';\n      currencyStatus.textContent='Kur kaynağı mevcut değil';\n      return;")
replace("      'Çeviri doğrudan panel içinde yapılır.',","      'Çeviri doğrudan panel içinde yapılır.',\n      'Seçilen kaynak için veri bulunamadı.','Kur kaynağı mevcut değil',")
# Keep selected codes while respecting the missing-provider guard.
replace("    const codes=currencyOptions();", "    // Preserve an explicitly selected currency even when the current provider\n    // temporarily has no quote. The result renderer will show the missing rate.\n    const codes=[...new Set([...currencyOptions(),state.from,state.to]\n      .filter(code=>typeof code==='string'&&code.trim()))];")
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
# Wait for the native extension's persistent writes before switching the UI.
# The pinned userscript is immutable; apply the native adapter change here.
start=s.index('async function applySelectedUiLanguage() {')
end=s.index('\nfunction render()',start)
old=s[start:end]
new=old.replace('''  if(nextLanguage==='tr') {
    uiApplyGeneration++;
    state.uiLanguage='tr';
    activeUiDictionary={};
    persistentSet('goai_ui_language','tr');
    save();
    panel.dir='ltr';
    render();
    explain('Dil uygulandı','Panelin sabit dili Türkçe olarak ayarlandı.');

    if(applyButton) applyButton.textContent='Uygula';
    return;
  }

  if(!confirm(''', '''  if(nextLanguage!=='tr' && !confirm(''')
new=new.replace('''    const strings=collectPanelStrings();

    if(applyButton) applyButton.textContent='İndiriliyor';

    const dictionary=await translateUiCatalog(strings,nextLanguage,generation);

    if(generation!==uiApplyGeneration) return;

    // Paket tek seferde yazılır; yarım paket aktif dile geçirilmez.
    persistentSet(UI_PACKAGE_PREFIX+nextLanguage,JSON.stringify(dictionary));

    activeUiDictionary=dictionary;
    state.uiLanguage=nextLanguage;

    persistentSet('goai_ui_language',nextLanguage);
    save();''','''    let dictionary={};
    if(nextLanguage!=='tr') {
      const strings=collectPanelStrings();
      if(applyButton) applyButton.textContent='İndiriliyor';
      dictionary=await translateUiCatalog(strings,nextLanguage,generation);
      if(generation!==uiApplyGeneration) return;

      // Activate only after the entire package has been acknowledged.
      await persistentSet(UI_PACKAGE_PREFIX+nextLanguage,JSON.stringify(dictionary));
    }

    await persistentSet('goai_ui_language',nextLanguage);
    activeUiDictionary=dictionary;
    state.uiLanguage=nextLanguage;
    save();''')
new=new.replace('''    render();

  } catch(error) {''','''    render();
    if(nextLanguage==='tr') explain('Dil uygulandı','Panelin sabit dili Türkçe olarak ayarlandı.');

  } catch(error) {''')
assert new!=old and "await persistentSet(UI_PACKAGE_PREFIX" in new and "await persistentSet('goai_ui_language'" in new
s=s[:start]+new+s[end:]
# Preserve formula-like exported CSV cells as text without changing saved history.
replace("      const quote = v => '\"' + String(v ?? '').replace(/\"/g, '\"\"') + '\"';", "      // Quoting alone does not prevent spreadsheet applications interpreting formulas.\n      // Mark formula-like CSV cells as text; the saved history and TXT stay unchanged.\n      const quote = v => {\n        const text=String(v ?? '');\n        const formulaLike=/^[\\t\\r\\n]|^[\\s\\uFEFF\\u200B-\\u200D\\u2060]*[=+\\-@\\uFF1D\\uFF0B\\uFF0D\\uFF20]/u.test(text);\n        const literal=formulaLike?\"'\"+text:text;\n        return '\"'+literal.replace(/\"/g,'\"\"')+'\"';\n      };")
# Preserve the exact explicitly selected search field operator.
replace("  const operatorMap = {\n    'intitle:':'allintitle:',\n    'inurl:':'allinurl:',\n    'intext:':'allintext:'\n  };\n\n  q = selectedOperators.map(op => {\n    const normalizedOperator = operatorMap[op] || op;\n    return normalizedOperator + phrase;\n  }).join(' ');", "  // Keep explicitly selected basic and all-word operators distinct.\n  q = selectedOperators.map(op => op + phrase).join(' ');")
replace("    q+=' '+state.exclude.trim().split(/[,\\s]+/).filter(Boolean)\n      .map(x=>x.startsWith('-')?x:'-'+x).join(' ');","    q+=' '+state.exclude.trim().split(/[,\\s]+/).filter(x=>x&&!/^-+$/.test(x))\n      .map(x=>x.startsWith('-')?x:'-'+x).join(' ');")
# Do not wrap an empty normalized phrase/alternative list as a usable query.
replace("      q='\"'+q.replace(/\"/g,'')+'\"';", "      const phrase=q.replace(/\"/g,'');\n      q=phrase.trim()?'\"'+phrase+'\"':'';")
replace("      q='\"'+q.replace(/\"/g,'').trim().split(/\\s+/).join(' * ')+'\"';", "      const words=q.replace(/\"/g,'').trim().split(/\\s+/).filter(Boolean);\n      q=words.length?'\"'+words.join(' * ')+'\"':'';")
replace("    if(selectedLogic.includes('group')) {", "    if(q && selectedLogic.includes('group')) {")
replace("if(selectedOperators.length) {", "if(q && selectedOperators.length) {")
# Reject contradictory advanced search filters before navigation or clipboard.
replace("function query() {",'''function validateSearchDates() {
  const after=state.after||'';
  const before=state.before||'';
  if((after&&!validDate(after))||(before&&!validDate(before))){
    explain('Arama tarihi geçersiz','Geçerli bir başlangıç veya bitiş tarihi seç.');
    return false;
  }
  if(after&&before&&after>before){
    explain('Arama tarih aralığı geçersiz','Bitiş tarihi, başlangıç tarihinden önce olamaz.');
    return false;
  }
  return true;
}

function query() {''')
replace("function runSearch() {\n  const q=query();","function runSearch() {\n  if(!validateSearchDates()) return;\n  const q=query();")
replace("$('#goai-copy').onclick=async()=>{\n  const text=query();","$('#goai-copy').onclick=async()=>{\n  if(!validateSearchDates()) return;\n  const text=query();")
replace("      'Operatör kaldırıldı','Arama operatörü kaldırıldı.',","      'Operatör kaldırıldı','Arama operatörü kaldırıldı.',\n      'Arama tarihi geçersiz','Geçerli bir başlangıç veya bitiş tarihi seç.',\n      'Arama tarih aralığı geçersiz','Bitiş tarihi, başlangıç tarihinden önce olamaz.',")
# Preserve Boolean alternatives with field operators without aliasing ordinary selected tokens.
replace("  q = selectedOperators.map(op => op + phrase).join(' ');", "  const fieldOperators=['intitle:','allintitle:','inurl:','allinurl:','intext:','allintext:'];\n  const alternatives=state.q.trim().split(/[\\s,]+/).map(term=>term.replace(/\"/g,'')).filter(Boolean);\n  if(selectedLogic.includes('or') && !selectedLogic.includes('exact') &&\n     alternatives.length>1 && selectedOperators.every(op=>fieldOperators.includes(op))){\n    const branches=alternatives.map(term=>{\n      const fields=selectedOperators.map(op=>op.replace(/^allin/,'in')+'\"'+term+'\"').join(' ');\n      return selectedOperators.length>1?'('+fields+')':fields;\n    });\n    q='('+branches.join(' OR ')+')';\n  }else{\n    q=selectedOperators.map(op=>op+phrase).join(' ');\n  }")
# Normalize the site field before deciding whether a filter exists.
replace("  if(state.site.trim()) {\n    q+=' site:'+state.site.trim().replace(/^https?:\\/\\//,'').replace(/\\/+$/,'');\n  }","  const site=state.site.trim().replace(/^https?:\\/\\//i,'').replace(/\\/+$/,'').trim();\n  if(site) q+=' site:'+site;")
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
    for name in ('LICENSE','AUTHORS.md','PRIVACY.md','THIRD-PARTY-NOTICES.md'):
        shutil.copy2(P/name,dist/name)
    manifest=json.loads((P/f'manifest.{browser}.json').read_text())
    assert manifest['version']==version, 'Manifest/package version mismatch'
    (dist/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
    with zipfile.ZipFile(P/'dist'/f'google-master-hub-{version}-{browser}.zip','w',zipfile.ZIP_DEFLATED) as z:
        for file in sorted(dist.rglob('*')):
            if file.is_file():z.write(file,file.relative_to(dist))
print('Pinned source verified; Chrome and Firefox packages generated.')
)
replace('onclick="navigator.clipboard.writeText(this.dataset.copy).then(()=>{this.textContent=\'✓\'}).catch(()=>{this.textContent=\'×\'})"','')
replace("    const timestamp=src.t||currencyFeed.generated;","""    const copy=currencyResult.querySelector('[data-copy]');
    if(copy) copy.addEventListener('click',async()=>{
      try { await navigator.clipboard.writeText(copy.dataset.copy); copy.textContent='✓'; }
      catch (_) { copy.textContent='×'; }
    });
    const timestamp=src.t||currencyFeed.generated;""")
replace("const r=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});\n      if(!r.ok) continue;\n      const data=await r.json();","const response=await GMH.remote(url,15000);\n      if(response.status<200||response.status>=300) continue;\n      const data=JSON.parse(response.responseText);")
replace("render();\n\nexplain(\n  'Hoş geldin!',","GMH.onToggle(()=>{ if(panel.classList.contains('open')) closePanel(); else $('#goai-launch').click(); });\nrender();\n\nexplain(\n  'Hoş geldin!',")
# Interpret decimal and thousands separators without changing ambiguous Turkish defaults.
number_start=s.index("  const currencyNumber=value=>{")
number_end=s.index("  const currencyFormat=",number_start)
s=s[:number_start]+r"""  const currencyNumber=value=>{
    let raw=String(value??'').trim();
    if(/\s/.test(raw)){
      if(!/^[+-]?\d{1,3}(?:\s+\d{3})+(?:[.,]\d+)?$/.test(raw)) return NaN;
      raw=raw.replace(/\s/g,'');
    }
    if(!/^[+-]?(?:\d+(?:[.,]\d+)*|[.,]\d+)$/.test(raw)) return NaN;
    const sign=raw.startsWith('-')?-1:1;
    raw=raw.replace(/^[+-]/,'');
    let normalized=raw;
    const dot=raw.lastIndexOf('.'),comma=raw.lastIndexOf(',');
    const grouped=(parts)=>/^[1-9]\d{0,2}$/.test(parts[0])&&parts.slice(1).every(part=>/^\d{3}$/.test(part));
    if(dot>=0&&comma>=0){
      const decimal=dot>comma?'.':',';
      const grouping=decimal==='.'?',':'.';
      const pieces=raw.split(decimal);
      if(pieces.length!==2||!/^\d+$/.test(pieces[1])) return NaN;
      const groups=pieces[0].split(grouping);
      if(!grouped(groups)) return NaN;
      normalized=groups.join('')+'.'+pieces[1];
    }else if(dot>=0||comma>=0){
      const separator=dot>=0?'.':',';
      const parts=raw.split(separator);
      if(parts.length>2){
        if(!grouped(parts)) return NaN;
        normalized=parts.join('');
      }else if(separator==='.'&&grouped(parts)){
        // A single dot with three trailing digits retains Turkish grouping.
        // A leading zero or a longer integer part is a decimal, not grouping.
        normalized=parts.join('');
      }else normalized=parts.join('.');
    }
    const amount=sign*Number(normalized);
    return Number.isFinite(amount)?amount:NaN;
  };

"""+s[number_end:]
replace("const q=`${amount} ${state.from} to ${state.to}`;","const q=`${currencyNumber(amount)} ${state.from} to ${state.to}`;")
# Validate actual rate units and finite positive arithmetic before rendering or history.
replace("  const renderCurrencyResult=()=>{", """  const currencyRate=(src,code,side)=>{
    if(code==='TRY') return 1;
    const row=src?.rows?.[code];
    if(!row) return null;
    const numeric=value=>typeof value==='number'||(typeof value==='string'&&value.trim()!=='');
    if(!numeric(row[side])||(row.u!=null&&!numeric(row.u))) return null;
    const value=Number(row[side]);
    const unit=row.u==null?1:Number(row.u);
    if(!Number.isFinite(value)||value<=0||!Number.isFinite(unit)||unit<=0) return null;
    const rate=value/unit;
    return Number.isFinite(rate)&&rate>0?rate:null;
  };

  const renderCurrencyResult=()=>{""")
for indent,row in [('    ','src.rows[code]'),('    ','src?.rows?.[code]')]:
    old=indent+"""const rate=code=>{
      if(code==='TRY') return 1;

      const row="""+row+""";
      if(!row) return null;

      const value=Number(row[side]);
      const unit=Number(row.u)||1;

      return Number.isFinite(value)&&value>0
        ?value/unit
        :null;
    };"""
    replace(old,indent+"const rate=code=>currencyRate(src,code,side);")
replace("""    const converted=amount*fromRate/toRate;
    const unitRate=fromRate/toRate;""","""    const unitRate=fromRate/toRate;
    const converted=amount*unitRate;
    if(!Number.isFinite(unitRate)||unitRate<=0||!Number.isFinite(converted)||converted<=0){
      currencyResult.textContent='Dönüşüm sonucu hesaplanamadı.';
      currencyStatus.textContent='Veri hatası';
      return;
    }""")
replace("""    if(src?.rows&&fromRate!==null&&toRate!==null&&toRate) {
      const converted=amount*fromRate/toRate;""","""    const unitRate=(fromRate!==null&&toRate!==null)?fromRate/toRate:NaN;
    const converted=amount*unitRate;
    if(src?.rows&&Number.isFinite(unitRate)&&unitRate>0&&Number.isFinite(converted)&&converted>0) {""")
replace("      'Çeviri doğrudan panel içinde yapılır.',","      'Çeviri doğrudan panel içinde yapılır.',\n      'Dönüşüm sonucu hesaplanamadı.',")
# Missing providers must not silently substitute a different rate source.
replace("          if(!data.sources[state.currencySource]&&state.currencySource!=='google')\n            state.currencySource='serbest';\n","")
replace("  const fillCurrencySelects=()=>{\n    const codes=currencyOptions();",'''  const fillCurrencySelects=()=>{
    if(currencyFeed && state.currencySource!=='google' && !currencySource()?.rows) return;
    const codes=currencyOptions();''')
replace("      currencyResult.textContent='Seçilen kaynak için veri bulunamadı.';\n      return;","      currencyResult.textContent='Seçilen kaynak için veri bulunamadı.';\n      currencyStatus.textContent='Kur kaynağı mevcut değil';\n      return;")
replace("      'Çeviri doğrudan panel içinde yapılır.',","      'Çeviri doğrudan panel içinde yapılır.',\n      'Seçilen kaynak için veri bulunamadı.','Kur kaynağı mevcut değil',")
# Keep selected codes while respecting the missing-provider guard.
replace("    const codes=currencyOptions();", "    // Preserve an explicitly selected currency even when the current provider\n    // temporarily has no quote. The result renderer will show the missing rate.\n    const codes=[...new Set([...currencyOptions(),state.from,state.to]\n      .filter(code=>typeof code==='string'&&code.trim()))];")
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
# Wait for the native extension's persistent writes before switching the UI.
# The pinned userscript is immutable; apply the native adapter change here.
start=s.index('async function applySelectedUiLanguage() {')
end=s.index('\nfunction render()',start)
old=s[start:end]
new=old.replace('''  if(nextLanguage==='tr') {
    uiApplyGeneration++;
    state.uiLanguage='tr';
    activeUiDictionary={};
    persistentSet('goai_ui_language','tr');
    save();
    panel.dir='ltr';
    render();
    explain('Dil uygulandı','Panelin sabit dili Türkçe olarak ayarlandı.');

    if(applyButton) applyButton.textContent='Uygula';
    return;
  }

  if(!confirm(''', '''  if(nextLanguage!=='tr' && !confirm(''')
new=new.replace('''    const strings=collectPanelStrings();

    if(applyButton) applyButton.textContent='İndiriliyor';

    const dictionary=await translateUiCatalog(strings,nextLanguage,generation);

    if(generation!==uiApplyGeneration) return;

    // Paket tek seferde yazılır; yarım paket aktif dile geçirilmez.
    persistentSet(UI_PACKAGE_PREFIX+nextLanguage,JSON.stringify(dictionary));

    activeUiDictionary=dictionary;
    state.uiLanguage=nextLanguage;

    persistentSet('goai_ui_language',nextLanguage);
    save();''','''    let dictionary={};
    if(nextLanguage!=='tr') {
      const strings=collectPanelStrings();
      if(applyButton) applyButton.textContent='İndiriliyor';
      dictionary=await translateUiCatalog(strings,nextLanguage,generation);
      if(generation!==uiApplyGeneration) return;

      // Activate only after the entire package has been acknowledged.
      await persistentSet(UI_PACKAGE_PREFIX+nextLanguage,JSON.stringify(dictionary));
    }

    await persistentSet('goai_ui_language',nextLanguage);
    activeUiDictionary=dictionary;
    state.uiLanguage=nextLanguage;
    save();''')
new=new.replace('''    render();

  } catch(error) {''','''    render();
    if(nextLanguage==='tr') explain('Dil uygulandı','Panelin sabit dili Türkçe olarak ayarlandı.');

  } catch(error) {''')
assert new!=old and "await persistentSet(UI_PACKAGE_PREFIX" in new and "await persistentSet('goai_ui_language'" in new
s=s[:start]+new+s[end:]
# Preserve formula-like exported CSV cells as text without changing saved history.
replace("      const quote = v => '\"' + String(v ?? '').replace(/\"/g, '\"\"') + '\"';", "      // Quoting alone does not prevent spreadsheet applications interpreting formulas.\n      // Mark formula-like CSV cells as text; the saved history and TXT stay unchanged.\n      const quote = v => {\n        const text=String(v ?? '');\n        const formulaLike=/^[\\t\\r\\n]|^[\\s\\uFEFF\\u200B-\\u200D\\u2060]*[=+\\-@\\uFF1D\\uFF0B\\uFF0D\\uFF20]/u.test(text);\n        const literal=formulaLike?\"'\"+text:text;\n        return '\"'+literal.replace(/\"/g,'\"\"')+'\"';\n      };")
# Preserve the exact explicitly selected search field operator.
replace("  const operatorMap = {\n    'intitle:':'allintitle:',\n    'inurl:':'allinurl:',\n    'intext:':'allintext:'\n  };\n\n  q = selectedOperators.map(op => {\n    const normalizedOperator = operatorMap[op] || op;\n    return normalizedOperator + phrase;\n  }).join(' ');", "  // Keep explicitly selected basic and all-word operators distinct.\n  q = selectedOperators.map(op => op + phrase).join(' ');")
replace("    q+=' '+state.exclude.trim().split(/[,\\s]+/).filter(Boolean)\n      .map(x=>x.startsWith('-')?x:'-'+x).join(' ');","    q+=' '+state.exclude.trim().split(/[,\\s]+/).filter(x=>x&&!/^-+$/.test(x))\n      .map(x=>x.startsWith('-')?x:'-'+x).join(' ');")
# Do not wrap an empty normalized phrase/alternative list as a usable query.
replace("      q='\"'+q.replace(/\"/g,'')+'\"';", "      const phrase=q.replace(/\"/g,'');\n      q=phrase.trim()?'\"'+phrase+'\"':'';")
replace("      q='\"'+q.replace(/\"/g,'').trim().split(/\\s+/).join(' * ')+'\"';", "      const words=q.replace(/\"/g,'').trim().split(/\\s+/).filter(Boolean);\n      q=words.length?'\"'+words.join(' * ')+'\"':'';")
replace("    if(selectedLogic.includes('group')) {", "    if(q && selectedLogic.includes('group')) {")
replace("if(selectedOperators.length) {", "if(q && selectedOperators.length) {")
# Reject contradictory advanced search filters before navigation or clipboard.
replace("function query() {",'''function validateSearchDates() {
  const after=state.after||'';
  const before=state.before||'';
  if((after&&!validDate(after))||(before&&!validDate(before))){
    explain('Arama tarihi geçersiz','Geçerli bir başlangıç veya bitiş tarihi seç.');
    return false;
  }
  if(after&&before&&after>before){
    explain('Arama tarih aralığı geçersiz','Bitiş tarihi, başlangıç tarihinden önce olamaz.');
    return false;
  }
  return true;
}

function query() {''')
replace("function runSearch() {\n  const q=query();","function runSearch() {\n  if(!validateSearchDates()) return;\n  const q=query();")
replace("$('#goai-copy').onclick=async()=>{\n  const text=query();","$('#goai-copy').onclick=async()=>{\n  if(!validateSearchDates()) return;\n  const text=query();")
replace("      'Operatör kaldırıldı','Arama operatörü kaldırıldı.',","      'Operatör kaldırıldı','Arama operatörü kaldırıldı.',\n      'Arama tarihi geçersiz','Geçerli bir başlangıç veya bitiş tarihi seç.',\n      'Arama tarih aralığı geçersiz','Bitiş tarihi, başlangıç tarihinden önce olamaz.',")
# Preserve Boolean alternatives with field operators without aliasing ordinary selected tokens.
replace("  q = selectedOperators.map(op => op + phrase).join(' ');", "  const fieldOperators=['intitle:','allintitle:','inurl:','allinurl:','intext:','allintext:'];\n  const alternatives=state.q.trim().split(/[\\s,]+/).map(term=>term.replace(/\"/g,'')).filter(Boolean);\n  if(selectedLogic.includes('or') && !selectedLogic.includes('exact') &&\n     alternatives.length>1 && selectedOperators.every(op=>fieldOperators.includes(op))){\n    const branches=alternatives.map(term=>{\n      const fields=selectedOperators.map(op=>op.replace(/^allin/,'in')+'\"'+term+'\"').join(' ');\n      return selectedOperators.length>1?'('+fields+')':fields;\n    });\n    q='('+branches.join(' OR ')+')';\n  }else{\n    q=selectedOperators.map(op=>op+phrase).join(' ');\n  }")
# Normalize the site field before deciding whether a filter exists.
replace("  if(state.site.trim()) {\n    q+=' site:'+state.site.trim().replace(/^https?:\\/\\//,'').replace(/\\/+$/,'');\n  }","  const site=state.site.trim().replace(/^https?:\\/\\//i,'').replace(/\\/+$/,'').trim();\n  if(site) q+=' site:'+site;")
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
    for name in ('LICENSE','AUTHORS.md','PRIVACY.md','THIRD-PARTY-NOTICES.md'):
        shutil.copy2(P/name,dist/name)
    manifest=json.loads((P/f'manifest.{browser}.json').read_text())
    assert manifest['version']==version, 'Manifest/package version mismatch'
    (dist/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
    with zipfile.ZipFile(P/'dist'/f'google-master-hub-{version}-{browser}.zip','w',zipfile.ZIP_DEFLATED) as z:
        for file in sorted(dist.rglob('*')):
            if file.is_file():z.write(file,file.relative_to(dist))
print('Pinned source verified; Chrome and Firefox packages generated.')
