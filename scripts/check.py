"""Local publication checks. No source archive or private evidence enters site/."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import unquote, urlsplit
import hashlib
import json
import re
import struct
import subprocess

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'site'


def glb_info(path):
    data = path.read_bytes()
    assert len(data) >= 20, 'Truncated GLB'
    magic, version, length, chunk_size, chunk_type = struct.unpack('<4sIIII', data[:20])
    assert magic == b'glTF' and version == 2 and length == len(data), 'Invalid GLB header'
    assert chunk_type == 0x4E4F534A and chunk_size <= len(data) - 20, 'Invalid GLB JSON'
    doc = json.loads(data[20:20 + chunk_size])
    assert doc.get('asset', {}).get('version') == '2.0', 'Unsupported GLB asset'
    assert not set(doc.get('extensionsUsed', [])) & {'KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'KHR_texture_basisu'}, 'External decoder dependency is not vendored'
    for resource in doc.get('buffers', []) + doc.get('images', []):
        assert not resource.get('uri') or resource['uri'].startswith('data:'), 'External GLB resource'
    # Public models deliberately carry geometry/materials only, not camera/location metadata.
    assert not doc.get('cameras'), 'Camera metadata is not approved for the public tree'
    nodes = doc.get('nodes', [])
    assert doc.get('scenes'), 'Model has no scene'
    for scene in doc['scenes']:
        pending, seen = list(scene.get('nodes', [])), set()
        while pending:
            index = pending.pop()
            assert type(index) is int and 0 <= index < len(nodes), 'Invalid scene node'
            if index not in seen:
                seen.add(index)
                pending.extend(nodes[index].get('children', []))
        assert any('mesh' in nodes[index] for index in seen), 'Empty model scene'
    triangles = sum(doc['accessors'][p['indices']]['count'] // 3
                    for m in doc.get('meshes', []) for p in m['primitives']
                    if p.get('mode', 4) == 4 and 'indices' in p)
    return {'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest(), 'triangles': triangles}


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.ids = set()
        self.labels = set()
        self.controls = []
        self.elements = {}

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if 'id' in a:
            assert a['id'] not in self.ids, 'Duplicate HTML id'
            self.ids.add(a['id'])
            self.elements[a['id']] = a
        if tag == 'label' and 'for' in a:
            self.labels.add(a['for'])
        if tag in ('input', 'select'):
            self.controls.append(a)
        for key in ('src', 'href'):
            if key in a:
                self.links.append(a[key])
        if tag == 'img':
            assert 'alt' in a, 'Missing image alt'


def check():
    allowed = {'.html', '.css', '.js', '.svg', '.json', '.glb', '.LICENSE'}
    for p in SITE.rglob('*'):
        assert not p.is_symlink(), 'Symlink in public tree'
        if not p.is_file():
            continue
        assert p.name == '.nojekyll' or p.suffix in allowed, f'Unapproved public file: {p.name}'
        assert not any(x in p.parts for x in ('sources', 'evidence', 'keyframes', 'node_modules', '.git')), 'Private path'
        if p.suffix in ('.html', '.css', '.js', '.json') and 'vendor' not in p.parts:
            text = p.read_text()
            assert not re.search(r'/Users/|/Volumes/|X-Amz-|sk-proj-|ghp_|keyframes/location', text), f'Private metadata: {p.name}'
        if p.suffix == '.html':
            parser = Links()
            parser.feed(p.read_text())
            for control in parser.controls:
                assert control.get('id') in parser.labels or control.get('aria-label'), 'Unlabeled form control'
            for link in parser.links:
                url = urlsplit(link)
                if url.scheme or url.netloc:
                    continue
                assert not url.path.startswith('/'), 'Root-relative link breaks Pages prefix'
                target = (p.parent / unquote(url.path)).resolve() if url.path else p
                if target.is_dir():
                    target /= 'index.html'
                assert target.is_relative_to(SITE.resolve()) and target.is_file(), f'Broken link: {p.name}: {link}'
                if url.fragment and target.suffix == '.html':
                    dest = Links(); dest.feed(target.read_text())
                    assert url.fragment in dest.ids, f'Missing anchor: {link}'
    manifest = json.loads((SITE / 'playhouse/progress.json').read_text())
    assert manifest['schemaVersion'] == 1 and manifest['revisions']
    ids, nums, models = set(), set(), set()
    for r in manifest['revisions']:
        assert re.fullmatch('[a-z0-9-]+', r['id']) and r['id'] not in ids
        assert type(r['number']) is int and r['number'] > 0 and r['number'] not in nums
        assert r['phase'] in ('capture', 'room-shell', 'furniture', 'layout')
        for k in ('title', 'date', 'description', 'note', 'tag', 'heading', 'geometry', 'furniture'):
            assert isinstance(r[k], str) and r[k].strip(), f'Missing {k}'
        url = urlsplit(r['model'])
        assert not url.scheme and not url.netloc and not url.query and not url.fragment
        p = (SITE / 'playhouse' / r['model']).resolve()
        assert p.is_relative_to((SITE / 'assets/models').resolve()) and p.suffix == '.glb'
        info = glb_info(p)
        assert info['bytes'] == r['bytes'] and info['sha256'] == r['sha256'], 'Model identity mismatch'
        assert r['geometry'] == f"{info['triangles']:,} triangles", 'Incorrect geometry count'
        ids.add(r['id']); nums.add(r['number']); models.add(p)
    assert manifest['latest'] in ids
    latest = next(r for r in manifest['revisions'] if r['id'] == manifest['latest'])
    page = Links()
    page.feed((SITE / 'playhouse/index.html').read_text())
    assert page.elements['room-model']['src'] == latest['model'], 'Static model fallback is stale'
    assert page.elements['download-model']['href'] == latest['model'], 'Static model download is stale'
    if 'work' in manifest:
        w = manifest['work']
        assert w['phase'] in ('room-shell', 'furniture', 'layout')
        assert w['status'] in ('in-progress', 'blocked', 'review')
        assert isinstance(w['summary'], str) and w['summary'].strip()
        from datetime import datetime
        datetime.fromisoformat(w['updatedAt'])
    assert models == set(p.resolve() for p in (SITE / 'assets/models').glob('*')), 'Unlisted public model'
    vendor = json.loads((SITE / 'assets/vendor/provenance.json').read_text())
    assert hashlib.sha256((SITE / 'assets/vendor/model-viewer.min.js').read_bytes()).hexdigest() == vendor['sha256']
    subprocess.run(['node', '--check', str(SITE / 'assets/viewer.js')], check=True)
    print(f'PASS: public paths, links, labels, model identities, self-contained GLB, vendor hash and JS syntax ({len(ids)} revision).')


if __name__ == '__main__':
    check()
