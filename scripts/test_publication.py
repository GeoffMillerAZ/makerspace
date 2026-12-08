"""Exercise publication refusals on isolated copies, never on the original scan."""
import json
import base64
from pathlib import Path
import shutil
import subprocess
import struct
import tempfile
import unittest
from check import glb_info

ROOT = Path(__file__).resolve().parents[1]


def mutate_glb(path, change):
    raw = path.read_bytes()
    size = struct.unpack_from('<I', raw, 12)[0]
    doc = json.loads(raw[20:20 + size])
    change(doc)
    chunk = json.dumps(doc).encode()
    chunk += b' ' * (-len(chunk) % 4)
    remainder = raw[20 + size:]
    path.write_bytes(struct.pack('<4sIIII', b'glTF', 2, 20 + len(chunk) + len(remainder),
                                len(chunk), 0x4E4F534A) + chunk + remainder)


class PublicationChecks(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='makerspace-gate-')
        self.root = Path(self.tmp.name)
        shutil.copytree(ROOT / 'site', self.root / 'site')
        shutil.copytree(ROOT / 'scripts', self.root / 'scripts', ignore=shutil.ignore_patterns('__pycache__'))

    def tearDown(self):
        self.tmp.cleanup()

    def run_check(self, valid):
        r = subprocess.run(['python3', 'scripts/check.py'], cwd=self.root, capture_output=True, text=True)
        self.assertEqual(r.returncode == 0, valid, r.stdout + r.stderr)

    def test_valid_site(self):
        self.run_check(True)

    def test_raw_photo_archive_refused(self):
        (self.root / 'site/session.zip').write_bytes(b'private fixture')
        self.run_check(False)

    def test_changed_model_refused(self):
        model = self.root / 'site/assets/models/furniture-003.glb'
        with model.open('ab') as f:
            f.write(b'changed')
        self.run_check(False)

    def test_empty_advertised_scene_refused(self):
        model = self.root / 'site/assets/models/furniture-003.glb'
        mutate_glb(model, lambda doc: doc['scenes'].append({'name': 'Empty proposal fixture', 'nodes': []}))
        with self.assertRaisesRegex(AssertionError, 'Empty model scene'):
            glb_info(model)

    def test_invalid_scene_graphs_refused(self):
        model = self.root / 'site/assets/models/furniture-003.glb'
        original = model.read_bytes()
        mutations = [
            (lambda d: d.update(scene=99999), 'Invalid default scene'),
            (lambda d: d['nodes'][0].update(mesh=99999), 'Invalid mesh reference'),
            (lambda d: d['nodes'][d['scenes'][0]['nodes'][0]].update(children=[d['scenes'][0]['nodes'][0]]), 'Scene node cycle'),
            (lambda d: d.update(extras={'fixture': 'unreviewed metadata'}), 'Public custom metadata'),
            (lambda d: d.update(images=[{'uri': 'data:image/png;base64,AA=='}]), 'source imagery'),
        ]
        for change, message in mutations:
            with self.subTest(message=message):
                model.write_bytes(original); mutate_glb(model, change)
                with self.assertRaisesRegex(AssertionError, message):
                    glb_info(model, concept=True)

    def concept_fixture(self):
        model = self.root / 'site/assets/models/furniture-003.glb'
        info = glb_info(model)
        row = {'id': 'theme', 'label': 'Synthetic appearance', 'model': '../assets/models/furniture-003.glb',
               'bytes': info['bytes'], 'sha256': info['sha256'], 'geometry': f"{info['triangles']:,} triangles",
               'note': 'Fixture only, not a concept feasibility result.'}
        estimate = self.root / 'site/assets/models/fixture-estimate.glb'
        shutil.copyfile(model, estimate)
        def add_marker(doc):
            index = len(doc['nodes'])
            doc['nodes'].append({'name': 'Synthetic added geometry', 'mesh': 0, 'translation': [10, 0, 0]})
            doc['scenes'][0]['nodes'].append(index)
        mutate_glb(estimate, add_marker)
        extra = glb_info(estimate)
        row['speculation'] = {'model': '../assets/models/fixture-estimate.glb', 'bytes': extra['bytes'],
                              'sha256': extra['sha256'], 'geometry': f"{extra['triangles']:,} triangles",
                              'note': 'Synthetic additional geometry, not a real closet.'}
        study = {'id': 'fixture', 'title': 'Synthetic concept', 'description': 'Workflow fixture',
                 'placement': 'Fixture', 'footprint': 'Unknown fixture dimensions', 'access': 'Not assessed',
                 'headroom': 'Not assessed', 'features': ['Fixture'], 'tradeoffs': ['Not a real study'],
                 'assembly': ['No construction instruction'], 'variants': [row],
                 'images': [{'src': '../assets/concepts/fixture.png', 'alt': 'Synthetic pixel', 'caption': 'Fixture only'}]}
        study['assemblyImages'] = study['images']
        manifest = self.root / 'site/playhouse/concepts.json'
        data = json.loads(manifest.read_text()) if manifest.exists() else {'schemaVersion': 1, 'studies': []}
        data['default'] = 'fixture'; data['studies'].append(study)
        folder = self.root / 'site/assets/concepts'; folder.mkdir(parents=True, exist_ok=True)
        (folder / 'fixture.png').write_bytes(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='))
        manifest.write_text(json.dumps(data))
        subprocess.run(['python3', 'scripts/render_concepts.py'], cwd=self.root, check=True, capture_output=True)
        return manifest, data

    def test_concept_and_optional_estimate_valid(self):
        self.concept_fixture()
        self.run_check(True)

    def test_identical_closet_estimate_refused(self):
        manifest, data = self.concept_fixture()
        study = next(s for s in data['studies'] if s['id'] == 'fixture')
        row = study['variants'][0]
        row['speculation'] = {k: v for k, v in row.items() if k not in ('id', 'label', 'speculation')}
        (self.root / 'site/assets/models/fixture-estimate.glb').unlink()
        manifest.write_text(json.dumps(data))
        subprocess.run(['python3', 'scripts/render_concepts.py'], cwd=self.root, check=True, capture_output=True)
        self.run_check(False)

    def test_stale_embedded_concept_data_refused(self):
        manifest, data = self.concept_fixture()
        data['studies'][0]['description'] = 'Changed after static page generation'
        manifest.write_text(json.dumps(data))
        self.run_check(False)

    def test_unlisted_concept_image_refused(self):
        self.concept_fixture()
        shutil.copyfile(self.root / 'site/assets/concepts/fixture.png', self.root / 'site/assets/concepts/private-photo.png')
        self.run_check(False)

    def test_capture_phase_refused(self):
        manifest = self.root / 'site/playhouse/progress.json'
        data = json.loads(manifest.read_text()); data['revisions'][0]['phase'] = 'capture'
        manifest.write_text(json.dumps(data))
        self.run_check(False)

    def test_root_relative_link_refused(self):
        p = self.root / 'site/index.html'
        p.write_text(p.read_text().replace('href="playhouse/"', 'href="/playhouse/"'))
        self.run_check(False)

    def test_unlisted_model_refused(self):
        shutil.copyfile(self.root / 'site/assets/models/furniture-003.glb', self.root / 'site/assets/models/unlisted.glb')
        self.run_check(False)

    def test_new_revision_then_duplicate_refused(self):
        initial_count = len(json.loads((self.root / 'site/playhouse/progress.json').read_text())['revisions'])
        cmd = ['python3', 'scripts/add_revision.py', 'site/assets/models/furniture-003.glb',
               '--id', 'fixture-002', '--title', 'Test fixture', '--phase', 'room-shell',
               '--description', 'Synthetic publication workflow fixture, not reconstruction proof.',
               '--note', 'This copy is for testing only.', '--furniture', 'Fused scan']
        r = subprocess.run(cmd, cwd=self.root, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        data = json.loads((self.root / 'site/playhouse/progress.json').read_text())
        self.assertEqual(data['latest'], 'fixture-002')
        self.assertEqual(len(data['revisions']), initial_count + 1)
        self.run_check(True)
        r = subprocess.run(cmd, cwd=self.root, capture_output=True, text=True)
        self.assertNotEqual(r.returncode, 0)


if __name__ == '__main__':
    unittest.main()
