#!/usr/bin/env python3
"""Render a standalone concept comparison from the reviewed public manifest.

Usage: python3 scripts/render_concepts.py [manifest [output]]
"""
import html
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
manifest = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'site/playhouse/concepts.json'
output = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / 'site/playhouse/concepts.html'
data = json.loads(manifest.read_text())
e = lambda x: html.escape(str(x), quote=True)
id_pattern = re.compile(r'^[a-z0-9]+(?:-[a-z0-9]+)*$')
def text(obj, key):
    value = obj[key]
    if not isinstance(value, str) or not value.strip(): raise ValueError(f'Invalid {key}')
    return value
def path(value, folder, extensions):
    if not re.fullmatch(r'\.\./assets/' + folder + r'/[A-Za-z0-9_-]+\.(?:' + extensions + r')', value): raise ValueError(f'Invalid {folder} path')
    return value
if data.get('schemaVersion') != 1 or not isinstance(data.get('studies'), list) or not data['studies']: raise ValueError('Invalid studies')
ids = set()
for s in data['studies']:
    sid = text(s, 'id')
    if not id_pattern.fullmatch(sid) or sid in ids: raise ValueError('Invalid study ID')
    ids.add(sid)
    if 'focus' in s:
        focus = s['focus']
        def vector(value):
            return isinstance(value, list) and len(value) == 3 and all(type(x) in (int, float) and math.isfinite(x) for x in value)
        if not isinstance(focus, dict) or not vector(focus.get('target')) or not vector(focus.get('orbit')) or not 0 <= focus['orbit'][1] <= 175 or focus['orbit'][2] <= 0: raise ValueError('Invalid focus')
    for k in ('title','description','placement','footprint','access','headroom'): text(s,k)
    for k in ('features','tradeoffs','assembly'):
        if not isinstance(s[k],list) or not s[k] or any(not isinstance(x,str) or not x.strip() for x in s[k]): raise ValueError(f'Invalid {k}')
    if not isinstance(s['variants'],list) or not s['variants']: raise ValueError('Missing variants')
    variants = set()
    for v in s['variants']:
        vid = text(v,'id')
        if not id_pattern.fullmatch(vid) or vid in variants: raise ValueError('Invalid variant ID')
        variants.add(vid)
        for k in ('label','geometry','note'): text(v,k)
        path(text(v,'model'),'models','glb')
        if not isinstance(v['bytes'],int) or isinstance(v['bytes'],bool) or v['bytes'] < 1 or not re.fullmatch(r'[a-f0-9]{64}',text(v,'sha256')): raise ValueError('Invalid model identity')
        if 'speculation' in v:
            spec = v['speculation']
            if not isinstance(spec, dict): raise ValueError('Invalid speculation')
            for k in ('geometry','note'): text(spec,k)
            path(text(spec,'model'),'models','glb')
            if not isinstance(spec['bytes'],int) or isinstance(spec['bytes'],bool) or spec['bytes'] < 1 or not re.fullmatch(r'[a-f0-9]{64}',text(spec,'sha256')): raise ValueError('Invalid speculative model identity')
    if not isinstance(s['images'],list) or not s['images']: raise ValueError('Missing images')
    if 'assemblyImages' in s and (not isinstance(s['assemblyImages'],list) or not s['assemblyImages']): raise ValueError('Invalid assembly images')
    for image in s['images'] + s.get('assemblyImages', []):
        path(text(image,'src'),'concepts','png|jpg|jpeg')
        text(image,'alt'); text(image,'caption')
        if 'width' in image or 'height' in image:
            if any(type(image.get(k)) is not int or image[k] <= 0 for k in ('width', 'height')): raise ValueError('Invalid image dimensions')
if data.get('default') not in ids: raise ValueError('Missing default')
s = next(x for x in data['studies'] if x['id'] == data['default']); v = s['variants'][0]
def lis(items): return ''.join(f'<li>{e(x)}</li>' for x in items)
def figures(items):
    rows=[]
    for x in items:
        size=f' width="{x["width"]}" height="{x["height"]}"' if 'width' in x else ''
        rows.append(f'<figure><a href="{e(x["src"])}"><img src="{e(x["src"])}" alt="{e(x["alt"])}"{size} loading="lazy"></a><figcaption>{e(x["caption"])} <a href="{e(x["src"])}">Open full size</a></figcaption></figure>')
    return ''.join(rows)
options = ''.join(f'<option value="{e(x["id"])}"{" selected" if x is s else ""}>{e(x["title"])}</option>' for x in data['studies'])
focus = s.get('focus')
camera_target = ' '.join(f'{x}m' for x in focus['target']) if focus else 'auto auto auto'
camera_orbit = f"{focus['orbit'][0]}deg {focus['orbit'][1]}deg {focus['orbit'][2]}m" if focus else '-35deg 45deg 110%'
assembly_images = s.get('assemblyImages', [])
assembly_selector = ''.join(f'<option value="{i}">Step {i+1}</option>' for i in range(len(assembly_images)))
variants = ''.join(f'<option value="{e(x["id"])}">{e(x["label"])}</option>' for x in s['variants'])
links = ''.join(f'<li>{e(x["title"])}: ' + ' · '.join(f'<a href="{e(y["model"])}" download>{e(y["label"])} baseline</a>' + (f' · <a href="{e(y["speculation"]["model"])}" download>{e(y["label"])} with speculative closet estimate</a>' if 'speculation' in y else '') for y in x['variants']) + '</li>' for x in data['studies'])
# Escaping '<' prevents script end tags in valid JSON strings.
embedded = json.dumps(data,ensure_ascii=True).replace('<',r'\u003c')
resources = """<div class="context"><section><h2>A CNC-first kit</h2><p>The aim is to make precision come from the parts: flat-profiled ribs, cabinet-like storage modules, locating panels and layered, separately painted artwork. Numbered parts, screw marks, timber-positioning templates and joinery coupons belong in the detailed design after a concept is chosen.</p><p>Some bevels, edge holes and angled drilling may still need secondary operations. The concept models are not cutting files. A thicker panel or an attractive assembly sequence does not establish strength.</p><p><a href="https://www.shopsabre.com/application/cabinets-furniture/">ShopSabre cabinet-making examples</a> and the <a href="https://www.wikihouse.cc/guides/manufacturing">WikiHouse manufacturing guide</a> show relevant fabrication precedents. Their engineering does not transfer to this playhouse.</p><p>Support sizing, connections, floor capacity, fall barriers, entrapment and anchorage still require physical checks and engineering review. Ceiling attachments are not assumed to support occupants. Assembly stages show order and intent, not an approved construction procedure.</p></section><section><h2>Buy the soft parts</h2><p>The cockpit study uses a purchasable cushion envelope instead of custom upholstery: <a href="https://www.ikea.com/us/en/p/duvholmen-inner-seat-pad-outdoor-white-40391855/">IKEA DUVHOLMEN, 24⅜ × 24⅜ × 4¾ inches</a>, with a <a href="https://www.ikea.com/us/en/p/froesoen-duvholmen-seat-pad-outdoor-beige-s69583905/">purchased FRÖSÖN cover</a>. Confirm the finished sample, retention and compressed thickness before detailing the seat and barriers.</p><p><a href="https://www.cushionsource.com/product/bench-cushion-custom">Cushion Source finished bench cushions</a> are another route if supplier-made dimensions suit the selected design better. No owner sewing is assumed. Product research checked December 7, 2026; stock and final configuration need confirmation.</p><h2>Play inside the playhouse</h2><p>Mission controls, a pretend kitchen or science bench, figure shelves and toy bins give the structure uses beyond its theme. A removable console can reserve space for real buttons, joysticks and service access. Game software, electrical details and wire routing are later work.</p></section></div>"""
page = f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="Compare provisional indoor playhouse concepts."><title>Playhouse concepts · Makerspace</title><link rel="icon" href="../assets/mark.svg" type="image/svg+xml"><link rel="stylesheet" href="../assets/style.css"><script type="module" src="../assets/vendor/model-viewer.min.js"></script><script type="module" src="../assets/concepts.js"></script></head>
<body><a class="skip" href="#main">Skip to concepts</a><header class="topbar"><nav class="nav wrap" aria-label="Main"><a class="identity" href="../"><img src="../assets/mark.svg" alt="" width="38" height="38">Makerspace</a><div class="navlinks"><a href="../">Projects</a><a href="./">Room model</a><a href="concepts.html" aria-current="page">Concepts</a><a class="repo-link" href="https://github.com/GeoffMillerAZ/makerspace">GitHub ↗</a></div></nav></header>
<main id="main" class="wrap"><nav class="breadcrumb" aria-label="Breadcrumb"><a href="../">Projects</a><span aria-hidden="true">/</span><a href="./">Playhouse</a><span aria-hidden="true">/</span><span aria-current="page">Concepts</span></nav><header class="project-header"><div><p class="eyebrow">Playhouse / design alternatives</p><h1>Compare concepts</h1><p>Explore proposed structures, appearances and tradeoffs. Dimensions and clearances are provisional and require physical verification.</p></div><span class="badge pending">Feasibility study / Not engineered</span></header>
<div class="workspace"><div class="viewer-column"><section class="viewer-panel" aria-labelledby="viewer-heading"><div class="viewer-top"><h2 id="viewer-heading">{e(s['title'])}</h2><span>CONCEPT STUDY</span></div><div class="model-stage"><model-viewer id="concept-model" src="{e(v['model'])}" alt="{e(s['description'])}" camera-controls touch-action="pan-y" interaction-prompt="none" environment-image="neutral" exposure="1" shadow-intensity="0" camera-target="{e(camera_target)}" camera-orbit="{e(camera_orbit)}" min-camera-orbit="auto 0deg 5%" max-camera-orbit="auto 175deg 250%" field-of-view="35deg" aria-describedby="model-help"></model-viewer><div class="loading" id="loading" role="status"><div><span id="loading-text">Loading the concept model…</span><progress id="load-progress" max="1" value="0" aria-label="Model download progress"></progress></div></div><span class="stage-tag">FEASIBILITY STUDY / NOT ENGINEERED</span></div><div class="viewer-controls" role="group" aria-label="Model view"><button class="view-button" type="button" data-view="detail" aria-pressed="{str(bool(focus)).lower()}"{' hidden' if not focus else ''}>Playhouse</button><button class="view-button" type="button" data-view="overview" aria-pressed="{str(not bool(focus)).lower()}">Room overview</button><button class="view-button" type="button" data-view="top" aria-pressed="false">Top</button><button class="view-button" type="button" data-view="front" aria-pressed="false">Front</button><button class="view-button" type="button" data-view="side" aria-pressed="false">Side</button><button class="view-button" type="button" id="reset-view">Reset view</button><button class="view-button fullscreen" type="button" id="fullscreen">Expand</button></div><p class="hint" id="model-help">Drag to orbit · Scroll or pinch to zoom · Right-drag or two fingers to pan · Focus the model and use arrow keys to rotate</p></section><p class="viewer-note" id="variant-note">{e(v['note'])}</p></div>
<aside class="sidebar"><section class="side-section"><h2>Concept and appearance</h2><label for="concept">Concept</label><select id="concept">{options}</select><label class="concept-label" for="variant">Appearance</label><select id="variant">{variants}</select><div class="closet-control" id="closet-control"{' hidden' if 'speculation' not in v else ''}><label for="closet-estimate"><input type="checkbox" id="closet-estimate" disabled> Show unscanned TV-wall closet estimate</label><p>This is the additional closet left of the original TV. The door is confirmed; its interior is speculative and still needs a scan.</p></div><p class="revision-copy" id="concept-description">{e(s['description'])}</p><a class="button secondary" id="download-model" href="{e(v['model'])}" download>Download selected GLB ↓</a><dl class="concept-facts"><div><dt>Placement</dt><dd id="placement">{e(s['placement'])}</dd></div><div><dt>Footprint</dt><dd id="footprint">{e(s['footprint'])}</dd></div><div><dt>Access</dt><dd id="access">{e(s['access'])}</dd></div><div><dt>Headroom</dt><dd id="headroom">{e(s['headroom'])}</dd></div><div><dt>Model</dt><dd id="geometry">{e(v['geometry'])} · {v['bytes']/1048576:.1f} MiB</dd></div></dl><p class="quiet" id="concept-status" role="status"></p><a href="./">View the room model →</a></section><section class="side-section concept-lists"><h2>Features</h2><ul id="features">{lis(s['features'])}</ul><h2>Tradeoffs</h2><ul id="tradeoffs">{lis(s['tradeoffs'])}</ul></section></aside></div>
<div class="context"><section><h2>Plan and elevations</h2><div class="concept-images" id="concept-images">{figures(s['images'])}</div></section><section><h2>Assembly strategy</h2><ul id="assembly">{lis(s['assembly'])}</ul><div id="assembly-steps"{' hidden' if not assembly_images else ''}><label for="assembly-step">Assembly step</label><select id="assembly-step">{assembly_selector}</select><div class="concept-images" id="assembly-images">{figures(assembly_images)}</div></div><details class="download-list"><summary>All concept downloads</summary><p>Download any published concept or its optional closet estimate.</p><ul>{links}</ul></details></section></div>{resources}</main><footer class="footer wrap"><a href="./">← Room model</a><span>Proposed designs / Verify dimensions and engineering before building</span><a href="https://github.com/GeoffMillerAZ/makerspace">Project source ↗</a></footer><script type="application/json" id="concept-data">{embedded}</script></body></html>'''
output.write_text(page)
