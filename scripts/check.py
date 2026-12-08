"""Local publication checks. No source archive or private evidence enters site/."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import unquote, urlsplit
import hashlib
import json
import math
import re
import struct
import subprocess

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'site'


def glb_info(path, concept=False):
    data = path.read_bytes()
    assert len(data) >= 20, 'Truncated GLB'
    magic, version, length, chunk_size, chunk_type = struct.unpack('<4sIIII', data[:20])
    assert magic == b'glTF' and version == 2 and length == len(data), 'Invalid GLB header'
    assert chunk_type == 0x4E4F534A and chunk_size <= len(data) - 20, 'Invalid GLB JSON'
    doc = json.loads(data[20:20 + chunk_size])
    digest = hashlib.sha256(data).hexdigest()
    assert digest != 'a03fe8d15ec33e5b06a0843d0f6d806128ef5a43280ce4c73e243a89844414a2', 'Original capture is private'
    assert doc.get('asset', {}).get('version') == '2.0', 'Unsupported GLB asset'
    assert not set(doc.get('extensionsUsed', [])) & {'KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'KHR_texture_basisu'}, 'External decoder dependency is not vendored'
    for resource in doc.get('buffers', []) + doc.get('images', []):
        assert not resource.get('uri') or resource['uri'].startswith('data:'), 'External GLB resource'
    # Current approved outputs are geometry/materials only, without capture media or metadata.
    assert not doc.get('cameras'), 'Camera metadata is not approved for the public tree'
    assert not doc.get('images'), 'Public models must not contain source imagery'
    def clean_metadata(value):
        if isinstance(value, dict):
            assert 'extras' not in value, 'Public custom metadata is not approved'
            for child in value.values():
                clean_metadata(child)
        elif isinstance(value, list):
            for child in value:
                clean_metadata(child)
        elif isinstance(value, str):
            assert not re.search(r'/Users/|/Volumes/|X-Amz-|sk-proj-|ghp_', value), 'Private model metadata'
    clean_metadata(doc)
    nodes, meshes, scenes = doc.get('nodes', []), doc.get('meshes', []), doc.get('scenes', [])
    assert scenes, 'Model has no scene'
    selected = doc.get('scene', 0)
    assert type(selected) is int and 0 <= selected < len(scenes), 'Invalid default scene'
    if concept:
        assert len(scenes) == 1, 'Concept must have one scene'
    for node in nodes:
        if 'mesh' in node:
            assert type(node['mesh']) is int and 0 <= node['mesh'] < len(meshes), 'Invalid mesh reference'
    counts = []
    for scene in scenes:
        seen, active = set(), set()
        def visit(index):
            assert type(index) is int and 0 <= index < len(nodes), 'Invalid scene node'
            assert index not in active, 'Scene node cycle'
            assert index not in seen, 'Scene node has multiple parents'
            active.add(index); seen.add(index)
            for child in nodes[index].get('children', []):
                visit(child)
            active.remove(index)
        for root in scene.get('nodes', []):
            visit(root)
        assert any('mesh' in nodes[index] for index in seen), 'Empty model scene'
        triangles = 0
        for index in seen:
            if 'mesh' not in nodes[index]:
                continue
            for primitive in meshes[nodes[index]['mesh']]['primitives']:
                if primitive.get('mode', 4) == 4 and 'indices' in primitive:
                    accessor = primitive['indices']
                    assert type(accessor) is int and 0 <= accessor < len(doc['accessors']), 'Invalid index accessor'
                    triangles += doc['accessors'][accessor]['count'] // 3
        counts.append(triangles)
    triangles = counts[selected]
    return {'bytes': len(data), 'sha256': digest, 'triangles': triangles}


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.ids = set()
        self.labels = set()
        self.controls = []
        self.elements = {}
        self.json_scripts = {}
        self.current_json = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'script' and a.get('type') == 'application/json':
            self.current_json = a.get('id')
            self.json_scripts[self.current_json] = ''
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

    def handle_data(self, data):
        if self.current_json is not None:
            self.json_scripts[self.current_json] += data

    def handle_endtag(self, tag):
        if tag == 'script':
            self.current_json = None


def concept_assets():
    manifest = SITE / 'playhouse/concepts.json'
    if not manifest.exists():
        assert not (SITE / 'playhouse/concepts.html').exists(), 'Concept page has no reviewed manifest'
        return set(), set()
    data = json.loads(manifest.read_text())
    assert data['schemaVersion'] == 1 and data['studies'], 'Missing concept studies'
    models, images, ids = set(), set(), set()

    def asset(path, folder, suffixes):
        assert re.fullmatch(r'\.\./assets/' + folder + r'/[A-Za-z0-9_-]+\.(glb|png|jpg|jpeg)', path), 'Invalid concept asset path'
        url = urlsplit(path)
        assert not url.scheme and not url.netloc and not url.query and not url.fragment
        p = (SITE / 'playhouse' / unquote(url.path)).resolve()
        assert p.is_relative_to((SITE / 'assets' / folder).resolve()) and p.suffix in suffixes, 'Invalid concept asset'
        assert p.is_file(), 'Missing concept asset'
        return p

    def model(row):
        p = asset(row['model'], 'models', {'.glb'})
        info = glb_info(p, concept=True)
        assert info['sha256'] == row['sha256'] and info['bytes'] == row['bytes'], 'Concept model identity mismatch'
        assert row['geometry'] == f"{info['triangles']:,} triangles", 'Incorrect concept geometry count'
        assert isinstance(row['note'], str) and row['note'].strip(), 'Missing model limitation'
        models.add(p)

    for study in data['studies']:
        assert re.fullmatch('[a-z0-9]+(?:-[a-z0-9]+)*', study['id']) and study['id'] not in ids, 'Duplicate concept id'
        ids.add(study['id'])
        if 'focus' in study:
            focus = study['focus']
            def vector(value):
                return isinstance(value, list) and len(value) == 3 and all(type(x) in (int, float) and math.isfinite(x) for x in value)
            assert isinstance(focus, dict) and vector(focus.get('target')) and vector(focus.get('orbit')), 'Invalid concept focus'
            assert 0 <= focus['orbit'][1] <= 175 and focus['orbit'][2] > 0, 'Invalid concept orbit'
        for key in ('title', 'description', 'placement', 'footprint', 'access', 'headroom'):
            assert isinstance(study[key], str) and study[key].strip(), f'Missing concept {key}'
        for key in ('features', 'tradeoffs', 'assembly'):
            assert isinstance(study[key], list) and study[key] and all(isinstance(x, str) and x.strip() for x in study[key]), f'Missing concept {key}'
        assert study['variants'], 'Concept has no model variant'
        variants = set()
        for variant in study['variants']:
            assert re.fullmatch('[a-z0-9]+(?:-[a-z0-9]+)*', variant['id']) and variant['id'] not in variants, 'Duplicate appearance id'
            variants.add(variant['id'])
            for key in ('label', 'note'):
                assert isinstance(variant[key], str) and variant[key].strip(), f'Missing appearance {key}'
            model(variant)
            if 'speculation' in variant:
                assert variant['model'] != variant['speculation']['model'] and variant['sha256'] != variant['speculation']['sha256'], 'Closet estimate must differ from baseline'
                model(variant['speculation'])
        assert study['images'], 'Concept has no review images'
        assert 'assemblyImages' not in study or (isinstance(study['assemblyImages'], list) and study['assemblyImages']), 'Invalid assembly images'
        for row in study['images'] + study.get('assemblyImages', []):
            assert row['alt'].strip() and row['caption'].strip(), 'Missing concept image context'
            image = asset(row['src'], 'concepts', {'.png', '.jpg', '.jpeg'})
            if 'width' in row or 'height' in row:
                assert all(type(row.get(k)) is int and row[k] > 0 for k in ('width', 'height')), 'Invalid image dimensions'
                if image.suffix == '.png':
                    raw = image.read_bytes()
                    assert raw[:8] == b'\x89PNG\r\n\x1a\n' and tuple(row[k] for k in ('width', 'height')) == struct.unpack('>II', raw[16:24]), 'Image dimension mismatch'
            images.add(image)
    assert data['default'] in ids, 'Missing default concept'
    selected = next(s for s in data['studies'] if s['id'] == data['default'])['variants'][0]
    page = Links(); page.feed((SITE / 'playhouse/concepts.html').read_text())
    assert page.elements['concept-model']['src'] == selected['model'], 'Static concept model is stale'
    assert page.elements['download-model']['href'] == selected['model'], 'Static concept download is stale'
    assert json.loads(page.json_scripts['concept-data']) == data, 'Embedded concept fallback is stale'
    return models, images


def check():
    allowed = {'.html', '.css', '.js', '.svg', '.json', '.glb', '.LICENSE'}
    for p in SITE.rglob('*'):
        assert not p.is_symlink(), 'Symlink in public tree'
        if not p.is_file():
            continue
        reviewed_image = p.suffix in {'.png', '.jpg', '.jpeg'} and p.parent == SITE / 'assets/concepts'
        assert p.name == '.nojekyll' or p.suffix in allowed or reviewed_image, f'Unapproved public file: {p.name}'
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
        assert r['phase'] in ('room-shell', 'furniture', 'layout'), 'Original captures must remain private'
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
    if 'concepts' in manifest:
        assert manifest['concepts'] == 'concepts.html' and (SITE / 'playhouse/concepts.json').is_file(), 'Missing concept publication'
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
    concept_models, concept_images = concept_assets()
    assert models | concept_models == set(p.resolve() for p in (SITE / 'assets/models').rglob('*') if p.is_file()), 'Unlisted public model'
    assert concept_images == set(p.resolve() for p in (SITE / 'assets/concepts').rglob('*') if p.is_file()), 'Unlisted concept image'
    vendor = json.loads((SITE / 'assets/vendor/provenance.json').read_text())
    assert hashlib.sha256((SITE / 'assets/vendor/model-viewer.min.js').read_bytes()).hexdigest() == vendor['sha256']
    for script in (SITE / 'assets').glob('*.js'):
        subprocess.run(['node', '--check', str(script)], check=True)
    print(f'PASS: public paths, links, labels, model identities, self-contained GLB, vendor hash and JS syntax ({len(ids)} revision).')


if __name__ == '__main__':
    check()
