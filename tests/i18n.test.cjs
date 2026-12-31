const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const shortDescriptions=JSON.parse(fs.readFileSync('docs/metadata-short-descriptions.json','utf8'));
const locales='ar am bg bn ca cs da de el en en_AU en_GB en_US es es_419 et fa fi fil fr gu he hi hr hu id it ja kn ko lt lv ml mr ms nl no pl pt_BR pt_PT ro ru sk sl sr sv sw ta te th tr uk vi zh_CN zh_TW'.split(' ');
for(const browser of ['chrome','firefox'])test(browser+' manifest resolves every supported metadata locale',()=>{
  const m=JSON.parse(fs.readFileSync('manifest.'+browser+'.json','utf8'));
  assert.equal(m.manifest_version,3);assert.equal(m.version,'0.1.0');assert.equal(m.default_locale,'tr');
  const expected=browser==='firefox'?[...locales,'km']:locales;
  assert.deepEqual(Object.keys(shortDescriptions).sort(),[...locales,'km'].sort());
  const authors=fs.readFileSync('AUTHORS.md','utf8');
  assert.match(authors,/Kemal Kalender/);
  const legalSource=fs.readFileSync('scripts/build.py','utf8');
  assert.match(legalSource,/Original project creator: Gülşen Kalender/);
  assert.match(legalSource,/Copyright 2026 Kemal Kalender/);
  assert.deepEqual(fs.readdirSync('dist/'+browser+'/_locales').sort(),[...expected].sort());
  for(const locale of expected){
    const d=JSON.parse(fs.readFileSync((locale==='km'?'_locales-firefox':'_locales')+'/'+locale+'/messages.json','utf8'));
    for(const template of [m.name,m.description,m.action.default_title]){
      const key=template.match(/^__MSG_(\w+)__$/)?.[1];
      assert.ok(key&&d[key]?.message);
      if(key==='extensionDescription'){
        assert.ok(d[key].message.length<=132);
        assert.equal(d[key].message,shortDescriptions[locale]);
        assert.doesNotMatch(d[key].message,/Gülşen|Kemal|Kalender|efem360|\bDev\.\d|\b\d+\.\d+\.\d+\b|\b20\d{2}\b/i);
      }
    }
    const dist=JSON.parse(fs.readFileSync('dist/'+browser+'/_locales/'+locale+'/messages.json','utf8'));
    assert.deepEqual(dist,d);
  }
  assert.equal(JSON.parse(fs.readFileSync('_locales/en/messages.json','utf8')).extensionName.message,'Google Master Hub');
});
