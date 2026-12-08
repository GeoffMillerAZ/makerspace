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
const names = ['Floor and uprights', 'Deck support', 'Access and barriers', 'Shell', 'Interior', 'Finishing'];
const notes = [
  'Locate floor bearings and check the upstairs joists. The study shows six paired 2×4 uprights. Use checked ties to verified wall framing with solid spacers at the wall gap. Keep gravity support on the floor.',
  'Set beams and deck modules on the uprights. Size spans and connections for occupants, an adult assisting and movement. Check sway, sliding, overturning and floor reactions. Beam sizes and connector schedules remain open.',
  'Assemble and check the stairs, landing, inward gate and guards. Three color-coded inserts show potential toy bin space. Side access through the current enclosure is unresolved. Guard panels, handholds and stair supports must remain continuous or be redesigned before cutting.',
  'Fit planar shell facets and align the rear closure panels on one wall-side plane. Keep them removable where the wall ties need access. The added projecting lip and light housings are decorative. Check walkway and bump clearance and keep their mounts independent of the guard.',
  'Fit the fixed workbench and its proposed plywood back between the end panels. The back could stiffen the cabinet if its joints transfer the load. Keep main frame bracing independent until that path is verified. Fit removable controls, cushions and storage afterward.',
  'Fit the separately painted trim and removable low-voltage light modules. Confirm debris-free routes, smooth edges and service access. Paint, hardware and electrical specification remain open.'
];
const offsets = [[-.15,-.35,0],[0,.1,.12],[-1.1,0,.35],[.4,.75,0],[1.1,.25,.4],[.5,1.1,.9]];
const stockNames = {threeQuarter:'¾ in plywood',half:'½ in plywood'};
const units = length => `${length} mm (${(length / 25.4).toFixed(2)} in)`;
let model;
let updateModel;
const abort = new AbortController();

function partGeometry(object, cuts) {
  object.updateWorldMatrix(true, true);
  const center = object.worldToLocal(new Box3().setFromObject(object).getCenter(new Vector3()));
  const material = new MeshStandardMaterial({color: 0xc69453, roughness: .78});
  const replacement = new Group();
  object.parent.add(replacement);
  replacement.position.copy(object.position);
  replacement.quaternion.copy(object.quaternion);
  replacement.scale.copy(object.scale);
  object.visible = false;
  for (const cut of cuts) {
    const stud = new Mesh(new BoxGeometry(.038, cut.length / 1000, .089), material);
    stud.position.copy(center);
    stud.position.x += cut.side * .019;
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
    entries.set(part.id, cuts.length ? partGeometry(object,cuts) : object);
  }
  addOptions(assembly,entries,data.parts);
  const objects = data.parts.filter(part => !part.name.includes('isolation pad')).map(part => {
    const object = entries.get(part.id);
    if (!object) throw new Error('Proposed part missing');
    const world = new Vector3(...offsets[part.phase-1]);
    const motion = object.parent.worldToLocal(world).sub(object.parent.worldToLocal(new Vector3()));
    if (part.id.startsWith('B')) motion.x -= .82;
    return {object,part,motion,origin:object.position.clone()};
  });
  updateModel = () => {
    for (const object of context) object.visible = room.checked;
    for (const {object,part,motion,origin} of objects) {
      object.visible = part.phase <= Number(phase.value) && (!inspectPart.value || part.id === inspectPart.value);
      object.position.copy(origin).addScaledVector(motion,Number(spread.value)/100);
    }
    model?.refresh();
  };
  updateModel();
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
function presentStock(data) {
  const byPart = new Map(data.parts.map(p => [p.id,p]));
  const [width,height] = data.sheetSize;
  for (const [i,item] of data.sheets.entries()) sheet.add(new Option(`Sheet ${i+1} · ${stockNames[item.stock]}`,i));
  function renderSheet() {
    const item = data.sheets[Number(sheet.value)];
    const svg = svgElement('svg',{viewBox:`0 0 ${width} ${height}`,role:'img','aria-label':`Sheet ${Number(sheet.value)+1} rough blank layout`});
    svg.append(svgElement('rect',{width,height,fill:'#f3e6cc',stroke:'#a88b5c','stroke-width':8}));
    const table = byId('kit-panels');
    table.replaceChildren();
    for (const p of item.panels) {
      const rect = svgElement('rect',{x:p.x,y:p.y,width:p.w,height:p.h,class:p.split?'kit-blank split':'kit-blank'});
      const title = svgElement('title',{});
      title.textContent = `${p.id} ${p.part} · ${p.w} × ${p.h} mm`;
      rect.append(title);
      svg.append(rect);
      if (p.outline?.length > 2) {
        const points = p.outline.map(([x,y]) => `${p.x+3+x},${p.y+3+y}`).join(' ');
        svg.append(svgElement('polygon',{points,fill:'#75a58e',stroke:'#315f4b','stroke-width':2}));
      }
      if (p.w >= 95 && p.h >= 34) {
        const label = svgElement('text',{x:p.x+8,y:p.y+25,'font-size':24,fill:'#173f35'});
        label.textContent = p.id;
        svg.append(label);
      }
      row(table,[p.id,selectablePart(byPart.get(p.part)),`${p.w} × ${p.h} mm${p.split?' · split allowance':''}`]);
    }
    byId('kit-nest').replaceChildren(svg);
  }
  sheet.disabled = false;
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
function updatePhase(selected = '') {
  const number = Number(phase.value);
  inspectPart.replaceChildren(new Option('All visible parts',''));
  for (const part of allParts.filter(p => p.phase <= number && !p.name.includes('isolation pad'))) {
    inspectPart.add(new Option(`${part.id} · ${part.name.split(' | ').at(-1)}`,part.id));
  }
  inspectPart.value = selected;
  byId('kit-phase-note').textContent = `${names[number-1]}. ${notes[number-1]}`;
  updateSelection();
}
function updateSelection() {
  const part = allParts.find(p => p.id === inspectPart.value);
  byId('kit-part-note').textContent = part ? `Isolating ${part.id} · ${names[part.phase-1]}` : 'Earlier phases stay visible as you advance.';
  updateModel?.();
}
async function start() {
  const response = await fetch('./lander-kit.json',{signal:abort.signal});
  if (!response.ok) throw new Error('Stock estimate unavailable');
  const data = await response.json();
  allParts = data.parts;
  const renderSheet = presentStock(data);
  try {
    model = await openSection(stage,`../assets/models/${data.source}`,abort.signal,{
      prepare: gltf => prepare(gltf,data),
      label:'Lunar Lander assembly model',
      lost: () => { status.textContent = '3D rendering stopped. Reload to restore the assembly view.'; }
    });
    const distanceScale = () => 1 + Number(spread.value) / 250;
    const reset = () => model.setView({name:'overview',distanceScale:distanceScale()});
    model.setCut({direction:'Top',percent:0,showPlane:false});
    reset();
    for (const control of [phase,spread,room,inspectPart,byId('kit-reset'),byId('kit-rear')]) control.disabled = false;
    byId('kit-reset').addEventListener('click', reset);
    byId('kit-rear').addEventListener('click', () => {
      room.checked = false;
      updateModel();
      model.setView({name:'rear',distanceScale:distanceScale()});
    });
    phase.addEventListener('change', () => updatePhase());
    inspectPart.addEventListener('change',updateSelection);
    room.addEventListener('change',updateModel);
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
    status.textContent = 'Showing the full assembly with proposed upright, trim, lighting and bin modules.';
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
