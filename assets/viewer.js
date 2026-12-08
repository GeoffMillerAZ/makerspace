import { createStage } from './model-stage.js';
const viewer = document.querySelector('#room-model');
const selector = document.querySelector('#revision');
const revisionStatus = document.querySelector('#revision-status');
const localStatus = document.querySelector('#local-status');
const download = document.querySelector('#download-model');
let localURL;
const { waiting, setView, dispose } = createStage(viewer, revisionStatus);

function modelURL(path) {
  const url = new URL(path, location.href);
  const root = new URL('../assets/models/', location.href);
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname) || !url.pathname.endsWith('.glb') || url.search || url.hash) throw new Error('Invalid model path');
  return url.href;
}
function validate(data) {
  if (data.schemaVersion !== 1 || !Array.isArray(data.revisions) || !data.revisions.length) throw new Error('Invalid progress data');
  const ids = new Set();
  for (const r of data.revisions) {
    if (!r || !/^[a-z0-9-]+$/.test(r.id) || ids.has(r.id) || !Number.isInteger(r.number) || r.number < 1 || !Number.isInteger(r.bytes) || r.bytes < 1) throw new Error('Invalid revision');
    for (const k of ['title', 'date', 'description', 'note', 'tag', 'heading', 'geometry', 'furniture']) if (typeof r[k] !== 'string' || !r[k].trim()) throw new Error('Missing revision detail');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !/^[a-f0-9]{64}$/.test(r.sha256)) throw new Error('Missing model identity');
    modelURL(r.model); ids.add(r.id);
  }
  if (!ids.has(data.latest)) throw new Error('Missing latest revision');
  if (data.work && (!['room-shell', 'furniture', 'layout'].includes(data.work.phase) || !['in-progress', 'blocked', 'review'].includes(data.work.status) || typeof data.work.summary !== 'string' || !Number.isFinite(Date.parse(data.work.updatedAt)))) throw new Error('Invalid work status');
  return data;
}
function showRevision(r) {
  localStatus.textContent = '';
  document.querySelector('#local-model').value = '';
  selector.value = r.id;
  const number = String(r.number).padStart(3, '0');
  document.querySelector('#revision-code').textContent = `REV ${number} / ${r.title.toUpperCase()}`;
  document.querySelector('#viewer-heading').textContent = r.heading;
  document.querySelector('#stage-tag').textContent = r.tag;
  document.querySelector('#viewer-note').textContent = r.note;
  document.querySelector('#revision-date').textContent = `${r.date} / PUBLISHED`;
  document.querySelector('#revision-description').textContent = r.description;
  document.querySelector('#model-size').textContent = `${(r.bytes / 1048576).toFixed(1)} MiB · GLB`;
  document.querySelector('#model-geometry').textContent = r.geometry;
  document.querySelector('#model-furniture').textContent = r.furniture;
  viewer.alt = r.description;
  document.querySelector('.project-header .badge').textContent = `${r.title} · Published for review`;
  download.href = modelURL(r.model);
  download.download = r.id + '.glb';
  download.textContent = 'Download this model ↓';
  if (viewer.src !== download.href) { waiting(); viewer.src = download.href; }
  setView('overview');
  const url = new URL(location.href); url.searchParams.set('revision', r.id); history.replaceState(null, '', url);
}
async function loadRevisions() {
  try {
    const res = await fetch('progress.json', {cache: 'no-cache'});
    if (!res.ok) throw new Error('Unavailable progress file');
    const data = validate(await res.json());
    for (const li of document.querySelectorAll('.milestones li[data-phase]')) {
      const published = data.revisions.some(r => r.phase === li.dataset.phase) || (li.dataset.phase === 'layout' && data.concepts === 'concepts.html');
      li.classList.toggle('done', published);
      const active = !published && data.work?.phase === li.dataset.phase;
      li.classList.toggle('active', active);
      const state = data.work?.status === 'blocked' ? 'Paused at a modeling issue' : data.work?.status === 'review' ? 'Model under review' : 'In progress · Model not yet published';
      li.querySelector('span').textContent = published ? 'Published for review' : li.dataset.phase === 'capture' ? 'Local reference · Not on site' : active ? state : 'Planned · Not modeled yet';
    }
    if (data.work) {
      const message = document.createElement('p');
      message.className = 'revision-copy';
      message.textContent = `${data.work.summary} Updated ${new Date(data.work.updatedAt).toLocaleString()}.`;
      document.querySelector('.milestones').after(message);
    }
    selector.replaceChildren(...data.revisions.map(r => new Option(`${String(r.number).padStart(3, '0')} · ${r.title}`, r.id)));
    const wanted = new URL(location.href).searchParams.get('revision');
    const selected = data.revisions.find(r => r.id === wanted) ?? data.revisions.find(r => r.id === data.latest);
    if (wanted && wanted !== selected.id) revisionStatus.textContent = 'That revision is unavailable. Showing the latest published model.';
    showRevision(selected);
    selector.addEventListener('change', () => showRevision(data.revisions.find(r => r.id === selector.value)));
    const list = document.querySelector('#revision-log'); list.replaceChildren();
    for (const r of [...data.revisions].reverse()) {
      const li = document.createElement('li'), strong = document.createElement('strong'), time = document.createElement('time'), p = document.createElement('p');
      strong.textContent = `${String(r.number).padStart(3, '0')} · ${r.title}`; time.dateTime = r.date; time.textContent = r.date; p.textContent = r.description;
      li.append(strong, time, p); list.append(li);
    }
  } catch {
    revisionStatus.textContent = 'Revision history is unavailable. The model shown and its download remain available.';
  }
}
document.querySelector('#local-model').addEventListener('change', async e => {
  const file = e.target.files[0]; if (!file) return;
  const header = new DataView(await file.slice(0, 12).arrayBuffer());
  if (e.target.files[0] !== file) return;
  if (!/\.glb$/i.test(file.name) || file.size < 20 || file.size > 100 * 1048576 || header.byteLength < 12 || header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2 || header.getUint32(8, true) !== file.size) {
    localStatus.textContent = 'Choose a valid GLB 2.0 file smaller than 100 MiB. The current model is unchanged.'; return;
  }
  // The viewer accepts self-contained GLBs only; reject external resources before loading.
  const chunk = new DataView(await file.slice(12, 20).arrayBuffer());
  const jsonSize = chunk.getUint32(0, true);
  try {
    if (chunk.getUint32(4, true) !== 0x4e4f534a || jsonSize > 8 * 1048576 || jsonSize + 20 > file.size) throw new Error();
    const json = JSON.parse(await file.slice(20, 20 + jsonSize).text());
    if ((json.extensionsUsed ?? []).some(x => ['KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'KHR_texture_basisu'].includes(x))) throw new Error();
    if ([...(json.buffers ?? []), ...(json.images ?? [])].some(x => x.uri && !x.uri.startsWith('data:'))) throw new Error();
  } catch {
    if (e.target.files[0] === file) localStatus.textContent = 'Choose an uncompressed, self-contained GLB with embedded geometry and images. The current model is unchanged.';
    return;
  }
  if (e.target.files[0] !== file) return;
  const previous = localURL; localURL = URL.createObjectURL(file);
  viewer.alt = `Local preview: ${file.name}. This model has not been published or reviewed.`;
  waiting(); viewer.src = localURL;
  if (previous) URL.revokeObjectURL(previous);
  document.querySelector('#revision-code').textContent = 'LOCAL PREVIEW / NOT PUBLISHED';
  document.querySelector('#viewer-heading').textContent = file.name;
  document.querySelector('#stage-tag').textContent = 'LOCAL FILE / NOT UPLOADED';
  document.querySelector('#viewer-note').textContent = 'This file is visible only in your current browser tab. Choose a published revision to return to the project.';
  download.href = localURL; download.download = file.name; download.textContent = 'Download local model ↓';
  localStatus.textContent = 'Local file open. Nothing was uploaded.';
  selector.selectedIndex = -1;
});
window.addEventListener('pagehide', event => { dispose(); if (localURL && !event.persisted) URL.revokeObjectURL(localURL); });
waiting();
loadRevisions();
