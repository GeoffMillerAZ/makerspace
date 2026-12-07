"""Publish only a checked site/ snapshot to the live branch, with a normal push."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
from check import ROOT, SITE, check

def git(*args, **kwargs):
    return subprocess.check_output(['git', *args], cwd=ROOT, text=True, **kwargs).strip()

check()
assert not git('status', '--porcelain', '--untracked-files=normal'), 'Commit the reviewed source before publishing'
expected = 'GeoffMillerAZ/makerspace'
remote = git('remote', 'get-url', 'origin')
assert remote in (f'git@github.com:{expected}.git', f'https://github.com/{expected}.git'), 'Unexpected publication repository'
git('fetch', 'origin')
with tempfile.TemporaryDirectory(prefix='makerspace-publish-', dir=ROOT.parent) as scratch:
    # A separate index builds a tree consisting solely of the already tracked site/ files.
    env = os.environ.copy()
    env['GIT_INDEX_FILE'] = str(Path(scratch) / 'index')
    git('read-tree', '--empty', env=env)
    names = git('ls-files', 'site').splitlines()
    assert names and not any('\n' in n for n in names)
    for name in names:
        mode, kind, sha_name = git('ls-tree', 'HEAD', '--', name).split(None, 2)
        sha = sha_name.split('\t', 1)[0]
        assert kind == 'blob' and mode in ('100644', '100755'), 'Unexpected site entry'
        git('update-index', '--add', '--cacheinfo', mode, sha, name.removeprefix('site/'), env=env)
    tree = git('write-tree', env=env)
    parent = subprocess.run(['git', 'rev-parse', '--verify', 'refs/remotes/origin/live'], cwd=ROOT, capture_output=True, text=True)
    args = ['commit-tree', tree]
    if parent.returncode == 0:
        args += ['-p', parent.stdout.strip()]
    commit = git(*args, input=f'Publish Makerspace from {git("rev-parse", "--short", "HEAD")}\n')
    git('push', 'origin', f'{commit}:refs/heads/live')
    print(json.dumps({'public_commit': commit, 'source_commit': git('rev-parse', 'HEAD'),
                      'url': 'https://geoffmilleraz.github.io/makerspace/',
                      'playhouse': 'https://geoffmilleraz.github.io/makerspace/playhouse/'}, indent=2))

