const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
test('future numeric version creates matching exact Chrome and Firefox ZIP names without changing current release',()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gmh-version-build-'));
  const paths=['package.json','manifest.chrome.json','manifest.firefox.json','vendor','src','icons','_locales','_locales-firefox','LICENSE','AUTHORS.md','PRIVACY.md','THIRD-PARTY-NOTICES.md'];
  try{
    for(const p of paths)fs.cpSync(path.join(root,p),path.join(tmp,p),{recursive:true});
    fs.mkdirSync(path.join(tmp,'scripts'));
    fs.copyFileSync(path.join(root,'scripts/build.py'),path.join(tmp,'scripts/build.py'));
    for(const p of ['package.json','manifest.chrome.json','manifest.firefox.json']){
      const f=path.join(tmp,p),x=JSON.parse(fs.readFileSync(f,'utf8'));x.version='0.1.1';fs.writeFileSync(f,JSON.stringify(x,null,2)+'\n');
    }
    execFileSync('python3',[path.join(tmp,'scripts/build.py')],{cwd:tmp});
    for(const target of ['chrome','firefox']){
      const zip=path.join(tmp,'dist','google-master-hub-0.1.1-'+target+'.zip');
      assert.ok(fs.existsSync(zip));
      const m=JSON.parse(execFileSync('python3',['-c','import zipfile,sys; print(zipfile.ZipFile(sys.argv[1]).read("manifest.json").decode())',zip],{encoding:'utf8'}));
      assert.equal(m.version,'0.1.1');
      assert.equal(m.default_locale,'tr');
      // Audit the actual ZIP: intact CRCs, exact canonical notices, and every
      // relative Markdown/HTML link in the two bundled attribution documents.
      execFileSync('python3',['-c',[
        'from pathlib import Path, PurePosixPath',
        'import re, sys, zipfile',
        'with zipfile.ZipFile(sys.argv[1]) as z:',
        '    assert z.testzip() is None',
        '    names=set(z.namelist())',
        '    for name in ("LICENSE","AUTHORS.md","THIRD-PARTY-NOTICES.md"):',
        '        assert z.read(name)==(Path(sys.argv[2])/name).read_bytes(), name',
        '    for name in ("AUTHORS.md","THIRD-PARTY-NOTICES.md"):',
        '        text=z.read(name).decode("utf-8")',
        '        links=re.findall(r"\\]\\(([^)]+)\\)",text)+re.findall(r\'(?:href|src)="([^"]+)"\',text)',
        '        for link in links:',
        '            if "://" in link or link.startswith("#"): continue',
        '            target=PurePosixPath(link.split("#",1)[0])',
        '            assert not target.is_absolute() and ".." not in target.parts',
        '            assert target.as_posix() in names, (name,link)'
      ].join('\n'),zip,tmp]);
      assert.ok(!fs.existsSync(path.join(tmp,'dist','google-master-hub-0.1.0-'+target+'.zip')));
    }
    const mismatched=path.join(tmp,'manifest.chrome.json'),m=JSON.parse(fs.readFileSync(mismatched,'utf8'));m.version='0.1.2';fs.writeFileSync(mismatched,JSON.stringify(m));
    assert.throws(()=>execFileSync('python3',[path.join(tmp,'scripts/build.py')],{cwd:tmp,stdio:'pipe'}));
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
