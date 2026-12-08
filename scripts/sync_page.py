"""Keep the native HTML fallback aligned with the latest published model metadata."""
from html import escape
import json
from pathlib import Path
import re

SITE = Path(__file__).resolve().parents[1] / 'site'


def sync_page():
    data = json.loads((SITE / 'playhouse/progress.json').read_text())
    r = next(x for x in data['revisions'] if x['id'] == data['latest'])
    page = SITE / 'playhouse/index.html'
    text = page.read_text()

    def content(id_, value):
        nonlocal text
        pattern = rf'(<([a-z0-9]+)\b[^>]*\bid="{re.escape(id_)}"[^>]*>).*?(</\2>)'
        text, count = re.subn(pattern, lambda m: m[1] + value + m[3], text, flags=re.S)
        assert count == 1, f'Missing/ambiguous fallback element: {id_}'

    values = {'viewer-heading': r['heading'], 'revision-code': f"REV {r['number']:03} / {r['title'].upper()}",
              'stage-tag': r['tag'], 'viewer-note': r['note'], 'revision-date': r['date'] + ' / PUBLISHED',
              'revision-description': r['description'], 'model-size': f"{r['bytes'] / 1048576:.1f} MiB · GLB",
              'model-geometry': r['geometry'], 'model-furniture': r['furniture'], 'loading-text': 'Loading the room model…'}
    for id_, value in values.items():
        content(id_, escape(value))
    content('revision', ''.join(f'<option value="{escape(x["id"], quote=True)}"' + (' selected' if x['id'] == r['id'] else '') + f'>{x["number"]:03} · {escape(x["title"])}</option>' for x in data['revisions']))
    content('revision-log', ''.join(f'<li><strong>{x["number"]:03} · {escape(x["title"])}</strong><time datetime="{escape(x["date"], quote=True)}">{escape(x["date"])}</time><p>{escape(x["description"])}</p></li>' for x in reversed(data['revisions'])))

    def model_tag(m):
        tag = re.sub(r'\bsrc="[^"]*"', lambda _: 'src="' + escape(r['model'], quote=True) + '"', m[0])
        return re.sub(r'\balt="[^"]*"', lambda _: 'alt="' + escape(r['description'], quote=True) + '"', tag)

    text = re.sub(r'<model-viewer\b[^>]*>', model_tag, text)
    text = re.sub(r'(<a\b[^>]*id="download-model"[^>]*href=")[^"]*(")', lambda m: m[1] + escape(r['model'], quote=True) + m[2], text)
    text = re.sub(r'<span class="badge">[^<]*</span>', lambda _: '<span class="badge">' + escape(r['title']) + ' · Published for review</span>', text, count=1)
    links = ' · '.join(f'<a href="{escape(x["model"], quote=True)}" download>{x["number"]:03} · {escape(x["title"])}</a>' for x in data['revisions'])
    text = re.sub(r'<noscript>.*?</noscript>', lambda _: '<noscript><p class="no-script">JavaScript is needed for interactive 3D. Download a GLB to open in a 3D application: ' + links + '</p></noscript>', text, flags=re.S)
    phases = {x['phase'] for x in data['revisions']}
    if data.get('concepts') == 'concepts.html':
        phases.add('layout')
    def milestone(m):
        phase, label = m[1], m[2]
        done = phase in phases
        status = 'Published for review' if done else 'Planned · Not modeled yet'
        if phase == 'capture' and not done:
            status = 'Local reference · Not on site'
        if not done and data.get('work', {}).get('phase') == phase:
            status = 'Model under review' if data['work']['status'] == 'review' else 'In progress · Model not yet published'
        return f'<li' + (' class="done"' if done else '') + f' data-phase="{phase}"><strong>{label}</strong><span>{status}</span></li>'
    text = re.sub(r'<li(?: class="[^"]*")? data-phase="([^"]*)"><strong>(.*?)</strong><span>.*?</span></li>', milestone, text)
    page.write_text(text)


if __name__ == '__main__':
    sync_page()
