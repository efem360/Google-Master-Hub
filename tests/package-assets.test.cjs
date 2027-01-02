const {test}=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const version=JSON.parse(readFileSync(path.join(root,'package.json'),'utf8')).version;
const verify=String.raw`
import hashlib,json,pathlib,struct,sys,zipfile,html.parser
root=pathlib.Path(sys.argv[1]); target=sys.argv[2]; version=sys.argv[3]
dist=root/'dist'/target
archive=root/'dist'/f'google-master-hub-{version}-{target}.zip'
with zipfile.ZipFile(archive) as z:
    names=z.namelist()
    assert len(names)==len(set(names)), 'Duplicate ZIP entries'
    expected={p.relative_to(dist).as_posix() for p in dist.rglob('*') if p.is_file()}
    assert set(names)==expected, 'ZIP contents differ from the built extension'
    assert z.testzip() is None, 'ZIP CRC mismatch'
    for name in names:
        assert pathlib.PurePosixPath(name).parts[0] not in ('.','..','/'), name
        assert '..' not in pathlib.PurePosixPath(name).parts and '\\' not in name, name
        assert z.read(name)==(dist/name).read_bytes(), f'Packaged content differs: {name}'
    m=json.loads(z.read('manifest.json'))
    assert m['version']==version
    for required in ('LICENSE','AUTHORS.md','PRIVACY.md','THIRD-PARTY-NOTICES.md'): assert required in names, required
    refs=[]
    for group in m['content_scripts']: refs.extend(group.get('js',[])+group.get('css',[]))
    if target=='chrome': refs.append(m['background']['service_worker'])
    else:
        refs.extend(m['background']['scripts'])
        options=m['options_ui']['page']; refs.append(options)
        class Scripts(html.parser.HTMLParser):
            def handle_starttag(self,tag,attrs):
                attrs=dict(attrs)
                if tag=='script' and 'src' in attrs: refs.append(str(pathlib.PurePosixPath(options).parent/attrs['src']))
        Scripts().feed(z.read(options).decode('utf-8'))
    for name in refs: assert name in names, f'Missing manifest or options entry: {name}'
    for icons in (m['icons'],m['action']['default_icon']):
        for size,name in icons.items():
            data=z.read(name)
            assert data[:8]==b'\x89PNG\r\n\x1a\n' and data[12:16]==b'IHDR', f'Invalid icon PNG: {name}'
            assert struct.unpack('>II',data[16:24])==(int(size),int(size)), f'Icon size mismatch: {name}'
    print(len(names))
`;
for(const target of ['chrome','firefox'])test(`${target} ZIP matches build and contains every declared asset at the advertised size`,()=>{
 const count=execFileSync('python3',['-c',verify,root,target,version],{encoding:'utf8'}).trim();
 assert.ok(Number(count)>0);
});

const verifyParity=String.raw`
import json,pathlib,sys,zipfile
root=pathlib.Path(sys.argv[1]); version=sys.argv[2]
archives={t:root/'dist'/f'google-master-hub-{version}-{t}.zip' for t in ('chrome','firefox')}
for target,p in archives.items():
    with zipfile.ZipFile(p) as z:
        assert json.loads(z.read('manifest.json'))==json.loads((root/f'manifest.{target}.json').read_text()), 'Manifest differs from authoritative target'
        assert z.read('THIRD-PARTY-NOTICES.md')==(root/'THIRD-PARTY-NOTICES.md').read_bytes(), 'Third-party notices differ'
        expected={f.relative_to(root/'_locales').as_posix():f.read_bytes() for f in (root/'_locales').rglob('*.json')}
        if target=='firefox':
            expected.update({f.relative_to(root/'_locales-firefox').as_posix():f.read_bytes() for f in (root/'_locales-firefox').rglob('*.json')})
        actual={name[len('_locales/'):]:z.read(name) for name in z.namelist() if name.startswith('_locales/') and name.endswith('.json')}
        assert actual.keys()==expected.keys(), f'{target} locale inventory mismatch'
        assert actual==expected, f'{target} locale contents mismatch'
        for directory in ('src','icons'):
            for f in (root/directory).rglob('*'):
                if f.is_file(): assert z.read(f.relative_to(root).as_posix())==f.read_bytes(), f'{target} stale source: {f.name}'
print('both exact manifests, locale overlays, notices and source assets match')
`;
test('both ZIPs preserve authoritative manifests, exact locale overlay and source assets',()=>{
 const result=execFileSync('python3',['-c',verifyParity,root,version],{encoding:'utf8'});
 assert.match(result,/both exact manifests/);
});
