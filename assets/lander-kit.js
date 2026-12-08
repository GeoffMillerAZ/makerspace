import {Box3, BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Vector3} from 'three';
import {openSection} from './section-viewer.js';

const byId = id => document.getElementById(id);
const stage = byId('kit-stage');
const phase = byId('kit-phase');
const spread = byId('kit-spread');
const room = byId('kit-room');
const inspectPart = byId('kit-part');
const sheet = byId('kit-sheet');
const status = byId('kit-status');
const explodeMode = byId('kit-explode-mode');
const storage = byId('kit-storage');
const paint = byId('kit-paint');
const phases = [
  ['Floor protection and runners', 'Locate protected bearings and verify the upstairs joists before sizing the runners.', [-.15,-.35,0]],
  ['Paired 2×4 uprights', 'Each upright consists of two separate nominal 2×4s. Keep the assembly square and confirm bearing and connections.', [-.15,-.15,0]],
  ['Deck beams and wall ties', 'Set the beams on the uprights. Check spans, lateral restraint, connections and wall framing before sizing hardware.', [0,.1,.12]],
  ['Deck floor modules', 'Fit the removable deck modules and verify bearing at seams, supported edges and the transfer opening.', [0,.32,.12]],
  ['Stair boxes and landing support', 'Locate the six stair boxes and landing support. Confirm stair footing and floor reactions. These are closed box envelopes.', [-1.1,0,.35]],
  ['Treads and landing surface', 'Fit the tread surfaces and upper landing. Field-check risers, clearance and the transition onto the deck.', [-1.1,.25,.35]],
  ['Fixed stair and cockpit guards', 'Fit the protective side panels, cockpit barriers and handholds. Keep the continuous guard until the stair storage access is engineered.', [-1.4,.36,.35]],
  ['Gate and transfer returns', 'Install the inward gate and its transfer returns. Check the motion and full-size passage before choosing hardware.', [-1.4,.48,.65]],
  ['Planetary habitat panels', 'Fit the lower wall modules around the habitat opening and keep the passage clear.', [.38,.45,0]],
  ['Cockpit hull and nose', 'Set the cockpit facets and projecting trim. Keep the decorative nose and its mounts independent of the guard.', [.4,.7,0]],
  ['Flat rear closure', 'Align the ten rear panels on the common wall-side plane and preserve removable access to the wall ties.', [.4,.6,-.48]],
  ['Canopy, windows and portholes', 'Fit the roof facets and framed glazing. Check panel retention and any barrier role before fabrication.', [.45,1.02,0]],
  ['Cabinets, shelves and stair bins', 'Fit fixed storage first. Use Stair storage cutaway to inspect the three proposed inserts. Their side access remains unresolved.', [1.1,.25,.4]],
  ['Workbench and interior fixtures', 'Fit the fixed workbench and its plywood back. Credit the back as bracing only after its joints and load path are verified.', [1.1,.45,.4]],
  ['Seats and controls', 'Fit the cushions and removable controls. Check reach, seat retention and service access.', [1.2,.68,.55]],
  ['Layered trim and lighting', 'Fit separately painted layers and removable low-voltage lights. Confirm wiring access and clearance.', [.5,1.1,.9]]
];
const lastPhase = phases.length;
const binPhase = 13;
const uprightPhase = 2;
const stockNames = {threeQuarter:'¾ in plywood',half:'½ in plywood'};
const units = length => `${length} mm (${(length / 25.4).toFixed(2)} in)`;
let model;
let updateModel;
let resetView;
let focusPart;
const abort = new AbortController();

function partGeometry(object, cuts, section) {
  object.updateWorldMatrix(true, true);
  const center = object.worldToLocal(new Box3().setFromObject(object).getCenter(new Vector3()));
  const colors = [0xc69453,0xb68146];
  const replacement = new Group();
  object.parent.add(replacement);
  replacement.position.copy(object.position);
  replacement.quaternion.copy(object.quaternion);
  replacement.scale.copy(object.scale);
  object.visible = false;
  for (const cut of cuts) {
    const [width,depth] = section.map(mm => mm/1000);
    const material = new MeshStandardMaterial({color:colors[cut.side === -1 ? 0 : 1],roughness:.78});
    const stud = new Mesh(new BoxGeometry(width,cut.length/1000,depth),material);
    stud.userData.boardSide = cut.side;
    stud.position.copy(center);
    stud.position.x += cut.side * width / 2;
    stud.userData.originalX = stud.position.x;
    replacement.add(stud);
  }
  return replacement;
}

function addOptions(assembly, entries, parts) {
  const trim = new MeshStandardMaterial({color: 0x263443, roughness: .7});
  const lens = new MeshStandardMaterial({color: 0x5be7fa, emissive: 0x22aacc, emissiveIntensity: .75});
  const restraint = new MeshStandardMaterial({color: 0x586b7a, roughness: .85});
  const bin = new MeshStandardMaterial({color: 0x358578, roughness: .8});
  function box(parent, material, size, position) {
    const mesh = new Mesh(new BoxGeometry(...size), material);
    mesh.position.fromArray(position);
    parent.add(mesh);
  }
  function module(id, build) {
    const group = new Group();
    assembly.add(group);
    build(group);
    entries.set(id,group);
  }
  for (const [index,z] of [-.145,-1.042].entries()) {
    module(`R0${index+1}`, group => box(group,restraint,[2.54,.054,.14],[2.125,.027,z]));
  }
  for (const [index,x] of [.91,3.34].entries()) {
    module(`W0${index+1}`, group => box(group,restraint,[.075,.09,.2],[x,1.12,0]));
  }
  const rearFinish = new MeshStandardMaterial({color: 0xb79d73, roughness: .82});
  for (const {id,rearPanel} of parts) {
    if (!rearPanel) continue;
    module(id, group => box(group,rearFinish,
      rearPanel.size.map(mm => mm/1000),rearPanel.center.map(mm => mm/1000)));
  }
  module('C01', group => box(group,restraint,[1.010,.590,.018],[2.328,.316,-.151]));
  module('N01', group => box(group,trim,[.72,.05,.075],[2.133,1.457,-1.545]));
  for (const [index,x] of [1.224,3.019].entries()) {
    module(`N0${index+2}`, group => {
      box(group,trim,[.19,.115,.075],[x,1.425,-1.545]);
      const light = new Mesh(new CylinderGeometry(.036,.036,.014,20),lens);
      light.rotation.x = Math.PI / 2;
      light.position.set(x,1.425,-1.588);
      group.add(light);
    });
  }
  for (const [index,z] of [-1.20,-.96,-.72].entries()) {
    module(`B0${index+1}`, group => {
      const h = [.24,.32,.40][index];
      box(group,bin,[.42,.015,.185],[.32,.08,z]);
      for (const x of [.117,.523]) box(group,bin,[.014,h,.185],[x,.08+h/2,z]);
      for (const offset of [-.086,.086]) box(group,bin,[.42,h,.014],[.32,.08+h/2,z+offset]);
    });
  }
}

function prepare(gltf,data) {
  const nodes = new Map();
  gltf.scene.traverse(object => {
    const index = gltf.parser.associations.get(object)?.nodes;
    if (index !== undefined) nodes.set(index,object);
  });
  const assembly = nodes.get(data.assembly);
  if (!assembly) throw new Error('Assembly root missing');
  const context = gltf.scene.children.filter(object => object !== assembly);
  const entries = new Map();
  for (const part of data.parts) {
    if (part.node === undefined) continue;
    const object = nodes.get(part.node);
    if (!object) throw new Error('Assembly part missing');
    const cuts = data.boards.flat().filter(cut => cut.part === part.id);
    if (part.name.includes('isolation pad')) {
      object.visible = false;
      continue;
    }
    entries.set(part.id, cuts.length ? partGeometry(object,cuts,data.uprightSectionMm) : object);
  }
  addOptions(assembly,entries,data.parts);
  const perPhase = new Map();
  const objects = data.parts.filter(part => !part.name.includes('isolation pad')).map(part => {
    const object = entries.get(part.id);
    if (!object) throw new Error('Proposed part missing');
    const ordinal = perPhase.get(part.phase) ?? 0;
    perPhase.set(part.phase,ordinal+1);
    const toLocal = vector => object.parent.worldToLocal(vector)
      .sub(object.parent.worldToLocal(new Vector3()));
    const motion = toLocal(new Vector3(...phases[part.phase-1][2]));
    const angle = ordinal * 2.399963;
    const radius = Math.min(.8,.12 + Math.sqrt(ordinal)*.145);
    const separate = toLocal(new Vector3(Math.cos(angle)*radius,
      ((ordinal%5)-2)*.11,Math.sin(angle)*radius));
    if (part.id.startsWith('B')) motion.x -= .82;
    return {object,part,motion,separate,origin:object.position.clone()};
  });
  updateModel = () => {
    const active = Number(phase.value);
    const fraction = Number(spread.value)/100;
    const partsMode = explodeMode.value === 'parts';
    const cutaway = storage.getAttribute('aria-pressed') === 'true';
    for (const object of context) object.visible = room.checked && !cutaway;
    for (const {object,part,motion,separate,origin} of objects) {
      const name = part.name.toLowerCase();
      const stair = (part.phase === 5 || part.phase === 6) && !/step box [456]$/.test(name);
      object.visible = cutaway ? stair || part.id.startsWith('B') :
        part.phase <= active && (!inspectPart.value || part.id === inspectPart.value);
      object.position.copy(origin);
      const amount = cutaway || (partsMode && active !== part.phase) ? 0 : fraction;
      object.position.addScaledVector(partsMode ? separate : motion,amount);
      if (part.phase === uprightPhase) {
        for (const stud of object.children) {
          const {originalX,boardSide} = stud.userData;
          if (boardSide) stud.position.x = originalX + boardSide * (partsMode ? amount * .11 : 0);
        }
      }
    }
    const message = cutaway ? 'Showing three proposed stair bins with the guard removed in this view.'
      : inspectPart.value ? `Showing part ${inspectPart.value}.`
      : active === lastPhase ? 'Showing the full assembly with proposed upright, trim, lighting and bin modules.'
      : `Showing construction through phase ${active} of ${lastPhase}.`;
    if (status.textContent !== message) status.textContent = message;
    model?.refresh();
  };
  focusPart = id => {
    const object = entries.get(id);
    if (!object || !model) return;
    const bounds = new Box3().setFromObject(object);
    const distance = Math.max(1.45,bounds.getSize(new Vector3()).length()*2.35);
    model.setView({name:'detail',detail:{
      target:bounds.getCenter(new Vector3()).toArray(),orbit:[-35,76,distance]
    }});
  };
  return assembly;
}

function row(tbody, columns) {
  const tr = tbody.insertRow();
  for (const content of columns) {
    const cell = tr.insertCell();
    if (typeof content === 'string') cell.textContent = content;
    else cell.append(content);
  }
}
function selectablePart(part) {
  const button = document.createElement('button');
  button.className = 'view-button';
  button.textContent = `${part.id} · ${part.name.split(' | ').at(-1)}`;
  button.disabled = !model;
  button.addEventListener('click', () => {
    phase.value = String(Math.max(Number(phase.value),part.phase));
    updatePhase(part.id);
    focusPart(part.id);
    byId('assembly-heading').scrollIntoView({block:'start'});
    inspectPart.focus({preventScroll:true});
  });
  return button;
}
function svgElement(tag,attrs) {
  const element = document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [key,value] of Object.entries(attrs)) element.setAttribute(key,value);
  return element;
}
function stepper(select, previous, next, onChange) {
  for (const [id,delta] of [[previous,-1],[next,1]]) {
    const button = byId(id);
    button.disabled = false;
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-disabled') === 'true') return;
      select.selectedIndex += delta;
      onChange();
    });
  }
  return () => {
    byId(previous).setAttribute('aria-disabled',select.selectedIndex === 0);
    byId(next).setAttribute('aria-disabled',select.selectedIndex === select.length-1);
  };
}
function finishCell(finishes) {
  const box = document.createElement('div');
  for (const finish of finishes) {
    const line = document.createElement('div');
    line.className = 'kit-finish';
    const swatch = document.createElement('span');
    swatch.className = 'kit-swatch';
    swatch.style.backgroundColor = finish.hex;
    line.append(swatch,`${finish.name} ${finish.hex.toUpperCase()}`);
    box.append(line);
  }
  if (!finishes.length) box.textContent = 'Confirm finish';
  return box;
}
function presentStock(data) {
  const byPart = new Map(data.parts.map(p => [p.id,p]));
  const [width,height] = data.sheetSize;
  for (const [i,item] of data.sheets.entries()) sheet.add(new Option(`Sheet ${i+1} · ${stockNames[item.stock]}`,i));
  function renderSheet() {
    const item = data.sheets[Number(sheet.value)];
    byId('kit-finish-help').hidden = !paint.checked;
    byId('kit-finish-heading').hidden = !paint.checked;
    byId('kit-sheet-count').value = `Sheet ${Number(sheet.value)+1} of ${data.sheets.length}`;
    syncSheets();
    const svg = svgElement('svg',{viewBox:`0 0 ${width} ${height}`,role:'img','aria-label':`Sheet ${Number(sheet.value)+1} rough blank layout`});
    svg.append(svgElement('rect',{width,height,fill:'#f3e6cc',stroke:'#a88b5c','stroke-width':8}));
    const table = byId('kit-panels');
    table.replaceChildren();
    for (const p of item.panels) {
      const rect = svgElement('rect',{x:p.x,y:p.y,width:p.w,height:p.h,class:p.split?'kit-blank split':'kit-blank'});
      const finishes = byPart.get(p.part).finishes;
      const shade = paint.checked ? finishes[0]?.hex : null;
      if (shade) rect.style.fill = shade;
      const title = svgElement('title',{});
      title.textContent = `${p.id} ${p.part} · ${p.w} × ${p.h} mm${paint.checked ? ' · ' + finishes.map(f => f.name).join(', ') : ''}`;
      rect.append(title);
      svg.append(rect);
      if (p.outline?.length > 2) {
        const points = p.outline.map(([x,y]) => `${p.x+3+x},${p.y+3+y}`).join(' ');
        svg.append(svgElement('polygon',{points,fill:shade ?? '#75a58e',stroke:'#315f4b','stroke-width':2}));
      }
      if (p.w >= 95 && p.h >= 34) {
        const label = svgElement('text',{x:p.x+8,y:p.y+25,'font-size':24,fill:'#173f35',stroke:'#fff','stroke-width':5,'paint-order':'stroke'});
        label.textContent = p.id;
        svg.append(label);
      }
      const columns = [p.id,selectablePart(byPart.get(p.part)),`${p.w} × ${p.h} mm${p.split?' · split allowance':''}`];
      if (paint.checked) columns.push(finishCell(finishes));
      row(table,columns);
    }
    byId('kit-nest').replaceChildren(svg);
  }
  const syncSheets = stepper(sheet,'kit-prev-sheet','kit-next-sheet',renderSheet);
  sheet.disabled = false;
  paint.disabled = false;
  paint.addEventListener('change',renderSheet);
  sheet.addEventListener('change',renderSheet);
  renderSheet();
  const cuts = data.boards.flat();
  const lengths = new Map();
  for (const {length} of cuts) lengths.set(length,(lengths.get(length) ?? 0)+1);
  byId('kit-lumber-summary').textContent = `${[...lengths].map(([length,count]) => `${count} cuts at ${units(length)}`).join(' · ')} from ${data.boards.length} nominal 8 ft boards. An upright cut estimate only.`;
  for (const [i,board] of data.boards.entries()) {
    row(byId('kit-boards'),[`Board ${i+1}`,board.map(c => `${c.id} (${c.part}) · ${units(c.length)}`).join(', '),
      units(width-24-board.reduce((sum,c) => sum+c.length+4,0))]);
  }
  const inputs = ['kit-price-heavy','kit-price-light','kit-price-stud'].map(byId);
  const counts = ['threeQuarter','half'].map(kind => data.sheets.filter(s => s.stock === kind).length);
  counts.push(data.boards.length);
  function price() {
    const values = inputs.map(input => input.valueAsNumber);
    const total = counts.reduce((sum,n,i) => sum+n*values[i],0);
    byId('kit-cost').textContent = inputs.every(input => input.validity.valid) && Number.isFinite(total)
      ? `${new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(total)} wood subtotal · ${counts[0]} heavy sheets, ${counts[1]} light sheets, ${counts[2]} boards`
      : 'Enter a valid unit price for every material.';
  }
  for (const input of inputs) input.addEventListener('input',price);
  price();
  byId('kit-held-summary').textContent = `Items still to detail (${data.held.length})`;
  for (const {part,reason} of data.held) {
    const li = document.createElement('li');
    li.textContent = `${part} · ${byPart.get(part).name.split(' | ').at(-1)}. ${reason}.`;
    byId('kit-held').append(li);
  }
  return renderSheet;
}

let allParts = [];
let syncPhases;
let uprightSection = [];
function updatePhase(selected = '') {
  const number = Number(phase.value);
  const restore = !selected && (inspectPart.value || storage.getAttribute('aria-pressed') === 'true');
  inspectPart.replaceChildren(new Option('All visible parts',''));
  for (const part of allParts.filter(p => p.phase <= number && !p.name.includes('isolation pad'))) {
    inspectPart.add(new Option(`${part.id} · ${part.name.split(' | ').at(-1)}`,part.id));
  }
  inspectPart.value = selected;
  storage.setAttribute('aria-pressed','false');
  byId('kit-phase-count').value = `Phase ${number} of ${lastPhase}`;
  byId('kit-phase-note').textContent = `${phases[number-1][0]}. ${phases[number-1][1]}`;
  syncPhases();

  updateSelection();
  if (restore) resetView?.();
}
function updateSelection() {
  const part = allParts.find(p => p.id === inspectPart.value);
  const upright = part?.phase === uprightPhase;
  const detail = upright ? ` · two separate boards, each ${uprightSection.join(' × ')} mm actual cross-section` : '';
  byId('kit-part-note').textContent = part ? `Isolating ${part.id} · ${phases[part.phase-1][0]}${detail}` : 'Earlier phases stay visible as you advance.';
  updateModel?.();
}
async function start() {
  const response = await fetch('./lander-kit.json?v=phases-16',{signal:abort.signal});
  if (!response.ok) throw new Error('Stock estimate unavailable');
  const data = await response.json();
  allParts = data.parts;
  uprightSection = data.uprightSectionMm;
  phases.forEach(([name],index) => phase.add(new Option(`${index+1} · ${name}`,index+1)));
  phase.value = String(lastPhase);
  const renderSheet = presentStock(data);
  try {
    model = await openSection(stage,`../assets/models/${data.source}`,abort.signal,{
      prepare: gltf => prepare(gltf,data),
      label:'Lunar Lander assembly model',
      lost: () => { status.textContent = '3D rendering stopped. Reload to restore the assembly view.'; }
    });
    const distanceScale = () => 1 + Number(spread.value) / 250;
    const reset = () => model.setView({name:'overview',distanceScale:distanceScale()});
    resetView = reset;
    model.setCut({direction:'Top',percent:0,showPlane:false});
    reset();
    for (const control of [phase,spread,room,inspectPart,explodeMode,storage,byId('kit-start'),byId('kit-reset'),byId('kit-rear')]) control.disabled = false;
    syncPhases = stepper(phase,'kit-prev-phase','kit-next-phase',updatePhase);
    byId('kit-start').addEventListener('click', () => {
      phase.value = '1';
      updatePhase();
      reset();
    });
    const viewStorage = () => model.setView({name:'detail',detail:{target:[1.45,.04,-3.4],orbit:[-72,74,4.15]}});
    byId('kit-reset').addEventListener('click', () => {
      if (storage.getAttribute('aria-pressed') === 'true') viewStorage();
      else reset();
    });
    explodeMode.addEventListener('change',updateModel);
    storage.addEventListener('click', () => {
      if (storage.getAttribute('aria-pressed') === 'true') {
        updatePhase();
        reset();
        return;
      }
      phase.value = String(binPhase);
      room.checked = false;
      updatePhase();
      storage.setAttribute('aria-pressed','true');
      byId('kit-phase-note').textContent = 'Stair storage cutaway. Three proposed bins sit inside the higher stair boxes. The cutaway hides the outer guard and solid box placeholders to reveal the reserved volume. Side access and guard continuity still need a design.';
      viewStorage();
      updateModel();
    });
    byId('kit-rear').addEventListener('click', () => {
      room.checked = false;
      updatePhase();
      model.setView({name:'rear',distanceScale:distanceScale()});
    });
    phase.addEventListener('change', () => updatePhase());
    inspectPart.addEventListener('change', () => {
      if (storage.getAttribute('aria-pressed') === 'true') updatePhase(inspectPart.value);
      else updateSelection();
      if (inspectPart.value) focusPart(inspectPart.value);
      else reset();
    });
    room.addEventListener('change', () => {
      if (storage.getAttribute('aria-pressed') === 'true') updatePhase();
      else updateModel();
    });
    let lastScale = distanceScale();
    spread.addEventListener('input', () => {
      const nextScale = distanceScale();
      model.scaleDistance(nextScale / lastScale);
      lastScale = nextScale;
      byId('kit-percent').value = `${spread.value}%`;
      updateModel();
    });
    updatePhase();
    renderSheet();
    byId('kit-poster').hidden = true;
  } catch(error) {
    model?.dispose();
    model = undefined;
    status.textContent = 'The 3D model could not load. The render and stock estimate are still available.';
    console.error(error);
  }
}
start().catch(error => {
  status.textContent = 'Build data could not load. Reload to retry.';
  console.error(error);
});
window.addEventListener('pagehide',event => {
  if (event.persisted) return;
  abort.abort();
  model?.dispose();
});
