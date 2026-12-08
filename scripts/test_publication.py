"""Exercise publication refusals on isolated copies, never on the original scan."""
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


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
        model = self.root / 'site/assets/models/room-scan-001.glb'
        with model.open('ab') as f:
            f.write(b'changed')
        self.run_check(False)

    def test_root_relative_link_refused(self):
        p = self.root / 'site/index.html'
        p.write_text(p.read_text().replace('href="playhouse/"', 'href="/playhouse/"'))
        self.run_check(False)

    def test_unlisted_model_refused(self):
        shutil.copyfile(self.root / 'site/assets/models/room-scan-001.glb', self.root / 'site/assets/models/unlisted.glb')
        self.run_check(False)

    def test_new_revision_then_duplicate_refused(self):
        initial_count = len(json.loads((self.root / 'site/playhouse/progress.json').read_text())['revisions'])
        cmd = ['python3', 'scripts/add_revision.py', 'site/assets/models/room-scan-001.glb',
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
