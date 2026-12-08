"""Add a reviewed, self-contained GLB; never mutate a published model in place."""
import argparse
import datetime
import json
from pathlib import Path
import re
import shutil
from check import ROOT, SITE, check, glb_info
from sync_page import sync_page

p = argparse.ArgumentParser(description=__doc__)
p.add_argument('source', type=Path)
p.add_argument('--id', required=True)
p.add_argument('--title', required=True)
p.add_argument('--phase', choices=['capture', 'room-shell', 'furniture', 'layout'], required=True)
p.add_argument('--description', required=True)
p.add_argument('--note', required=True, help='What is modeled and which assumptions remain')
p.add_argument('--furniture', required=True, help='Describe whether/how furniture is separated')
p.add_argument('--date', default=datetime.date.today().isoformat())
a = p.parse_args()
check()
assert re.fullmatch('[a-z0-9-]+', a.id), 'Use a stable lowercase revision id'
datetime.date.fromisoformat(a.date)
for value in [a.title, a.description, a.note, a.furniture]:
    assert value.strip(), 'Revision details must not be empty'
    assert not re.search(r'/Users/|/Volumes/|X-Amz-|ghp_|keyframes/location', value), 'Private metadata in revision text'
manifest = SITE / 'playhouse/progress.json'
data = json.loads(manifest.read_text())
assert not any(r['id'] == a.id for r in data['revisions']), 'Revision already exists'
info = glb_info(a.source)
assert info['bytes'] < 100 * 1048576, 'Use a browser-sized GLB under 100 MiB'
destination = SITE / 'assets/models' / f'{a.id}.glb'
assert not destination.exists(), 'Never overwrite an existing revision file'
row = {'id': a.id, 'number': max(r['number'] for r in data['revisions']) + 1,
       'phase': a.phase, 'title': a.title, 'date': a.date,
       'model': f'../assets/models/{a.id}.glb', 'bytes': info['bytes'], 'sha256': info['sha256'],
       'heading': a.title, 'tag': 'DESIGN REVIEW / DIMENSIONS PROVISIONAL',
       'description': a.description, 'note': a.note,
       'geometry': f"{info['triangles']:,} triangles", 'furniture': a.furniture}
shutil.copyfile(a.source, destination)
data['revisions'].append(row)
data['latest'] = a.id
manifest.write_text(json.dumps(data, indent=2) + '\n')
sync_page()
check()
print(f'Added {a.id}. Review it locally, then commit and run npm run publish.')
