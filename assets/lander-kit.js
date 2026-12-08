import {Box3, BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Shape, Vector3} from 'three';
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
const bearingView = byId('kit-bearing-view');
const transferView = byId('kit-transfer-view');
let transferEvidence;
let bearingEvidence;
const paint = byId('kit-paint');
const drawerPicker = byId('kit-drawer');
const drawerTravel = byId('kit-drawer-travel');
const playPlacement = byId('kit-play-placement');
const placeProgress = byId('kit-placement');
let stairReadyPhase;
let drawers = [];
let placementFrame = 0;
let phases = [];

const stockNames = {threeQuarter:'¾ in plywood',half:'½ in plywood'};
const units = length => `${length} mm (${(length / 25.4).toFixed(2)} in)`;
let model;
let updateModel;
let updateAisle;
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
  for (const [index,x] of [.91,3.34].entries()) {
    module(`W0${index+1}`, group => box(group,restraint,[.075,.09,.105],[x,1.12,.0475]));
  }
  const finishes = new Map();
  for (const part of parts) {
    if (!part.box && !part.polygon) continue;
    const color = part.finishes[0].hex;
    if (!finishes.has(color)) finishes.set(color,new MeshStandardMaterial({color,roughness:.76}));
    const material = finishes.get(color);
    module(part.id, group => {
      if (part.box) {
        box(group,material,part.box.size.map(mm => mm/1000),part.box.center.map(mm => mm/1000));
      } else {
        const {points,x,thickness} = part.polygon;
        const shape = new Shape();
        points.forEach(([z,y],i) => shape[i ? 'lineTo' : 'moveTo'](z/1000,y/1000));
        shape.closePath();
        const mesh = new Mesh(new ExtrudeGeometry(shape,{depth:thickness/1000,bevelEnabled:false}),material);
        mesh.rotation.y = -Math.PI/2;
        mesh.position.x = (x+thickness)/1000;
        group.add(mesh);
      }
    });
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
}

function fitMesh(object,part) {
  const policy = part.wallFit;
  const edge = {crown:-.135,deck:-.077,floor:-.057,cabin:-.058}[policy];
  object.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.geometry = mesh.geometry.clone();
    const position = mesh.geometry.attributes.position;
    for (let i=0; i<position.count; i++) {
      let z = position.getZ(i);
      if (policy && z>-.36) {
        z = policy === 'transfer' ? .037+(z-.037)*(.122/.161)
          : policy === 'brace' ? z+.120*Math.min(1,(z+.36)/.164)
          : Math.min(.09,z+(.09-edge)*Math.min(1,(z+.36)/(edge+.36)));
      }
      if (part.zRearFace) {
        const {frontMm,oldMm,targetMm}=part.zRearFace;
        z=frontMm/1000+(z-frontMm/1000)*(targetMm-frontMm)/(oldMm-frontMm);
      }
      if (part.xSplice) {
        const {anchorMm,originalMm,targetMm}=part.xSplice;
        const x=anchorMm/1000+(position.getX(i)-anchorMm/1000)*(targetMm-anchorMm)/(originalMm-anchorMm);
        position.setX(i,x);
      }
      position.setZ(i,z);
    }
    position.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
  });
}

function benchIncludes(part,mode,active) {
  if (!part.bench || part.bench > active) return false;
  const drawer = Number(drawerPicker.value);
  const cabinet = drawers.find(item => item.id === drawer)?.case;
  if (mode === 'drawers') return part.drawer === drawer;
  if (mode === 'tall') return part.module === 'tall' && part.case === cabinet;
  if (mode === 'dryfit') return part.drawer === drawer || part.module === 'tall' && part.case === cabinet;
  return part.module === mode;
}

function isBearing(part) {
  return (part.node >= 614 && part.node <= 637 && !part.name.includes('isolation pad'))
    || part.id.startsWith('R') || part.id.startsWith('SS') || part.id.startsWith('W0');
}

function isStair(part) {
  return ['low','tall','drawers','guard','stair'].includes(part.module);
}


function isTransfer(part) {
  return isStair(part) || (part.node >= 626 && part.node <= 630) ||
    [405,406,407,422,423,437,681,688].includes(part.node);
}

function transferOverlay(assembly,data) {
  const group = new Group();
  const guide = new MeshStandardMaterial({color:0x14a6a0,emissive:0x075b57,roughness:.68});
  const profile = new MeshStandardMaterial({color:0x239a92,transparent:true,opacity:.4,depthWrite:false});
  const points = data.pathMm.map(([x,z])=>new Vector3(x/1000,data.bottomMm/1000,-z/1000));
  for (const [i,point] of points.slice(1).entries()) {
    const a = points[i];
    const axis = point.clone().sub(a);
    const link = new Mesh(new CylinderGeometry(.009,.009,axis.length(),8),guide);
    link.position.copy(a).lerp(point,.5);
    link.quaternion.setFromUnitVectors(new Vector3(0,1,0),axis.normalize());
    group.add(link);
  }
  const probe = new Mesh(new CylinderGeometry(data.diameterMm/2000,data.diameterMm/2000,.005,40),profile);
  probe.position.copy(points.at(-1));
  group.add(probe);
  group.visible = false;
  assembly.add(group);
  return group;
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
  for (const index of data.omitNodes) if (nodes.has(index)) nodes.get(index).visible = false;
  for (const part of data.parts) {
    if (part.node === undefined) continue;
    const object = nodes.get(part.node);
    if (!object) throw new Error('Assembly part missing');
    const cuts = data.boards.flat().filter(cut => cut.part === part.id);
    if (part.name.includes('isolation pad')) {
      object.visible = false;
      continue;
    }
    if (part.wallFit || part.xSplice || part.zRearFace) fitMesh(object,part);
    const entry = cuts.length ? partGeometry(object,cuts,data.uprightSectionMm) : object;
    entry.position.z += part.rearShift ?? 0;
    if (part.shiftMm) entry.position.add(new Vector3(...part.shiftMm.map(mm=>mm/1000)));
    entries.set(part.id,entry);
  }
  addOptions(assembly,entries,data.parts);
  const toLocal = (parent,vector) => parent.worldToLocal(vector.clone())
    .sub(parent.worldToLocal(new Vector3()));
  const objects = data.parts.filter(part => !part.name.includes('isolation pad')).map(part => {
    const object = entries.get(part.id);
    if (!object) throw new Error('Proposed part missing');
    const bounds = new Box3().setFromObject(object);
    return {object,part,origin:object.position.clone(),center:bounds.getCenter(new Vector3()),
      size:bounds.getSize(new Vector3())};
  });
  const overlay = transferOverlay(assembly,data.transfer);
  const assemblyCenter = new Box3().setFromObject(assembly).getCenter(new Vector3());
  const groups = new Map();
  for (const entry of objects) {
    const id = entry.part.drawer ? `drawer-${entry.part.drawer}` : entry.part.case ? `case-${entry.part.case}` : entry.part.module ?? `phase-${entry.part.phase}`;
    if (!groups.has(id)) groups.set(id,[]);
    groups.get(id).push(entry);
  }
  for (const group of groups.values()) {
    const center = group.reduce((sum,entry) => sum.add(entry.center),new Vector3()).divideScalar(group.length);
    const outward = center.clone().sub(assemblyCenter);
    if (outward.lengthSq() < .0001) outward.set(0,1,0);
    outward.setLength(.72);
    for (const entry of group) {
      const axis = ['x','y','z'].reduce((a,b) => entry.size[a] <= entry.size[b] ? a : b);
      const movement = entry.center.clone().sub(center).multiplyScalar(.46);
      movement[axis] += entry.center[axis] >= center[axis] ? .14 : -.14;
      entry.pieces = toLocal(entry.object.parent,movement);
      entry.group = toLocal(entry.object.parent,outward);
      entry.approach = toLocal(entry.object.parent,new Vector3(
        entry.part.phase === 2 ? 0 : -.85,.20,entry.part.phase === 2 ? .85 : .25));
      entry.travel = toLocal(entry.object.parent,new Vector3(-data.drawerStroke/1000,0,0));
    }
  }
  let lastVisible = [];
  updateModel = () => {
    const active = Number(phase.value);
    const bench = phases[active-1].bench;
    const fraction = Number(spread.value)/100;
    const pieces = explodeMode.value === 'parts';
    const drawerView = storage.getAttribute('aria-pressed') === 'true';
    const bearingOnly = bearingView.getAttribute('aria-pressed') === 'true';
    const transferOnly = transferView.getAttribute('aria-pressed') === 'true';
    overlay.visible = transferOnly && !inspectPart.value;
    const drawer = Number(drawerPicker.value);
    const travel = Number(drawerTravel.value)/100;
    for (const object of context) object.visible = room.checked && (!bench || drawerView);
    lastVisible = [];
    for (const entry of objects) {
      const {object,part,origin} = entry;
      const available = transferOnly ? isTransfer(part) : bearingOnly ? isBearing(part) : drawerView ? isStair(part) :
        (bench ? benchIncludes(part,bench,active) : part.phase <= active);
      object.visible = available && (!inspectPart.value || part.id === inspectPart.value);
      if (object.visible) lastVisible.push(object);
      object.position.copy(origin);
      const amount = drawerView || transferOnly ? 0 : pieces && !bench && active !== part.phase ? 0 : fraction;
      object.position.addScaledVector(pieces ? entry.pieces : entry.group,amount);
      if (!bench && !drawerView && phases[active-1].placement && part.phase === active) {
        object.position.addScaledVector(entry.approach,1-Number(placeProgress.value)/100);
      }
      if (part.drawer === drawer && (drawerView || bench === 'dryfit' || (!bench && active >= part.phase))) {
        object.position.addScaledVector(entry.travel,travel);
      }
      if (part.module === 'uprights') {
        for (const stud of object.children) {
          const {originalX,boardSide} = stud.userData;
          if (boardSide) stud.position.x = originalX + boardSide * (pieces ? amount * .11 : 0);
        }
      }
    }
    const placement = !bench && !drawerView && phases[active-1].placement && Number(placeProgress.value) < 100;
    const message = placement ? 'Illustrative placement in progress.'
      : drawerView ? `Side drawer preview · ${Math.round(data.drawerStroke*travel)} mm extension. Guards remain visible.`
      : inspectPart.value ? `Showing part ${inspectPart.value}.`
      : transferOnly ? 'Showing the modeled transfer path and test footprint.'
      : bearingOnly ? 'Showing the modeled cockpit support path.'
      : active === phases.length ? 'Showing the full assembly.'
      : `${bench ? 'On the bench' : 'In the room'} · phase ${active} of ${phases.length}.`;
    if (status.textContent !== message) status.textContent = message;
    model?.refresh();
  };
  focusPart = (id,angle = [-45,72]) => {
    const focus = id ? [entries.get(id)] : lastVisible;
    if (!model || !focus.length || !focus[0]) return;
    const bounds = focus.reduce((box,object) => box.union(new Box3().setFromObject(object)),new Box3());
    if (bounds.isEmpty()) return;
    const aspect = stage.clientWidth / Math.max(1,stage.clientHeight);
    const distance = Math.max(1.1,bounds.getSize(new Vector3()).length()*1.68 / Math.min(1,aspect));
    model.setView({name:'detail',detail:{target:bounds.getCenter(new Vector3()).toArray(),orbit:[...angle,distance]}});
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
    if (part.drawer) drawerPicker.value = String(part.drawer);
    else if (part.case > 1) drawerPicker.value = String(drawers.find(item => item.case === part.case).id);
    phase.value = String(part.bench ?? Math.max(Number(phase.value),part.phase));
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
  const layoutMode = byId('kit-layout-mode');
  const offcut = byId('kit-offcut');
  const oldCount = data.shelfBaseline.reduce((sum,row) => sum+row.count,0);
  const plan = () => layoutMode.value === 'locked' ? data.grainSheets : data.sheets;
  const modeName = () => layoutMode.value === 'locked' ? 'rotation locked' : 'rotation allowed';
  function listSheets() {
    const selected = Math.max(0,sheet.selectedIndex);
    sheet.replaceChildren(...plan().map((item,i) => new Option(`Sheet ${i+1} · ${stockNames[item.stock]}`,i)));
    sheet.selectedIndex = Math.min(selected,sheet.length-1);
  }
  byId('kit-packing').textContent =
    `${data.grainSheets.length} sheets with blank long directions aligned, ${data.sheets.length} if 90° rotation is allowed, versus ${oldCount} with the same blanks packed in rows. Verify each part’s intended grain and face before fabrication.`;
  listSheets();
  function renderSheet() {
    const item = plan()[Number(sheet.value)];
    byId('kit-finish-help').hidden = !paint.checked;
    byId('kit-finish-heading').hidden = !paint.checked;
    byId('kit-sheet-count').value = `Sheet ${Number(sheet.value)+1} of ${plan().length}`;
    syncSheets();
    const svg = svgElement('svg',{viewBox:`0 0 ${width} ${height}`,role:'img','aria-label':`Sheet ${Number(sheet.value)+1} rough blank layout`});
    svg.append(svgElement('rect',{width,height,fill:'#f3e6cc',stroke:'#a88b5c','stroke-width':8}));
    const reuse = byId('kit-offcut-note');
    reuse.hidden = !offcut.checked;
    if (offcut.checked && item.offcut) {
      const {x,y,w,h} = item.offcut;
      reuse.textContent = `Largest clear rectangle: ${w} × ${h} mm, including an 8 mm gap from rough blanks. Confirm clamping and separation before cutting the offcut.`;
      svg.append(svgElement('rect',{x,y,width:w,height:h,fill:'#d6eaf8',stroke:'#2b668a','stroke-width':4,'stroke-dasharray':'14 8'}));
    } else {
      reuse.textContent = 'This sheet has no clear rectangular offcut within the layout margins.';
    }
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
      const columns = [p.id,selectablePart(byPart.get(p.part)),`${p.w} × ${p.h} mm${p.split?' · split allowance':''}${p.rotated?' · rotated 90°':''}`];
      if (paint.checked) columns.push(finishCell(finishes));
      row(table,columns);
    }
    byId('kit-nest').replaceChildren(svg);
  }
  const syncSheets = stepper(sheet,'kit-prev-sheet','kit-next-sheet',renderSheet);
  sheet.disabled = false;
  paint.disabled = false;
  offcut.disabled = false;
  layoutMode.disabled = false;
  offcut.addEventListener('change',renderSheet);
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
  function price() {
    const counts = ['threeQuarter','half'].map(kind => plan().filter(s => s.stock === kind).length);
    counts.push(data.boards.length);
    const values = inputs.map(input => input.valueAsNumber);
    const total = counts.reduce((sum,n,i) => sum+n*values[i],0);
    byId('kit-cost').textContent = inputs.every(input => input.validity.valid) && Number.isFinite(total)
      ? `${new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(total)} wood subtotal (${modeName()}) · ${counts[0]} heavy sheets, ${counts[1]} light sheets, ${counts[2]} boards`
      : 'Enter a valid unit price for every material.';
  }
  for (const input of inputs) input.addEventListener('input',price);
  layoutMode.addEventListener('change',() => {
    listSheets();
    renderSheet();
    price();
  });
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
function updatePhase(selected = '', mode = 'assembly') {
  const number = Number(phase.value);
  const step = phases[number-1];
  cancelAnimationFrame(placementFrame);
  placeProgress.value = '100';
  byId('kit-placement-value').value = '100%';
  byId('kit-install-preview').hidden = !step.placement;
  if (!step.bench) {
    drawerTravel.value = '0';
    byId('kit-drawer-value').value = '0 mm';
    updateAisle?.();
  }
  inspectPart.replaceChildren(new Option('All visible parts',''));
  for (const part of allParts.filter(p => (mode === 'transfer' ? isTransfer(p) : mode === 'bearing' ? isBearing(p) : step.bench ? benchIncludes(p,step.bench,number) : p.phase <= number) && !p.name.includes('isolation pad'))) {
    inspectPart.add(new Option(`${part.id} · ${part.name.split(' | ').at(-1)}`,part.id));
  }
  inspectPart.value = selected;
  storage.setAttribute('aria-pressed','false');
  bearingView.setAttribute('aria-pressed',mode === 'bearing');
  transferView.setAttribute('aria-pressed',mode === 'transfer');
  byId('kit-phase-count').value = `Phase ${number} of ${phases.length}`;
  byId('kit-phase-note').textContent = mode === 'transfer'
    ? `The fixed returns are about ${transferEvidence.openingMm} mm apart. A ${transferEvidence.diameterMm} mm crouch proxy along the marked route leaves about ${transferEvidence.marginMm} mm minimum radial clearance to modeled parts. The route ends at the cabin approach. Check the full motion, footwear, landing and guards with a physical mockup.`
    : mode === 'bearing'
    ? `The six paired uprights meet the runners and beams in the model. Gold parts show three added deck-seam support envelopes. The deck edges still project ${bearingEvidence.frontEdgeProjectionMm} mm in front of the front beam and ${bearingEvidence.rearEdgeProjectionMm} mm behind the rear beam. Moving the middle pair and beam splice ${bearingEvidence.centerShiftMm} mm reduces the longest clear span from ${bearingEvidence.previousClearSpanMm} to ${bearingEvidence.longestClearBeamSpanMm} mm. Member sizing, edge support and connections need engineering.`
    : `${step.name}. ${step.note}`;
  syncPhases();

  updateSelection();
  if (!selected) resetView?.();
}
function updateSelection() {
  const part = allParts.find(p => p.id === inspectPart.value);
  const upright = part?.module === 'uprights';
  const detail = upright ? ` · two separate boards, each ${uprightSection.join(' × ')} mm actual cross-section` : '';
  byId('kit-part-note').textContent = part ? `Isolating ${part.id} · ${phases[part.phase-1].name}${detail}` : phases[Number(phase.value)-1].bench ? 'Bench work is shown on its own before installation.' : 'Installed parts from earlier phases stay visible.';
  updateModel?.();
}
async function start() {
  const response = await fetch(`./lander-kit.json${new URL(import.meta.url).search}`,{signal:abort.signal});
  if (!response.ok) throw new Error('Stock estimate unavailable');
  const data = await response.json();
  allParts = data.parts;
  bearingEvidence = data.bearing;
  transferEvidence = data.transfer;
  phases = data.phases;
  stairReadyPhase = data.stairReadyPhase;
  drawers = data.drawers;
  for (const drawer of drawers) drawerPicker.add(new Option(drawer.label,drawer.id));
  const capacity = drawers.reduce((sum,{depth,width,height}) => sum+depth*width*height/1e6,0);
  byId('kit-drawer-capacity').textContent = `${drawers.length} modeled drawer envelopes provide about ${Math.round(capacity)} L of combined nominal interior volume. This is a spatial estimate before hardware, corner relief and fit tolerances.`;
  uprightSection = data.uprightSectionMm;
  phases.forEach(({name},index) => phase.add(new Option(`${index+1} · ${name}`,index+1)));
  const query = new URLSearchParams(location.search);
  const requested = Number(query.get('phase'));
  phase.value = String(Number.isInteger(requested) && requested >= 1 && requested <= phases.length
    ? requested : phases.length);
  if (drawers.some(drawer => drawer.id === Number(query.get('drawer')))) {
    drawerPicker.value = String(Number(query.get('drawer')));
  }
  const fieldAisle = byId('kit-measured-aisle');
  const aisleResult = byId('kit-aisle-clearance');
  const projection = byId('kit-aisle-projection');
  updateAisle = () => {
    const measured = fieldAisle.valueAsNumber;
    if (!fieldAisle.validity.valid) {
      aisleResult.value = 'Enter a positive measurement in millimetres.';
      projection.style.width = '0%';
      return;
    }
    const hasMeasurement = Number.isFinite(measured);
    const closed = hasMeasurement ? measured : data.drawerAisle.closedMm;
    const extension = Math.round(data.drawerStroke * Number(drawerTravel.value) / 100);
    const left = Math.round(closed - extension);
    const source = hasMeasurement ? 'Field measurement' : `Room model · ${data.drawerAisle.obstruction.toLowerCase()}`;
    projection.style.width = `${Math.min(100,100*extension/closed)}%`;
    aisleResult.value = left < 0
      ? `${source} · drawer reaches ${units(-left)} past the obstruction at this extension.`
      : `${source} · ${units(left)} remains from ${units(closed)} closed at ${extension} mm extension.`;
  };
  fieldAisle.disabled = false;
  fieldAisle.addEventListener('input',updateAisle);
  updateAisle();
  const renderSheet = presentStock(data);
  try {
    model = await openSection(stage,`../assets/models/${data.source}`,abort.signal,{
      prepare: gltf => prepare(gltf,data),
      label:'Lunar Lander assembly model',
      lost: () => { status.textContent = '3D rendering stopped. Reload to restore the assembly view.'; }
    });
    const reset = () => {
      const active = Number(phase.value);
      const drawerView = storage.getAttribute('aria-pressed') === 'true';
      if (transferView.getAttribute('aria-pressed') === 'true') {
        focusPart(undefined,[-55,35]);
      } else if (drawerView || bearingView.getAttribute('aria-pressed') === 'true' || phases[active-1].bench || phases[active-1].stair) {
        focusPart(undefined,drawerView ? [-67,73] : [-58,73]);
      } else {
        model.setView({name:'overview',distanceScale:1+Number(spread.value)/400});
      }
    };
    resetView = reset;
    model.setCut({direction:'Top',percent:0,showPlane:false});
    for (const control of [phase,spread,room,inspectPart,explodeMode,storage,bearingView,transferView,drawerPicker,drawerTravel,
                            byId('kit-start'),byId('kit-reset'),byId('kit-rear')]) control.disabled = false;
    syncPhases = stepper(phase,'kit-prev-phase','kit-next-phase',updatePhase);
    byId('kit-start').addEventListener('click', () => {
      phase.value = '1';
      updatePhase();
    });
    byId('kit-reset').addEventListener('click',reset);
    explodeMode.addEventListener('change', () => { updateModel(); reset(); });
    function syncDrawer() {
      byId('kit-drawer-value').value = `${Math.round(data.drawerStroke*Number(drawerTravel.value)/100)} mm`;
      updateAisle();
      updateModel();
    }
    drawerPicker.addEventListener('change', () => {
      if (phases[Number(phase.value)-1].bench) updatePhase();
      syncDrawer();
      if (phases[Number(phase.value)-1].bench) reset();
    });
    drawerTravel.addEventListener('input',syncDrawer);
    playPlacement.addEventListener('click', () => {
      cancelAnimationFrame(placementFrame);
      const start = performance.now();
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        placeProgress.value = '0';
        syncPlacement();
        return;
      }
      function tick(now) {
        const amount = Math.min(1,(now-start)/1350);
        placeProgress.value = String(Math.round((1-(1-amount)**3)*100));
        syncPlacement();
        if (amount < 1) placementFrame = requestAnimationFrame(tick);
      }
      placementFrame = requestAnimationFrame(tick);
    });
    function syncPlacement() {
      byId('kit-placement-value').value = `${placeProgress.value}%`;
      updateModel();
    }
    placeProgress.addEventListener('input', () => {
      cancelAnimationFrame(placementFrame);
      syncPlacement();
    });
    transferView.addEventListener('click', () => {
      if (transferView.getAttribute('aria-pressed') === 'true') {
        updatePhase();
        return;
      }
      phase.value = String(phases.length);
      room.checked = false;
      updatePhase('', 'transfer');
    });
    bearingView.addEventListener('click', () => {
      if (bearingView.getAttribute('aria-pressed') === 'true') {
        updatePhase();
        return;
      }
      phase.value = '7';
      room.checked = false;
      updatePhase('', 'bearing');
    });
    storage.addEventListener('click', () => {
      if (storage.getAttribute('aria-pressed') === 'true') {
        updatePhase();
        return;
      }
      phase.value = String(stairReadyPhase);
      updatePhase();
      storage.setAttribute('aria-pressed','true');
      room.checked = false;
      drawerTravel.value = '100';
      byId('kit-aisle').open = true;
      byId('kit-phase-note').textContent = 'Stair drawer preview. Select a pullout to see its full travel. The case above it and fixed guards stay in place. Verify actual walkway clearance, slide loading and protection against a drawer being left open.';
      syncDrawer();
      reset();
    });
    byId('kit-rear').addEventListener('click', () => {
      phase.value = String(phases.length);
      room.checked = false;
      updatePhase();
      model.setView({name:'rear',distanceScale:1+Number(spread.value)/400});
    });
    phase.addEventListener('change', () => updatePhase());
    inspectPart.addEventListener('change', () => {
      updateSelection();
      if (inspectPart.value) focusPart(inspectPart.value);
      else reset();
    });
    room.addEventListener('change',updateModel);
    spread.addEventListener('change', () => {
      if (inspectPart.value) focusPart(inspectPart.value);
      else reset();
    });
    spread.addEventListener('input', () => {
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
  cancelAnimationFrame(placementFrame);
  model?.dispose();
});
