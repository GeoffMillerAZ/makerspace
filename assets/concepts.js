import { createStage } from './model-stage.js';

const viewer = document.querySelector('#concept-model');
const status = document.querySelector('#concept-status');
const concept = document.querySelector('#concept');
const variant = document.querySelector('#variant');
const closet = document.querySelector('#closet-estimate');
let closetWanted = false;
let assemblyTimer;
const { waiting, configureDetail, preferredView, dispose } = createStage(viewer, status, 'Loading the concept model…');
const byId = id => document.getElementById(id);
const assemblyPlay = byId('assembly-play');
const assemblyPosition = byId('assembly-position');
const validText = value => typeof value === 'string' && value.trim().length > 0;
const validId = value => validText(value) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
function asset(path, folder, extension) {
  if (typeof path !== 'string' || !new RegExp(`^\\.\\./assets/${folder}/[A-Za-z0-9_-]+\\.(?:${extension})$`).test(path)) throw new Error('Invalid asset');
  const url = new URL(path, location.href);
  if (url.origin !== location.origin) throw new Error('Invalid origin');
  return url.href;
}
function validate(data) {
  if (data?.schemaVersion !== 1 || !Array.isArray(data.studies) || !data.studies.length) throw new Error('Invalid studies');
  const ids = new Set();
  for (const s of data.studies) {
    if (!validId(s.id) || ids.has(s.id) || !['title','description','placement','footprint','access','headroom'].every(k => validText(s[k]))) throw new Error('Invalid study');
    ids.add(s.id);
    if (s.focus !== undefined) {
      const f = s.focus;
      const vector = x => Array.isArray(x) && x.length === 3 && x.every(Number.isFinite);
      if (!f || !vector(f.target) || !vector(f.orbit) || f.orbit[1] < 0 || f.orbit[1] > 175 || f.orbit[2] <= 0) throw new Error('Invalid focus');
    }
    for (const k of ['features','tradeoffs','assembly']) if (!Array.isArray(s[k]) || !s[k].length || !s[k].every(validText)) throw new Error('Invalid detail');
    if (!Array.isArray(s.variants) || !s.variants.length || !Array.isArray(s.images) || !s.images.length) throw new Error('Missing assets');
    const variants = new Set();
    for (const v of s.variants) {
      if (!validId(v.id) || variants.has(v.id) || !['label','geometry','note'].every(k => validText(v[k])) || !Number.isSafeInteger(v.bytes) || v.bytes < 1 || !/^[a-f0-9]{64}$/.test(v.sha256)) throw new Error('Invalid variant');
      variants.add(v.id); asset(v.model, 'models', 'glb');
      if (v.speculation !== undefined) {
        const spec = v.speculation;
        if (!spec || !['geometry','note'].every(k => validText(spec[k])) || !Number.isSafeInteger(spec.bytes) || spec.bytes < 1 || !/^[a-f0-9]{64}$/.test(spec.sha256)) throw new Error('Invalid speculative model');
        asset(spec.model, 'models', 'glb');
      }
    }
    if (s.assemblyImages !== undefined && (!Array.isArray(s.assemblyImages) || !s.assemblyImages.length)) throw new Error('Invalid assembly frames');
    for (const image of [...s.images, ...(s.assemblyImages ?? [])]) {
      if (!validText(image.alt) || !validText(image.caption)) throw new Error('Invalid image');
      if (('width' in image || 'height' in image) && !['width','height'].every(k => Number.isSafeInteger(image[k]) && image[k] > 0)) throw new Error('Invalid image dimensions');
      asset(image.src, 'concepts', 'png|jpg|jpeg');
    }
  }
  if (!ids.has(data.default)) throw new Error('Invalid default');
  return data;
}
function list(id, values) {
  byId(id).replaceChildren(...values.map(value => { const li = document.createElement('li'); li.textContent = value; return li; }));
}
function show(study, appearance) {
  stopAssembly();
  configureDetail(study.focus);
  concept.value = study.id;
  variant.replaceChildren(...study.variants.map(v => new Option(v.label, v.id)));
  variant.value = appearance.id;
  byId('viewer-heading').textContent = study.title;
  byId('concept-description').textContent = study.description;
  for (const key of ['placement','footprint','access','headroom']) byId(key).textContent = study[key];
  const hasEstimate = Boolean(appearance.speculation);
  const showingEstimate = hasEstimate && closetWanted;
  byId('closet-control').hidden = !hasEstimate;
  closet.disabled = !hasEstimate;
  closet.checked = showingEstimate;
  const model = showingEstimate ? appearance.speculation : appearance;
  byId('variant-note').textContent = model.note;
  byId('geometry').textContent = `${model.geometry} · ${(model.bytes / 1048576).toFixed(1)} MiB`;
  for (const key of ['features','tradeoffs','assembly']) list(key, study[key]);
  const makeFigure = image => {
    const figure = document.createElement('figure'), img = document.createElement('img'), caption = document.createElement('figcaption'), link = document.createElement('a');
    img.src = asset(image.src, 'concepts', 'png|jpg|jpeg'); img.alt = image.alt; img.loading = 'lazy';
    if (image.width) { img.width = image.width; img.height = image.height; }
    link.href = img.src; link.append(img); caption.append(document.createTextNode(image.caption + ' '));
    const fullSize = document.createElement('a'); fullSize.href = img.src; fullSize.textContent = 'Open full size'; caption.append(fullSize);
    figure.append(link, caption); return figure;
  };
  byId('concept-images').replaceChildren(...study.images.map(makeFigure));
  const frames = study.assemblyImages ?? [];
  byId('assembly-steps').hidden = !frames.length;
  byId('assembly-step').replaceChildren(...frames.map((_, i) => new Option(`Step ${i + 1}`, String(i))));
  byId('assembly-step').disabled = !frames.length;
  byId('assembly-images').replaceChildren(...frames.map(makeFigure));
  if (assemblyPlay) assemblyPlay.hidden = frames.length < 2;
  showAssemblyStep();
  viewer.alt = study.description + (showingEstimate ? ' Includes the speculative interior of the additional TV-wall closet.' : '');
  const download = byId('download-model'); download.href = asset(model.model, 'models', 'glb'); download.download = `${study.id}-${appearance.id}${showingEstimate ? '-closet-estimate' : ''}.glb`;
  download.textContent = showingEstimate ? 'Download GLB with speculative closet ↓' : 'Download selected GLB ↓';
  if (viewer.src !== download.href) { waiting(); viewer.src = download.href; }
  preferredView();
  const url = new URL(location.href); url.searchParams.set('concept', study.id); url.searchParams.set('variant', appearance.id); if (showingEstimate) url.searchParams.set('closet', 'estimate'); else url.searchParams.delete('closet'); history.replaceState(null, '', url);
}
function showAssemblyStep() {
  const index = Number(byId('assembly-step').value);
  const frames = [...byId('assembly-images').children];
  frames.forEach((frame, i) => { frame.hidden = i !== index; });
  if (assemblyPosition) assemblyPosition.textContent = frames.length ? `Step ${index + 1} of ${frames.length}` : '';
}
function stopAssembly() {
  clearInterval(assemblyTimer);
  assemblyTimer = undefined;
  if (assemblyPlay) {
    assemblyPlay.textContent = 'Play build stages';
  }
}
function pauseAssembly() {
  if (assemblyTimer === undefined) return;
  stopAssembly();
  showAssemblyStep();
}
byId('assembly-step').addEventListener('change', () => { stopAssembly(); showAssemblyStep(); });
byId('assembly-images').addEventListener('focusin', pauseAssembly);
assemblyPlay?.addEventListener('click', () => {
  if (assemblyTimer !== undefined) { pauseAssembly(); return; }
  const select = byId('assembly-step');
  if (select.options.length < 2) return;
  const images = [...byId('assembly-images').querySelectorAll('img')];
  images.forEach(img => { img.loading = 'eager'; });
  if (select.selectedIndex === select.options.length - 1) select.selectedIndex = 0;
  showAssemblyStep();
  assemblyPlay.textContent = 'Pause build stages';
  const started = Date.now();
  assemblyTimer = setInterval(() => {
    const next = images[select.selectedIndex + 1];
    const current = images[select.selectedIndex];
    if (!next || [current, next].some(img => (img.complete && !img.naturalWidth) || (!img.complete && Date.now() - started > 45000))) {
      stopAssembly();
      if (assemblyPosition) assemblyPosition.textContent = 'A stage image could not load. Reload or use the individual views.';
      return;
    }
    if (!current.complete || !next.complete) {
      if (assemblyPosition) assemblyPosition.textContent = `Loading step ${select.selectedIndex + (current.complete ? 2 : 1)}…`;
      return;
    }
    select.selectedIndex += 1;
    showAssemblyStep();
    if (select.selectedIndex === select.options.length - 1) stopAssembly();
  }, 2500);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseAssembly(); });
async function init() {
  let data;
  try {
    const response = await fetch('concepts.json', {cache:'no-cache'});
    if (!response.ok) throw new Error('Unavailable manifest');
    data = validate(await response.json());
  } catch {
    status.textContent = 'Live concept data is unavailable. Showing the included published data and downloads.';
    try { data = validate(JSON.parse(byId('concept-data').textContent)); }
    catch { status.textContent = 'Concept data is unavailable. Use the download links below.'; return; }
  }
  concept.replaceChildren(...data.studies.map(s => new Option(s.title, s.id)));
  const params = new URL(location.href).searchParams;
  const requested = params.get('concept');
  const study = data.studies.find(s => s.id === requested) ?? data.studies.find(s => s.id === data.default);
  const requestedVariant = params.get('variant');
  const appearance = study.variants.find(v => v.id === requestedVariant) ?? study.variants[0];
  if ((requested && requested !== study.id) || (requestedVariant && requestedVariant !== appearance.id)) status.textContent += ' That selection is unavailable. Showing an available concept and appearance.';
  const requestedCloset = params.get('closet');
  closetWanted = requestedCloset === 'estimate';
  if (requestedCloset && (requestedCloset !== 'estimate' || !appearance.speculation)) status.textContent += ' That closet estimate is unavailable for this selection.';
  show(study, appearance);
  concept.disabled = false;
  variant.disabled = false;
  document.querySelectorAll('.concept-explore').forEach(link => { link.hidden = false; });
  closet.addEventListener('change', () => { closetWanted = closet.checked; const s = data.studies.find(x => x.id === concept.value); show(s, s.variants.find(v => v.id === variant.value)); });
  concept.addEventListener('change', () => { const s = data.studies.find(x => x.id === concept.value); show(s, s.variants[0]); });
  variant.addEventListener('change', () => { const s = data.studies.find(x => x.id === concept.value); show(s, s.variants.find(v => v.id === variant.value)); });
}
window.addEventListener('pagehide', () => { pauseAssembly(); dispose(); });
waiting(); init();
