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
# Enter used to commit an input-method candidate is not a search submission.
replace("  if(e.key==='Enter') runSearch();",
        "  if(e.key==='Enter' && !e.isComposing && e.keyCode!==229) runSearch();")
# Make unavailable automatic-source swapping explicit and keep valid explicit swaps.
replace('id="goai-swap" aria-label=', 'id="goai-swap" aria-describedby="goai-swap-note" aria-label=')
replace('''        <label class="goai-muted" style="display:block;margin-top:9px">Çevrilecek metin''','''        <div class="goai-inline-note" id="goai-swap-note" hidden>Dilleri değiştirmek için kaynak dili elle seçin.</div>
        <label class="goai-muted" style="display:block;margin-top:9px">Çevrilecek metin''')
replace("  $('#goai-source').onchange=e=>{state.sourceLang=e.target.value;invalidateTranslation();save();};",'''  function updateTranslationSwap() {
    const automatic=state.sourceLang==='auto';
    $('#goai-swap').disabled=automatic;
    $('#goai-swap-note').hidden=!automatic;
  }
  updateTranslationSwap();
  $('#goai-source').onchange=e=>{state.sourceLang=e.target.value;updateTranslationSwap();invalidateTranslation();save();};''')
assert css.count('.goai-btn.search{')==1
css=css.replace('.goai-btn.search{','#goai-swap:disabled{opacity:.5;cursor:not-allowed}\n.goai-btn.search{',1)
# Match the native bridge's translation payload limit before requesting consent.
replace("    if(!confirm('Çevirmek istediğiniz metin Google Translate hizmetine gönderilir. Özel veya gizli veri göndermeyin. Devam edilsin mi?')) return;",
        """    if(text.length>16000) {
      const message='Çeviri isteği en fazla 16.000 karakter olabilir. Metni kısaltıp tekrar deneyin.';
      translationStatus.textContent=message;
      explain('Metin çok uzun',message);
      $('#goai-translate-text').focus();
      return;
    }
    if(!confirm('Çevirmek istediğiniz metin Google Translate hizmetine gönderilir. Özel veya gizli veri göndermeyin. Devam edilsin mi?')) return;""")
replace("      'Önce metin yaz','Çevirmek istediğin metni çeviri alanına yaz.',",
        "      'Önce metin yaz','Çevirmek istediğin metni çeviri alanına yaz.',\n      'Metin çok uzun','Çeviri isteği en fazla 16.000 karakter olabilir. Metni kısaltıp tekrar deneyin.',")
# Google search uses the selected currency pair, but not a bank buy/sell side.
replace("    return [...new Set(['TRY',...codes])];","""    const googleCodes=state.currencySource==='google'
      ?[state.from,state.to,...Object.values(currencyFeed?.sources||{}).flatMap(src=>Object.keys(src?.rows||{}))]
        .filter(code=>typeof code==='string'&&/^[A-Z]{3}$/.test(code))
      :[];
    return [...new Set(['TRY',...codes,...googleCodes])];""")
replace("    currencyFrom.disabled=isGoogle;\n    currencyTo.disabled=isGoogle;","    currencyFrom.disabled=false;\n    currencyTo.disabled=false;")
replace("    if(state.currencySource!=='google'&&currencyFeed)\n      fillCurrencySelects();","    fillCurrencySelects();")
# Future travel uses the user's calendar day, not UTC (which may differ near midnight).
replace('function validDate(v) {','function validDate(v, futureOnly=false) {')
replace("  return !isNaN(d) && d.toISOString().slice(0,10)===v;",
        '''  if(isNaN(d) || d.toISOString().slice(0,10)!==v) return false;
  if(!futureOnly) return true;
  const now=new Date();
  const today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
  return v>=today;''')
replace("    if(state.flightTripType==='roundtrip' && (!validDate(returning) || returning<departure)) {",
        '''    if(!validDate(departure,true)) {
      explain('Geçmiş uçuş tarihi','Gidiş tarihi bugün ya da gelecekte olmalı.');
      return;
    }
    if(state.flightTripType==='roundtrip' && (!validDate(returning) || returning<departure)) {''')
replace('''    const params=new URLSearchParams();
    params.set('q',city);''',
        '''    if([checkin,checkout].some(v=>v&&!validDate(v,true))) {
      explain('Geçmiş konaklama tarihi','Konaklama tarihleri bugün ya da gelecekte olmalı.');
      return;
    }
    const params=new URLSearchParams();
    params.set('q',city);''')
replace("      'Gidiş tarihi eksik veya geçersiz','Geçerli bir gidiş tarihi seç.',",
        '''      'Gidiş tarihi eksik veya geçersiz','Geçerli bir gidiş tarihi seç.',
      'Geçmiş uçuş tarihi','Gidiş tarihi bugün ya da gelecekte olmalı.',
      'Geçmiş konaklama tarihi','Konaklama tarihleri bugün ya da gelecekte olmalı.',''')
# Export saved operation details without changing the existing formula-like CSV cell guard.
replace('    if(format === \'csv\') {\n      // Quoting alone does not prevent spreadsheet applications interpreting formulas.\n      // Mark formula-like CSV cells as text; the saved history and TXT stay unchanged.\n      const quote = v => {\n        const text=String(v ?? \'\');\n        const formulaLike=/^[\\t\\r\\n]|^[\\s\\uFEFF\\u200B-\\u200D\\u2060]*[=+\\-@\\uFF1D\\uFF0B\\uFF0D\\uFF20]/u.test(text);\n        const literal=formulaLike?"\'"+text:text;\n        return \'"\'+literal.replace(/"/g,\'""\')+\'"\';\n      };\n\n      content = \'\\uFEFF\' + [\n        [heading],\n        [],\n        [\'Tarih\', \'Saat\', \'Arama\', \'URL\'],\n        ...records.map(h => [\n          (h.date || \'\').split(\' \')[0],\n          (h.date || \'\').split(\' \').slice(1).join(\' \'),\n          h.label,\n          h.url\n        ])\n      ].map(row => row.map(quote).join(\';\')).join(\'\\r\\n\');\n\n      mime = \'text/csv;charset=utf-8\';\n      extension = \'csv\';\n\n    } else {\n      content = heading + \'\\n\\n\' + records.map(h =>\n        `Tarih: ${h.date || \'Bilinmiyor\'}\\n` +\n        `Arama: ${h.label || \'\'}\\n` +\n        `URL: ${h.url || \'\'}\\n` +\n        \'----------------------------------------\'\n      ).join(\'\\n\\n\');\n\n      mime = \'text/plain;charset=utf-8\';\n      extension = \'txt\';\n    }\n\n','    const details=h=>{\n      if(h.type===\'translate\') return {\n        type:\'Çeviri\',context:[h.sourceLang,h.targetLang].filter(Boolean).join(\' → \'),\n        input:h.sourceText??\'\',result:h.translatedText||h.copyText||\'\',source:\'\'\n      };\n      if(h.type===\'currency\') return {\n        type:\'Döviz\',context:h.currencyType??\'\',\n        input:[h.amount,h.from].filter(v=>v!=null&&v!==\'\').join(\' \'),\n        result:[h.converted,h.to].filter(v=>v!=null&&v!==\'\').join(\' \'),\n        source:h.currencySource??\'\'\n      };\n      return {type:h.type||\'search\',context:\'\',input:\'\',result:\'\',source:\'\'};\n    };\n    if(format === \'csv\') {\n      // Quoting alone does not prevent spreadsheet applications interpreting formulas.\n      // Mark formula-like CSV cells as text; the saved history and TXT stay unchanged.\n      const quote = v => {\n        const text=String(v ?? \'\');\n        const formulaLike=/^[\\t\\r\\n]|^[\\s\\uFEFF\\u200B-\\u200D\\u2060]*[=+\\-@\\uFF1D\\uFF0B\\uFF0D\\uFF20]/u.test(text);\n        const literal=formulaLike?"\'"+text:text;\n        return \'"\'+literal.replace(/"/g,\'""\')+\'"\';\n      };\n\n      content = \'\\uFEFF\' + [\n        [heading],\n        [],\n        [\'Tarih\', \'Saat\', \'Arama\', \'URL\', \'İşlem türü\', \'Dil / kur türü\', \'Girdi\', \'Sonuç\', \'Kur kaynağı\'],\n        ...records.map(h=>{\n          const d=details(h);\n          return [(h.date || \'\').split(\' \')[0],\n            (h.date || \'\').split(\' \').slice(1).join(\' \'),h.label,h.url,\n            d.type,d.context,d.input,d.result,d.source];\n        })\n      ].map(row => row.map(quote).join(\';\')).join(\'\\r\\n\');\n\n      mime = \'text/csv;charset=utf-8\';\n      extension = \'csv\';\n\n    } else {\n      content = heading + \'\\n\\n\' + records.map(h=>{\n        const d=details(h);\n        const extra=[[\'İşlem türü\',d.type],[\'Dil / kur türü\',d.context],[\'Girdi\',d.input],\n          [\'Sonuç\',d.result],[\'Kur kaynağı\',d.source]].filter(([,v])=>v!==\'\'&&v!=null)\n          .map(([label,value])=>`${label}: ${value}\\n`).join(\'\');\n        return `Tarih: ${h.date||\'Bilinmiyor\'}\\nArama: ${h.label||\'\'}\\nURL: ${h.url||\'\'}\\n`+\n          extra+\'----------------------------------------\';\n      }).join(\'\\n\\n\');\n\n      mime = \'text/plain;charset=utf-8\';\n      extension = \'txt\';\n    }\n\n')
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
# The recorded local currency result has no URL; give it a real copy payload.
replace("function renderTools() {", """function historyCopyValue(h) {
  if(h.copyText) return h.copyText;
  if(h.url) return h.url;
  if(h.type==='currency' && h.converted!=null && String(h.converted).trim() && h.to)
    return String(h.converted)+' '+h.to;
  return '';
}

function historyCopyTitle(h) {
  if(h.type==='currency' && !h.url) return 'Sonucu kopyala';
  return h.copyText?'Çeviriyi kopyala':'Bağlantıyı kopyala';
}

function renderTools() {""")
replace("""                      <button class="goai-btn goai-copy-link"
                              data-copy-link="${h.index}"
                              title="${h.copyText?'Çeviriyi kopyala':'Bağlantıyı kopyala'}">⧉</button>""",
        """                      ${historyCopyValue(h)?'<button class="goai-btn goai-copy-link" data-copy-link="'+h.index+'" title="'+esc(historyCopyTitle(h))+'">⧉</button>':''}""")
replace("    const copyText=h.copyText||h.url;", "    const copyText=historyCopyValue(h);")
replace("      b.title='Bağlantı kopyalandı';", "      b.title=h.url&&!h.copyText?'Bağlantı kopyalandı':'Kopyalandı ✓';")
replace("          b.title=h.copyText?'Çeviriyi kopyala':'Bağlantıyı kopyala';", "          b.title=historyCopyTitle(h);")
replace("      alert('Bağlantı kopyalanamadı. Tarayıcı izinlerini kontrol edin.');",
        "      alert('Kopyalanamadı. Tarayıcı izinlerini kontrol edin.');")
# Rerender the complete tools panel after history mutation so its active UI
# language is reapplied while each handler restores drawer/scroll state.
replace("    state.history.splice(+b.dataset.delete,1);\n    save();\n    renderTools();",
        "    state.history.splice(+b.dataset.delete,1);\n    save();\n    render();")
replace("      save();\n      renderTools();\n\n      $('#goai-history-drawer').open=wasOpen;",
        "      save();\n      render();\n\n      $('#goai-history-drawer').open=wasOpen;")
# Name controls and restore launcher focus when leaving the non-modal panel.
replace('<button id="goai-launch">✦ efem360</button>','<button id="goai-launch" type="button" aria-label="efem360 Assistant" aria-controls="goai-panel" aria-expanded="false">✦ efem360</button>')
replace('<section id="goai-panel">','<section id="goai-panel" aria-label="efem360 Assistant">')
replace('<button class="goai-icon" id="goai-min">−</button>','<button class="goai-icon" id="goai-min" type="button" aria-label="Paneli küçült" title="Paneli küçült">−</button>')
replace('<button class="goai-icon" id="goai-close">×</button>','<button class="goai-icon" id="goai-close" type="button" aria-label="Paneli kapat" title="Paneli kapat">×</button>')
replace("""$('#goai-launch').onclick=()=>{
  panel.classList.add('open');
  $('#goai-launch').classList.add('goai-hidden');
  input.focus();
};

function closePanel() {
  panel.classList.remove('open');
  $('#goai-launch').classList.remove('goai-hidden');
}""","""$('#goai-launch').onclick=()=>{
  const launcher=$('#goai-launch');
  panel.classList.add('open');
  launcher.setAttribute('aria-expanded','true');
  launcher.classList.add('goai-hidden');
  input.focus();
};

function closePanel(event) {
  const launcher=$('#goai-launch');
  const wasInside=panel.contains(document.activeElement)||
    !!(event?.target&&panel.contains(event.target));
  panel.classList.remove('open');
  launcher.classList.remove('goai-hidden');
  launcher.setAttribute('aria-expanded','false');
  if(wasInside) launcher.focus({preventScroll:true});
}""")
# All supported RTL scripts use the same layout on restore, success and failure.
replace("async function applySelectedUiLanguage() {",'''function uiTextDirection(language) {
  return ['ar','he','dv','ckb','ps','fa','sd','ur','ug','yi'].includes(language)?'rtl':'ltr';
}

async function applySelectedUiLanguage() {''')
replace("panel.dir=(nextLanguage==='ar'||nextLanguage==='he')?'rtl':'ltr';","panel.dir=uiTextDirection(nextLanguage);")
replace("panel.dir=(previousLanguage==='ar'||previousLanguage==='he')?'rtl':'ltr';","panel.dir=uiTextDirection(previousLanguage);")
replace("panel.dir = (state.uiLanguage==='ar' || state.uiLanguage==='he') ? 'rtl' : 'ltr';","panel.dir = uiTextDirection(state.uiLanguage);")
# A complete, acknowledged stored UI package can be reused without remote requests.
replace("  if(nextLanguage!=='tr' && !confirm('Dil paketini oluşturmak için yalnızca sabit arayüz metinleri Google Translate hizmetine gönderilir. Devam edilsin mi?')) return;", """  const stored=nextLanguage==='tr'?null:loadUiPackage(nextLanguage);
  const cached=stored && typeof stored==='object' && !Array.isArray(stored) &&
    Object.keys(stored).length>0 && Object.entries(stored).every(([key,value])=>
      key.trim() && typeof value==='string' && value.trim()) ? stored : null;
  if(nextLanguage!=='tr' && !cached && !confirm('Dil paketini oluşturmak için yalnızca sabit arayüz metinleri Google Translate hizmetine gönderilir. Devam edilsin mi?')) return;""")
replace("""    let dictionary={};
    if(nextLanguage!=='tr') {
      const strings=collectPanelStrings();""","""    let dictionary=cached||{};
    if(nextLanguage!=='tr' && !cached) {
      const strings=collectPanelStrings();""")
# Keep catalog keys canonical and never leak a previous language into missing labels.
replace("""    if(Object.prototype.hasOwnProperty.call(dict,original)) {
      node.nodeValue=dict[original];
    }""","""    const translated=Object.prototype.hasOwnProperty.call(dict,original)?dict[original]:null;
    node.nodeValue=typeof translated==='string'&&translated.trim()?translated:original;""")
replace("""      if(Object.prototype.hasOwnProperty.call(dict,original)) {
        el.setAttribute(attr,dict[original]);
      }""","""      const translated=Object.prototype.hasOwnProperty.call(dict,original)?dict[original]:null;
      el.setAttribute(attr,typeof translated==='string'&&translated.trim()?translated:original);""")
replace("""      for(const attr of ['placeholder','title','aria-label']) {
        const value=el.getAttribute(attr);""","""      for(const [attr,key] of [
        ['placeholder','goaiOriginalPlaceholder'],
        ['title','goaiOriginalTitle'],
        ['aria-label','goaiOriginalAria']
      ]) {
        if(!el.hasAttribute(attr)) continue;
        const value=el.dataset[key]!==undefined?el.dataset[key]:el.getAttribute(attr);""")
# Rotate slogans using the active offline UI dictionary and collect all canonical text.
replace('''setInterval(() => {
  const el = root.querySelector('#goai-dynamic-slogan');
  if (!el) return;
  sloganIndex = (sloganIndex + 1) % slogans.length;
  el.textContent = slogans[sloganIndex];
}, 5000);''','''function renderSlogan() {
  const el=root.querySelector('#goai-dynamic-slogan');
  if(!el) return;
  const localized=state.uiLanguage!=='tr' ? slogans.map(value=>activeUiDictionary?.[value])
    .filter(value=>typeof value==='string'&&value.trim()) : [];
  const available=localized.length ? localized : slogans;
  el.textContent=available[sloganIndex%available.length];
}
setInterval(() => {
  sloganIndex=(sloganIndex+1)%slogans.length;
  renderSlogan();
},5000);''')
replace("  if(lang==='tr') {\n    const walker=document.createTreeWalker(panel,NodeFilter.SHOW_TEXT);","  if(lang==='tr') {\n    renderSlogan();\n    const walker=document.createTreeWalker(panel,NodeFilter.SHOW_TEXT);")
replace('      if(node.__goaiOriginal!==undefined) node.nodeValue=node.__goaiOriginal;', "      if(node.parentElement?.id!=='goai-dynamic-slogan'&&node.__goaiOriginal!==undefined) node.nodeValue=node.__goaiOriginal;")
replace('  activeUiDictionary=dict;\n\n  const walker=', '  activeUiDictionary=dict;\n  renderSlogan();\n\n  const walker=')
replace("if(!parent || parent.closest('script,style,input,textarea,.goai-preview,.goai-history,.goai-example,#goai-ui-language')) continue;", "if(!parent || parent.closest('script,style,input,textarea,.goai-preview,.goai-history,.goai-example,#goai-ui-language,#goai-dynamic-slogan')) continue;")
replace("const privateArea='script,style,.goai-preview", "const privateArea='#goai-dynamic-slogan,script,style,.goai-preview")
replace("    scan();\n\n    [\n      'Nasıl yardımcı olabilirim?'", "    scan();\n    slogans.forEach(value=>strings.add(value));\n\n    [\n      'Nasıl yardımcı olabilirim?'")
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
