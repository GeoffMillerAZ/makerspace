export function createStage(viewer, status, loadingMessage = 'Loading the room model…') {
const loading = document.querySelector('#loading');
const loadText = document.querySelector('#loading-text');
const progress = document.querySelector('#load-progress');
let loadTimer;
let detail = null;
const views = {overview: '-35deg 45deg 110%', top: '0deg 0deg 110%', front: '0deg 90deg 110%', side: '90deg 90deg 110%'};

function setView(name) {
  if (name === 'detail' && detail) {
    viewer.cameraTarget = detail.target.map(value => `${value}m`).join(' ');
    viewer.cameraOrbit = `${detail.orbit[0]}deg ${detail.orbit[1]}deg ${detail.orbit[2]}m`;
  } else {
    name = name === 'detail' ? 'overview' : name;
    viewer.cameraTarget = 'auto auto auto';
    viewer.cameraOrbit = views[name];
  }
  viewer.fieldOfView = '35deg';
  viewer.jumpCameraToGoal?.();
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === name)));
}
function waiting() {
  clearTimeout(loadTimer);
  loading.hidden = false;
  loading.classList.remove('error');
  loadText.textContent = loadingMessage;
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
function configureDetail(focus) {
  detail = focus ?? null;
  const button = document.querySelector('[data-view=detail]');
  if (button) button.hidden = !detail;
}
function preferredView() { setView(detail ? 'detail' : 'overview'); }
viewer.addEventListener('progress', e => { progress.value = e.detail.totalProgress; });
viewer.addEventListener('load', () => { clearTimeout(loadTimer); loading.hidden = true; preferredView(); });
viewer.addEventListener('error', () => failure());
viewer.addEventListener('camera-change', e => {
  if (e.detail.source === 'user-interaction') document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', 'false'));
});
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
document.querySelector('#reset-view').addEventListener('click', preferredView);
const full = document.querySelector('#fullscreen');
if (!document.fullscreenEnabled) full.hidden = true;
full.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.querySelector('.viewer-panel').requestFullscreen();
  } catch { status.textContent = 'Full screen is unavailable. Use the view controls to explore the model.'; }
});
document.addEventListener('fullscreenchange', () => { full.textContent = document.fullscreenElement ? 'Exit full screen' : 'Expand'; });

customElements.whenDefined('model-viewer').then(() => { if (viewer.loaded) { clearTimeout(loadTimer); loading.hidden = true; } });
return { waiting, setView, configureDetail, preferredView, dispose: () => clearTimeout(loadTimer) };
}
