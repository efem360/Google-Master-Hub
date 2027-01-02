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
replace('^[a-z0-9]{2,10}$','^[a-z0-9]{1,10}$')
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
# Explicit vertical tactics must not inherit the general Google result mode.
replace("  if(state.mode) p.set('udm',state.mode);","  if(state.mode && !Object.hasOwn(extra,'tbm')) p.set('udm',state.mode);")
# Never render or log previously cached rates after a refresh starts.
currency_start=s.index("  const amount=currencyNumber(currencyAmount.value);",s.index("currencyAction.onclick=()=>"))
currency_end=s.index("  loadCurrencyFeed(true);",currency_start)
currency_log=s[currency_start:currency_end]
currency_log="\n".join(("  "+line if line else "") for line in currency_log.rstrip().splitlines())+"\n"
s=s[:currency_start]+s[currency_end:]
replace("  const loadCurrencyFeed=force=>{", "  const logCurrencyConversion=()=>{\n    if(state.currencySource==='google')return;\n"+currency_log.replace("currencyNumber(currencyAmount.value)","currencyNumber(state.amount)")+"  };\n\n  const loadCurrencyFeed=force=>{")
replace("    currencyLoading=true;\n    const requestNo=++currencyRequestNo;","    currencyFeed=null;\n    currencyLastLoaded=0;\n    currencyLoading=true;\n    const requestNo=++currencyRequestNo;")
replace("          renderCurrencyResult();\n\n        }catch(error){\n          currencyLoading=false;","          renderCurrencyResult();\n          logCurrencyConversion();\n\n        }catch(error){\n          currencyFeed=null;\n          currencyLoading=false;")
# Reject blank translation output and incomplete UI-catalog batch labels.
replace("          if(!translated) throw new Error('Boş çeviri yanıtı');","          if(!translated.trim()) throw new Error('Boş çeviri yanıtı');")
replace("        if(pieces.length===group.length) translatedParts=pieces;","        if(pieces.length===group.length && pieces.every(piece=>piece.trim())) translatedParts=pieces;")
# Validate optional hotel calendar values and range before navigation.
replace("    const params=new URLSearchParams();\n    params.set('q',city);","    const checkin=state.hotelCheckin||'';\n    const checkout=state.hotelCheckout||'';\n    if((checkin&&!validDate(checkin))||(checkout&&!validDate(checkout))) {\n      explain('Konaklama tarihi geçersiz','Geçerli bir giriş veya çıkış tarihi seç.');\n      return;\n    }\n    if(checkin&&checkout&&checkout<=checkin) {\n      explain('Çıkış tarihi geçersiz','Çıkış tarihi, giriş tarihinden sonra olmalıdır.');\n      return;\n    }\n    const params=new URLSearchParams();\n    params.set('q',city);")
replace("'Konaklama yeri eksik','Otel aramak için şehir veya konaklama bölgesi gir.',","'Konaklama yeri eksik','Otel aramak için şehir veya konaklama bölgesi gir.',\n      'Konaklama tarihi geçersiz','Geçerli bir giriş veya çıkış tarihi seç.',\n      'Çıkış tarihi geçersiz','Çıkış tarihi, giriş tarihinden sonra olmalıdır.',")
# Reject identical normalized endpoints for both flight actions.
replace("    if(!validDate(departure)) {","    const normalizedFrom=from.normalize('NFC').replace(/\\s+/g,' ');\n    const normalizedTo=to.normalize('NFC').replace(/\\s+/g,' ');\n    if(['en','tr'].some(locale=>normalizedFrom.localeCompare(normalizedTo,locale,{sensitivity:'accent'})===0)){\n      explain('Kalkış ve varış aynı','Farklı bir kalkış ve varış şehri veya havalimanı seç.');\n      return;\n    }\n    if(!validDate(departure)) {")
replace("      'Kalkış ve varış şehirlerini ayrı ayrı gir.',","      'Kalkış ve varış şehirlerini ayrı ayrı gir.',\n      'Kalkış ve varış aynı','Farklı bir kalkış ve varış şehri veya havalimanı seç.',")
# Discover form-only controls and preserve matching groups in panel search.
start=s.index('function applyPanelSearch() {')
end=s.index('\npanelSearch.addEventListener',start)
s=s[:start]+"function applyPanelSearch() {\n  const term = (panelSearch.value || '').trim().toLocaleLowerCase('tr-TR');\n  // textContent is independent of the previous filter's hidden state.\n  const matches = el => !!el && [\n    el.textContent || '',\n    el.getAttribute('title') || '',\n    el.getAttribute('aria-label') || '',\n    el.getAttribute('placeholder') || ''\n  ].join(' ').toLocaleLowerCase('tr-TR').includes(term);\n  const drawers = [...panelContent.querySelectorAll('details.goai-drawer')];\n  const days = [...panelContent.querySelectorAll('.goai-day-drawer')];\n  const matchedSections = [...drawers,...days].filter(el=>matches(el.querySelector(':scope > summary')));\n  const insideMatchedSection = el=>matchedSections.some(section=>section.contains(el));\n\n  panelContent.querySelectorAll('.goai-choice,.goai-history').forEach(el => {\n    const grid=el.closest('.goai-grid');\n    const title=grid?.previousElementSibling;\n    const groupMatches=title?.classList.contains('goai-title') && matches(title);\n    el.hidden = !!term && !matches(el) && !insideMatchedSection(el) && !groupMatches;\n  });\n\n  days.forEach(day => {\n    const visibleRows=[...day.querySelectorAll('.goai-history')].some(el=>!el.hidden);\n    day.hidden = !!term && !insideMatchedSection(day) && !visibleRows;\n  });\n\n  panelContent.querySelectorAll('.goai-grid').forEach(grid => {\n    const choices = [...grid.querySelectorAll('.goai-choice')];\n    if(choices.length) grid.hidden = !!term && !choices.some(el => !el.hidden);\n  });\n\n  panelContent.querySelectorAll('.goai-title').forEach(title => {\n    const next = title.nextElementSibling;\n    if(next && next.classList.contains('goai-grid')) {\n      title.hidden = !!term && !matches(title) && next.hidden;\n    }\n  });\n\n  drawers.forEach(drawer => {\n    const visibleItems = [...drawer.querySelectorAll('.goai-choice,.goai-history,.goai-day-drawer')].some(el => !el.hidden);\n    const formMatches = [...drawer.querySelectorAll('input,textarea,select,button')].some(matches);\n    // Form-only drawers (hotel, translation, site filters) are searchable too.\n    drawer.hidden = !!term && !matches(drawer) && !formMatches && !visibleItems;\n  });\n}\n"+s[end:]
# The global history deletion button was rendered without a click handler.
replace("  $('#goai-export-csv').onclick = () => {", """  $('#goai-clear-history').onclick=()=>{
    if(!state.history.length) return;
    const message='Tüm geçmiş kayıtları silinsin mi?';
    if(!confirm(activeUiDictionary[message]||message)) return;
    const savedScroll=scrollArea.scrollTop;
    const wasOpen=$('#goai-history-drawer').open;
    state.history=[];
    save();
    renderTools();
    $('#goai-history-drawer').open=wasOpen;
    scrollArea.scrollTop=savedScroll;
    applyUiPackageToPanel();
  };

  $('#goai-export-csv').onclick = () => {""")
replace("      'Kopyalama yapılamadı'", "      'Kopyalama yapılamadı','Tüm geçmiş kayıtları silinsin mi?'")
# One shared search input; explicit local tool filtering and Google query; no routine modal.
replace('    <input id="goai-panel-search" class="goai-input" type="search" placeholder="⌕ Panelde ara..." autocomplete="off">\n', '')
replace('      <input id="goai-query" class="goai-input goai-query" placeholder="Ne aramak istiyorsun?">', '      <button type="button" class="goai-btn" id="goai-search-mode" aria-label="Panelde ara..." title="Panelde ara..." aria-pressed="true">≡</button>\n      <input id="goai-query" class="goai-input goai-query" type="search" placeholder="Panelde ara..." aria-label="Panelde ara..." autocomplete="off">')
replace("    input.addEventListener('input',()=>{\n  state.q=input.value;\n  explainSearchSelection('Arama metni güncellendi');\n  refreshPreview();\n  save();\n});", '')
replace("    const panelSearch = $('#goai-panel-search');", "const panelSearch={value:''};\nlet panelFilterMode=!String(state.q||'').trim();\nlet panelFilterText='';")
replace("panelSearch.addEventListener('input',applyPanelSearch);", "function updateGoogleQuery(value,announce=false) {\n  state.q=value;\n  if(announce) explainSearchSelection('Arama metni güncellendi');\n  refreshPreview();\n  save();\n}\n\nfunction setSharedSearchMode(filterMode,promote=false) {\n  if(panelFilterMode!==filterMode) {\n    if(panelFilterMode) {\n      panelFilterText=input.value;\n      if(promote) updateGoogleQuery(input.value);\n    }\n    panelFilterMode=filterMode;\n    input.value=filterMode?panelFilterText:state.q;\n  }\n  panelSearch.value=filterMode?input.value:'';\n  $('#goai-search-mode').setAttribute('aria-pressed',String(filterMode));\n  applyPanelSearch();\n}\n\nfunction submitSharedSearch() {\n  if(panelFilterMode) setSharedSearchMode(false,true);\n  runSearch();\n}\n\n$('#goai-search-mode').onclick=()=>{\n  setSharedSearchMode(!panelFilterMode);\n  input.focus();\n};")
replace("      if(key==='q') { state.q=''; input.value=''; }", "      if(key==='q') { state.q=''; if(!panelFilterMode) input.value=''; }")
replace("input.value=state.q;\n\ninput.addEventListener('input',()=>{\n  state.q=input.value;\n  refreshPreview();\n});\n\ninput.addEventListener('keydown',e=>{\n  if(e.key==='Enter') runSearch();\n});\n\n$('#goai-search').onclick=runSearch;\n\n$('#goai-clear').onclick=()=>{\n  state.q='';\n  input.value='';\n  refreshPreview();\n  input.focus();\n};", "input.value=panelFilterMode?panelFilterText:state.q;\n$('#goai-search-mode').setAttribute('aria-pressed',String(panelFilterMode));\n\ninput.addEventListener('input',()=>{\n  if(panelFilterMode) {\n    panelFilterText=input.value;\n    panelSearch.value=panelFilterText;\n    applyPanelSearch();\n  } else updateGoogleQuery(input.value,true);\n});\n\ninput.addEventListener('keydown',e=>{\n  if(e.key==='Enter' && !e.isComposing && e.keyCode!==229) {\n    e.preventDefault();\n    if(!panelFilterMode) submitSharedSearch();\n  }\n});\n\n$('#goai-search').onclick=submitSharedSearch;\n\n$('#goai-clear').onclick=()=>{\n  input.value='';\n  if(panelFilterMode) {\n    panelFilterText='';\n    panelSearch.value='';\n    applyPanelSearch();\n  } else updateGoogleQuery('');\n  input.focus();\n};")
replace("$('#goai-copy').onclick=async()=>{\n  if(!validateSearchDates()) return;", "$('#goai-copy').onclick=async()=>{\n  if(panelFilterMode) setSharedSearchMode(false,true);\n  if(!validateSearchDates()) return;")
replace('        <button class="goai-btn search goai-action" id="goai-translate" style="width:100%;margin-top:8px">🌐 Şimdi çevir</button>', '        <div class="goai-inline-note" id="goai-translate-disclosure">Metin Google Translate hizmetine gönderilir; özel veya gizli veri göndermeyin.</div>\n        <button class="goai-btn search goai-action" id="goai-translate" aria-describedby="goai-translate-disclosure" style="width:100%;margin-top:8px">🌐 Şimdi çevir</button>')
replace("    if(!confirm('Çevirmek istediğiniz metin Google Translate hizmetine gönderilir. Özel veya gizli veri göndermeyin. Devam edilsin mi?')) return;\n", '')
replace('      id="goai-currency-action"\n', '      id="goai-currency-action" aria-describedby="goai-currency-disclosure"\n')
replace('    <div id="goai-currency-status"\n', '    <div class="goai-inline-note" id="goai-currency-disclosure">Genel kur verisi piyasadoviz.com hizmetinden alınır; tutar ve geçmiş gönderilmez.</div>\n    <div id="goai-currency-status"\n')
replace("  if(!confirm('Kuru yenilemek için piyasadoviz.com hizmetinden genel kur verisi istenir. Tutarınız ve geçmişiniz gönderilmez. Devam edilsin mi?')) return;\n", '')
replace('title="Seçilen panel dilini indir ve uygula">Uygula</button>', 'title="Seçilen panel dilini indir ve uygula" aria-describedby="goai-ui-disclosure">Uygula</button>')
replace('  </header>\n\n  <div id="goai-explain">', '  </header>\n  <div class="goai-inline-note" id="goai-ui-disclosure" hidden>Google Translate hizmetine yalnızca sabit arayüz metinleri gönderilir.</div>\n\n  <div id="goai-explain">')
replace("  if(nextLanguage!=='tr' && !confirm('Dil paketini oluşturmak için yalnızca sabit arayüz metinleri Google Translate hizmetine gönderilir. Devam edilsin mi?')) return;\n", '')
replace("$('#goai-ui-language').onchange=()=>{\n  $('#goai-ui-apply').textContent='Uygula';\n};", "$$('#goai-ui-language').forEach(select=>{\n  const syncDisclosure=()=>{$('#goai-ui-disclosure').hidden=select.value==='tr';};\n  select.onchange=()=>{$('#goai-ui-apply').textContent='Uygula';syncDisclosure();};\n  syncDisclosure();\n});")
replace('title="Dış IP sorgusu">IP adresini göster</button></div>', 'title="Dış IP sorgusu" aria-describedby="goai-ip-disclosure">IP adresini göster</button><small id="goai-ip-disclosure">ipify.org veya ipwho.is genel IP adresinizi görür.</small></div>')
replace("  if(!confirm('Genel IP adresinizi göstermek için ipify.org veya ipwho.is hizmetine bağlantı kurulur. Devam edilsin mi?')) return;\n", '')
replace("      alert('Bağlantı kopyalanamadı. Tarayıcı izinlerini kontrol edin.');", "      explain('Kopyalama yapılamadı','Tarayıcı panoya erişim izni vermedi.');")
replace("      alert('Dışa aktarılacak kayıt bulunamadı.');", "      explain('Dışa aktarılacak kayıt bulunamadı.','Önce bir işlem yaparak geçmiş kaydı oluşturun.');")
css=css.replace('#goai-explain #goai-panel-search{width:138px;max-width:48%;min-width:90px;padding:5px 7px;font-size:10px;border-radius:7px;flex:0 1 138px}', '#goai-search-mode{flex:0 0 auto;padding:8px 7px}#goai-search-mode[aria-pressed="true"]{background:#344b87;border-color:#849cff;color:white}#goai-search-mode:focus-visible{outline:2px solid #8c9cff;outline-offset:1px}#goai-ui-disclosure{margin:3px 10px 0}#goai-ui-disclosure[hidden]{display:none!important}#goai-ip-disclosure{margin-top:4px;line-height:1.25}',1)
replace("      'Kopyalama yapılamadı','Tüm geçmiş kayıtları silinsin mi?'", "      'Kopyalama yapılamadı','Tüm geçmiş kayıtları silinsin mi?','Dışa aktarılacak kayıt bulunamadı.','Önce bir işlem yaparak geçmiş kaydı oluşturun.'")
replace('    if(select) select.value=previousLanguage;', '    if(select){select.value=previousLanguage;select.onchange?.();}')
replace('id="goai-translation-status">', 'id="goai-translation-status" role="status" aria-live="polite">')
replace('id="goai-currency-status"\n', 'id="goai-currency-status" role="status" aria-live="polite"\n')
replace('id="goai-ip">', 'id="goai-ip" role="status" aria-live="polite">')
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
