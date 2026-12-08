export const directions = Object.freeze({
  Front: {axis: 'z', sign: 1, opposite: 'Back'},
  Back: {axis: 'z', sign: -1, opposite: 'Front'},
  Left: {axis: 'x', sign: -1, opposite: 'Right'},
  Right: {axis: 'x', sign: 1, opposite: 'Left'},
  Top: {axis: 'y', sign: 1, opposite: 'Bottom'},
  Bottom: {axis: 'y', sign: -1, opposite: 'Top'}
});

export function flipSection({direction, percent}) {
  return {direction: directions[direction].opposite, percent: 100 - percent};
}

export function sectionPlane(bounds, direction, percent) {
  const {axis, sign} = directions[direction];
  const near = (sign > 0 ? bounds.max : bounds.min)[axis];
  const far = (sign > 0 ? bounds.min : bounds.max)[axis];
  return {axis, sign, position: near + (far - near) * percent / 100};
}

export function draggedPercent(start, deltaX, deltaY, travelX, travelY) {
  const delta = (deltaX * travelX + deltaY * travelY) / (travelX ** 2 + travelY ** 2);
  return Math.min(100, Math.max(0, Math.round(start + 100 * delta)));
}

function snapshotCamera(viewer) {
  if (!viewer.loaded) return null;
  const {theta, phi, radius} = viewer.getCameraOrbit();
  const {x, y, z} = viewer.getCameraTarget();
  return {theta, phi, radius, x, y, z, fov: viewer.getFieldOfView()};
}

export function createSectionControls(viewer, onOrbit) {
  const stage = viewer.closest('.model-stage');
  const panel = viewer.closest('.viewer-panel');
  const toolbar = panel.querySelector('.viewer-controls');
  const modelHelp = panel.querySelector('#model-help');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'view-button section-toggle';
  toggle.textContent = 'Section cut';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'section-controls');
  toolbar.append(toggle);

  const tools = document.createElement('section');
  tools.id = 'section-controls';
  tools.className = 'section-tools';
  tools.setAttribute('aria-label', 'Section cut controls');
  tools.hidden = true;
  tools.innerHTML = `
    <div class="section-fields">
      <label class="section-field">Cut from
        <select id="section-direction">${Object.keys(directions).map(name => `<option>${name}</option>`).join('')}</select>
      </label>
      <div class="section-field section-depth">
        <div><label for="section-depth">Cut depth</label> <output for="section-depth" aria-hidden="true"></output></div>
        <input id="section-depth" type="range" min="0" max="100" step="1" aria-describedby="section-help">
      </div>
      <div class="section-actions">
        <button type="button" class="view-button" id="section-flip">Flip side</button>
        <button type="button" class="view-button" id="section-reset">Restore whole model</button>
        <label class="section-plane-option"><input type="checkbox" id="section-show-plane" checked> Show plane</label>
      </div>
    </div>
    <p class="section-help" id="section-help">Drag the blue handle or use the slider to move the plane. Drag elsewhere to orbit. Cuts are temporary and can leave open surfaces.</p>
    <p class="section-status" role="status"></p>
    <button type="button" class="view-button" id="section-retry" hidden>Retry section cut</button>`;
  toolbar.after(tools);

  const select = tools.querySelector('select');
  const range = tools.querySelector('input[type=range]');
  const percentLabel = tools.querySelector('output');
  const showPlane = tools.querySelector('input[type=checkbox]');
  const status = tools.querySelector('[role=status]');
  const retry = tools.querySelector('#section-retry');
  let settings = {direction: 'Top', percent: 50, showPlane: true};
  let active = false;
  let view = {name: 'overview'};
  let inspection;
  let pending;
  let requestedSource;

  function currentSource() {
    return viewer.src === undefined ? viewer.getAttribute('src') : viewer.src;
  }

  function update(next) {
    settings = {...settings, ...next};
    select.value = settings.direction;
    range.value = settings.percent;
    range.setAttribute('aria-valuetext', `${settings.percent}%`);
    percentLabel.value = `${settings.percent}%`;
    showPlane.checked = settings.showPlane;
    inspection?.setCut(settings);
  }

  function showSection(show) {
    stage.classList.toggle('showing-section', show);
    modelHelp.hidden = show;
  }

  function release() {
    if (pending) {
      clearTimeout(pending.timeout);
      pending.request.abort();
    }
    pending = undefined;
    inspection?.dispose();
    inspection = undefined;
    showSection(false);
  }

  function failed() {
    release();
    status.textContent = 'Section cut is unavailable. The standard viewer is active.';
    retry.hidden = false;
  }

  async function load(camera = null) {
    release();
    retry.hidden = true;
    const src = requestedSource = currentSource();
    if (!src) {
      status.textContent = 'Choose a model to start a section cut.';
      return;
    }
    status.textContent = 'Loading section cut…';
    const request = new AbortController();
    const timeout = setTimeout(() => {
      if (pending?.request === request) failed();
    }, 45000);
    pending = {request, timeout};
    const initialView = view;
    try {
      const {openSection} = await import('./section-viewer.js');
      if (request.signal.aborted) return;
      const next = await openSection(stage, src, request.signal, {
        label: viewer.alt === undefined ? viewer.getAttribute('alt') : viewer.alt,
        move: percent => update({percent}),
        orbit: onOrbit,
        lost: failed
      });
      if (pending?.request !== request || currentSource() !== src) {
        next.dispose();
        return;
      }
      inspection = next;
      inspection.setView(view, view === initialView ? camera : null);
      update();
      showSection(true);
      status.textContent = '';
      pending = undefined;
    } catch {
      if (pending?.request === request) failed();
    } finally {
      clearTimeout(timeout);
    }
  }

  function refreshSource() {
    if (active && requestedSource !== currentSource()) load();
  }

  viewer.addEventListener('progress', refreshSource);
  viewer.addEventListener('load', refreshSource);
  viewer.addEventListener('error', refreshSource);
  function close() {
    active = false;
    release();
    tools.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.textContent = 'Section cut';
  }

  toggle.addEventListener('click', () => {
    if (active) {
      close();
      return;
    }
    active = true;
    tools.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    toggle.textContent = 'Close section cut';
    update({direction: 'Top', percent: 50, showPlane: true});
    load(snapshotCamera(viewer));
  });
  select.addEventListener('change', () => update({direction: select.value}));
  range.addEventListener('input', () => update({percent: range.valueAsNumber}));
  showPlane.addEventListener('change', () => update({showPlane: showPlane.checked}));
  tools.querySelector('#section-flip').addEventListener('click', () => update(flipSection(settings)));
  tools.querySelector('#section-reset').addEventListener('click', () => update({percent: 0}));
  retry.addEventListener('click', () => {
    toggle.focus();
    load(snapshotCamera(viewer));
  });

  return {
    sourceWillChange() {
      if (!active) return;
      release();
      requestedSource = undefined;
      queueMicrotask(refreshSource);
    },
    setView(name, detail) {
      view = {name, detail};
      inspection?.setView(view);
    },
    close
  };
}
