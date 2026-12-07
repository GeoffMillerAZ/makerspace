const viewer = document.querySelector('#room-model');
const loading = document.querySelector('#loading');
const loadText = document.querySelector('#loading-text');
const progress = document.querySelector('#load-progress');
const selector = document.querySelector('#revision');
const revisionStatus = document.querySelector('#revision-status');
const localStatus = document.querySelector('#local-status');
const download = document.querySelector('#download-model');
let localURL;
let loadTimer;
const views = {overview: '-35deg 45deg 110%', top: '0deg 0deg 110%', front: '0deg 90deg 110%', side: '90deg 90deg 110%'};

function setView(name) {
  viewer.cameraTarget = 'auto auto auto';
  viewer.cameraOrbit = views[name];
  viewer.fieldOfView = '35deg';
  viewer.jumpCameraToGoal?.();
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === name)));
}
function waiting() {
  clearTimeout(loadTimer);
  loading.hidden = false;
  loading.classList.remove('error');
  loadText.textContent = 'Loading the room model…';
  progress.hidden = false;
  progress.value = 0;
  document.querySelector('#retry-model')?.remove();
  loadTimer = setTimeout(() => failure('The model is taking longer than expected. You can retry or download the GLB.'), 45000);
}
function failure(message = 'The 3D model could not be displayed. Try again or download the GLB to open it in a 3D application.') {
  clearTimeout(loadTimer);
  loading.hidden = false;
  loading.classList.add('error');
  loadText.textContent = message;
  progress.hidden = true;
  if (!document.querySelector('#retry-model')) {
    const retry = document.createElement('button');
    retry.id = 'retry-model'; retry.className = 'button secondary'; retry.textContent = 'Retry model';
    retry.addEventListener('click', () => {
      const src = viewer.src;
      viewer.removeAttribute('src');
      waiting();
      requestAnimationFrame(() => { viewer.src = src; });
    });
    loading.append(retry);
  }
}
viewer.addEventListener('progress', e => { progress.value = e.detail.totalProgress; });
viewer.addEventListener('load', () => { clearTimeout(loadTimer); loading.hidden = true; setView('overview'); });
viewer.addEventListener('error', () => failure());
viewer.addEventListener('camera-change', e => {
  if (e.detail.source === 'user-interaction') document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', 'false'));
});
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
document.querySelector('#reset-view').addEventListener('click', () => setView('overview'));
const full = document.querySelector('#fullscreen');
if (!document.fullscreenEnabled) full.hidden = true;
full.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.querySelector('.viewer-panel').requestFullscreen();
  } catch { revisionStatus.textContent = 'Full screen is unavailable. Use the view controls to explore the model.'; }
});
document.addEventListener('fullscreenchange', () => { full.textContent = document.fullscreenElement ? 'Exit full screen' : 'Expand'; });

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
      const published = data.revisions.some(r => r.phase === li.dataset.phase);
      li.classList.toggle('done', published);
      const active = !published && data.work?.phase === li.dataset.phase;
      li.classList.toggle('active', active);
      const state = data.work?.status === 'blocked' ? 'Paused at a modeling issue' : data.work?.status === 'review' ? 'Model under review' : 'In progress · Model not yet published';
      li.querySelector('span').textContent = published ? 'Published for review' : active ? state : 'Planned · Not modeled yet';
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
    revisionStatus.textContent = 'Revision history is unavailable. The original scan and its download remain available.';
  }
}
document.querySelector('#local-model').addEventListener('change', async e => {
  const file = e.target.files[0]; if (!file) return;
  const header = new DataView(await file.slice(0, 12).arrayBuffer());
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
  } catch { localStatus.textContent = 'Choose an uncompressed, self-contained GLB with embedded geometry and images. The current model is unchanged.'; return; }
  const previous = localURL; localURL = URL.createObjectURL(file);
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
window.addEventListener('pagehide', () => { clearTimeout(loadTimer); if (localURL) URL.revokeObjectURL(localURL); });
waiting();
loadRevisions();
customElements.whenDefined('model-viewer').then(() => { if (viewer.loaded) { clearTimeout(loadTimer); loading.hidden = true; } });
