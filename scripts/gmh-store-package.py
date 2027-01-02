#!/usr/bin/env python3
"""Build/verify store archives from already built exact dist trees; never contacts a store."""
import hashlib,json,os,stat,subprocess,sys,zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'store-artifacts'
TARGETS={'chrome.zip':'chrome','firefox.zip':'firefox','opera-candidate.zip':'chrome'}
EXPECTED={'chrome.zip','firefox.zip','opera-candidate.zip','source.zip','receipt.json','SHA256SUMS'}
GUID='google-master-hub@efem360'
def need(ok,message):
    if not ok: raise ValueError(message)
def sha(b): return hashlib.sha256(b).hexdigest()
def git(*args):
    return subprocess.check_output(['git','-C',str(ROOT),*args])
def dist_files(browser):
    d=ROOT/'dist'/browser
    need(d.is_dir(),'Missing built directory')
    files={}
    for p in sorted(d.rglob('*')):
        need(not p.is_symlink(),'Unexpected symlink in build')
        if p.is_file(): files[p.relative_to(d).as_posix()]=p.read_bytes()
    need({'manifest.json','LICENSE','AUTHORS.md','PRIVACY.md','THIRD-PARTY-NOTICES.md'}<=set(files),'Required files missing')
    return files
def read_archive(p):
    with zipfile.ZipFile(p) as z:
        entries=z.infolist()
        names=[i.filename for i in entries]
        need(len(names)==len(set(names)) and all(not i.is_dir() and not stat.S_ISLNK(i.external_attr>>16) for i in entries),'Unexpected archive members')
        need(all(not n.startswith('/') and '\\' not in n and '..' not in n.split('/') for n in names),'Unsafe archive path')
        return {i.filename:z.read(i) for i in entries}
def write_archive(path,files):
    with zipfile.ZipFile(path,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for n,b in sorted(files.items()):
            i=zipfile.ZipInfo(n,(1980,1,1,0,0,0));i.compress_type=zipfile.ZIP_DEFLATED;i.external_attr=0o100644<<16;z.writestr(i,b)
def snapshot():
    chrome=dist_files('chrome');firefox=dist_files('firefox')
    c=json.loads(chrome['manifest.json']);f=json.loads(firefox['manifest.json'])
    p=json.loads((ROOT/'package.json').read_bytes())
    v=p['version']
    need(v==c['version']==f['version'],'Manifest/package version mismatch')
    need(c['manifest_version']==f['manifest_version']==3,'Unexpected manifest type')
    need(f['browser_specific_settings']['gecko']['id']==GUID,'Unexpected Firefox project identity')
    need(chrome['AUTHORS.md']==firefox['AUTHORS.md']==(ROOT/'AUTHORS.md').read_bytes(),'Attribution mismatch')
    need(chrome['THIRD-PARTY-NOTICES.md']==firefox['THIRD-PARTY-NOTICES.md']==(ROOT/'THIRD-PARTY-NOTICES.md').read_bytes(),'Third-party notice mismatch')
    return chrome,firefox,v,git('rev-parse','HEAD').decode().strip(),git('archive','--format=zip','HEAD')
def prepare():
    c,f,v,head,source=snapshot()
    OUT.mkdir(exist_ok=True)
    for name,browser in TARGETS.items():write_archive(OUT/name,c if browser=='chrome' else f)
    (OUT/'source.zip').write_bytes(source)
    payload={name:sha((OUT/name).read_bytes()) for name in sorted(TARGETS.keys()|{'source.zip'})}
    (OUT/'receipt.json').write_text(json.dumps({'repository':'efem360/Google-Master-Hub','sourceSha':head,'version':v,'firefoxGuid':GUID,'sha256':payload},sort_keys=True,indent=2)+'\n')
    (OUT/'SHA256SUMS').write_text(''.join(sha((OUT/name).read_bytes())+'  '+name+'\n' for name in sorted(payload.keys()|{'receipt.json'})))
def verify():
    c,f,v,head,source=snapshot()
    need({x.name for x in OUT.iterdir()}==EXPECTED,'Unexpected/missing artifacts')
    need(all(x.is_file() and not x.is_symlink() for x in OUT.iterdir()),'Artifact type rejected')
    receipt=json.loads((OUT/'receipt.json').read_bytes())
    payload={name:sha((OUT/name).read_bytes()) for name in sorted(TARGETS.keys()|{'source.zip'})}
    need(receipt=={'repository':'efem360/Google-Master-Hub','sourceSha':head,'version':v,'firefoxGuid':GUID,'sha256':payload},'Receipt mismatch')
    need((OUT/'SHA256SUMS').read_text()==''.join(sha((OUT/name).read_bytes())+'  '+name+'\n' for name in sorted(payload.keys()|{'receipt.json'})),'Checksum mismatch')
    for name,browser in TARGETS.items():need(read_archive(OUT/name)==(c if browser=='chrome' else f),'Package differs from exact rebuilt tree')
    need((OUT/'chrome.zip').read_bytes()==(OUT/'opera-candidate.zip').read_bytes(),'Chromium parity mismatch')
    need((OUT/'source.zip').read_bytes()==source,'Tracked source archive differs')
    print('Actual package/source archive parity verified: Chrome, Firefox, Opera candidate; no store publication.')
if __name__=='__main__':
    if len(sys.argv)!=2 or sys.argv[1] not in ('prepare','verify'):raise SystemExit('Use prepare or verify')
    if sys.argv[1]=='prepare':prepare()
    verify()
