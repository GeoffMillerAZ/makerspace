import {Box3, Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3} from 'three';
import {openSection} from './section-viewer.js?v=part-edges-024';
import {buildLanderGeometry} from './lander-geometry.js?v=shoulder-kit-028';
import {addOrientedProfiles} from './lander-oriented-profiles.js';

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
const entryCheck = byId('kit-entry-check');
const entryLeg = byId('kit-entry-leg');
const entryWidth = byId('kit-entry-width');
const entryResult = byId('kit-entry-result');
let bearingEvidence;
const paint = byId('kit-paint');
const drawerPicker = byId('kit-drawer');
const podPicker = byId('kit-pod-side');
const drawerTravel = byId('kit-drawer-travel');
const playPlacement = byId('kit-play-placement');
const placeProgress = byId('kit-placement');
const crownDetail = byId('kit-crown-detail');
const crownWaypoints = byId('kit-crown-waypoints');
const roofWaypoints = byId('kit-roof-waypoints');
const shoulderWaypoints = byId('kit-shoulder-waypoints');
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
let focusBuildArea;
let renderPhaseStock;
let phaseSlider;
let cameraLock;
let highlightNew;
const abort = new AbortController();

const milestones = [
  ['lower-base','Stairs'],['original-3','Runners'],['rear-beam-near','Rear beam'],
  ['lower-frame-setout','Frame'],['deck-cassette-1','Deck'],
  ['rear-frame-bench','Cockpit'],['stair-guards','Guards'],['belly-cleats-1','Underside'],
  ['review-assembled','Finished'],
];

function mountBuildControls() {
  const controls = stage.nextElementSibling;
  const layout = stage.closest('.kit-layout');
  const panel = document.createElement('section');
  panel.className = 'kit-control-panel';
  panel.setAttribute('aria-label','Build and model controls');
  const heading = document.createElement('h2');
  heading.textContent = 'Build controls';
  panel.append(heading);
  stage.closest('.viewer-panel').after(panel);
  layout.classList.add('kit-side-controls');
  for (const block of [controls,byId('kit-install-preview'),entryCheck,
                       drawerPicker.closest('.kit-drawers'),byId('kit-aisle')]) {
    panel.append(block);
  }

  phaseSlider = document.createElement('input');
  Object.assign(phaseSlider,{id:'kit-phase-slider',type:'range',min:1,max:phases.length,step:1,value:phase.value});
  const tickList = document.createElement('datalist');
  tickList.id = 'kit-phase-marks';
  phaseSlider.setAttribute('list',tickList.id);
  const label = document.createElement('label');
  label.htmlFor = phaseSlider.id;
  label.append('Build progress',phaseSlider);
  const shortcuts = document.createElement('div');
  shortcuts.className = 'kit-milestone-links';
  shortcuts.setAttribute('role','group');
  shortcuts.setAttribute('aria-label','Build milestones');
  const stops = milestones.map(([key,title])=>[phases.findIndex(p => p.key===key)+1,title])
    .filter(([n])=>n>0).sort(([a],[b])=>a-b);
  for (const [n,title] of stops) {
    tickList.append(new Option(title,n));
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'view-button';
    button.textContent = title;
    button.title = `Phase ${n} · ${phases[n-1].name}`;
    button.dataset.phase = n;
    button.addEventListener('click',() => choosePhase(n));
    shortcuts.append(button);
  }
  const stageControl = document.createElement('div');
  stageControl.className = 'kit-build-progress';
  stageControl.append(label,tickList,shortcuts);
  controls.querySelector('.kit-stepper').after(stageControl);
  phaseSlider.addEventListener('input',() => choosePhase(Number(phaseSlider.value)));
  cameraLock = document.createElement('input');
  Object.assign(cameraLock,{id:'kit-camera-lock',type:'checkbox'});
  const lockLabel = document.createElement('label');
  lockLabel.append(cameraLock,'Lock camera between phases');
  stageControl.after(lockLabel);
  highlightNew = document.createElement('input');
  Object.assign(highlightNew,{id:'kit-highlight-new',type:'checkbox',checked:true});
  const highlightLabel = document.createElement('label');
  highlightLabel.append(highlightNew,'Highlight new parts');
  lockLabel.after(highlightLabel);
  highlightNew.addEventListener('change',updateModel);
  const detail = document.createElement('button');
  detail.type = 'button';
  detail.className = 'view-button';
  detail.id = 'kit-current-work';
  detail.textContent = 'Focus current work';
  detail.addEventListener('click',() => {
    const step = phases[Number(phase.value)-1];
    focusPart(undefined,step.detailOrbit ?? [-35,69],true);
  });
  byId('kit-reset').after(detail);
  const underside = document.createElement('button');
  underside.type = 'button';
  underside.className = 'view-button';
  underside.id = 'kit-underside';
  underside.textContent = 'Underside view';
  underside.addEventListener('click',() => {
    if (!focusBuildArea?.('belly-cleats-1')) focusPart(undefined,[-7,116]);
  });
  byId('kit-rear').after(underside);
}

function choosePhase(number) {
  if (!model) return;
  if (phase.options[number-1]?.disabled) {
    const candidate = allParts.find(part => part.bench===number && part.case);
    const drawer = candidate && drawers.find(item => item.case===candidate.case);
    if (drawer) drawerPicker.value = String(drawer.id);
  }
  phase.value = String(number);
  updatePhase();
}

function benchIncludes(part,mode,active) {
  if (mode === 'panel-pair') return phases[active-1].fitParts.includes(part.id);
  if (!part.bench || part.bench > active) return false;
  const drawer = Number(drawerPicker.value);
  const cabinet = drawers.find(item => item.id === drawer)?.case;
  if (mode === 'nose-lip' || mode === 'crown-lid' || mode === 'crown-seats' || mode === 'crown-ribs') return part.module === mode;
  if (mode === 'pods') return part.module === podPicker.value;
  if (mode === 'drawers') return part.drawer === drawer ||
    part.keeperFor === drawer && phases[active-1].key === 'drawer-latch-cover';
  if (mode === 'keeper-fit') return part.keeperFor ? part.keeperFor === drawer :
    part.drawer === drawer || part.module === 'tall' && part.case === cabinet;
  if (mode === 'tall') return part.module === 'tall' && part.case === cabinet;
  if (mode === 'dryfit') return part.drawer === drawer || part.module === 'tall' && part.case === cabinet;
  return part.module === mode;
}

function isBearing(part) {
  return ['rear-roof-posts','rear-roof-caps','side-roof-brackets','front-posts','front-header','landing-dock','wide-deck-seam'].includes(part.module) || (part.node >= 614 && part.node <= 637 && !part.name.includes('isolation pad'))
    || part.module?.startsWith('runner-') || part.id.startsWith('SS') || part.id.startsWith('W0');
}

function installedAt(part,phase) {
  return part.phase <= phase && (part.removePhase === undefined || phase < part.removePhase);
}

function isStair(part) {
  return ['low','tall','drawers','guard','stair','inboard-rail','shared-stair-wall'].includes(part.module)
    || part.module?.startsWith('outboard-guard');
}


function isTransfer(part) {
  return isStair(part) || (part.node >= 626 && part.node <= 630) ||
    [403,405,406,407,409,422,423,437,442,455,681,688].includes(part.node);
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
  const probe = new Mesh(new CylinderGeometry(.5,.5,.005,40),profile);
  group.add(probe);
  group.visible = false;
  assembly.add(group);
  return {
    group,
    show(leg,diameter,gap) {
      const [x,z] = leg.sampleMm;
      probe.position.set(x/1000,data.bottomMm/1000,-z/1000);
      probe.scale.set(diameter/1000,1,diameter/1000);
      profile.color.set(gap < 0 ? 0xa84325 : 0x239a92);
    }
  };
}

function placementSegment(waypoints,progress) {
  const end = waypoints.findIndex((point,i)=>i > 0 && point.at >= progress);
  const a = waypoints[end-1], b = waypoints[end];
  return [a,b,(progress-a.at)/(b.at-a.at)];
}

function placementOffset(waypoints,progress) {
  const [a,b,t] = placementSegment(waypoints,progress);
  return a.offset.clone().lerp(b.offset,t);
}

function applyPlacement(object, route, progress, turn) {
  const [a,b,t] = placementSegment(route,progress);
  if (turn) {
    const {pivot,axis} = turn;
    const rotation = new Quaternion().setFromAxisAngle(axis,a.angle+(b.angle-a.angle)*t);
    object.position.sub(pivot).applyQuaternion(rotation).add(pivot);
    object.quaternion.premultiply(rotation);
  }
  object.position.add(a.offset.clone().lerp(b.offset,t));
}

function serviceParts(service) {
  return service.parts ?? [service.part];
}

function prepare(gltf,data) {
  const geometry = buildLanderGeometry(gltf,data);
  addOrientedProfiles(geometry,data.parts);
  const {assembly,entries} = geometry;
  const context = gltf.scene.children.filter(object => object !== assembly);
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
  const ribInterfaces = new Set(data.parts.filter(part=>part.rib)
    .flatMap(part=>[part.id,part.rib.anchor,part.rib.foot]));
  const assemblyCenter = new Box3().setFromObject(assembly).getCenter(new Vector3());
  const phaseNumber = new Map(data.phases.map((step,i)=>[step.key,i+1]));
  const cameraBands = [
    ['place-case-1','landing-base',[-62,66],isStair],
    ['landing-base','original-3',[-34,58],isStair],
    ['original-3','stair-edge-deck-seats',[-33,69]],
    ['stair-edge-deck-seats','rear-frame-bench',[-36,51]],
    ['rear-frame-bench','inboard-top-rail',[-27,68]],
    ['inboard-top-rail','insert-drawer-1',[-60,69],isStair],
    ['insert-drawer-1','habitat-worktop-fit',[-72,74],isStair],
    ['habitat-worktop-fit','cockpit-aft',[-22,76]],
    ['cockpit-aft','belly-cleats-1',[-28,74]],
    ['belly-cleats-1','nose-fit-port',[-9,113]],
  ].flatMap(([first,after,angle,predicate]) => {
    const from = phaseNumber.get(first), until = phaseNumber.get(after);
    if (!from || !until || from>=until) return [];
    const bounds = new Box3();
    for (const entry of objects) {
      if (entry.part.removePhase || !(predicate ? predicate(entry.part) :
          entry.part.phase>=from && entry.part.phase<until)) continue;
      bounds.union(new Box3().setFromObject(entry.object));
    }
    return bounds.isEmpty() ? [] : [{from,until,angle,bounds}];
  });
  focusBuildArea = key => {
    const number = key ? phaseNumber.get(key) : Number(phase.value);
    const area = cameraBands.find(band=>band.from<=number && number<band.until);
    if (!area) return false;
    const aspect = stage.clientWidth/Math.max(1,stage.clientHeight);
    const distance = Math.max(1.1,area.bounds.getSize(new Vector3()).length()*1.68/Math.min(1,aspect));
    model.setView({name:'detail',detail:{target:area.bounds.getCenter(new Vector3()).toArray(),orbit:[...area.angle,distance]}});
    return true;
  };
  const serviceSteps = new Map(data.phases.flatMap(step => step.service
    ? serviceParts(step.service).map(id => [id,step]) : []));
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
      if (entry.part.pod) movement.set(0,0,(entry.center.z-center.z)*5);
      if (entry.part.module === 'nose-lip') movement.set(0,(entry.center.y-center.y)*5,0);
      entry.pieces = toLocal(entry.object.parent,movement);
      entry.group = toLocal(entry.object.parent,outward);
      const drawer = data.drawers.find(item => item.id === entry.part.drawer);
      const approach = entry.part.rib ? entry.part.rib.approachMm.map(mm=>mm/1000)
        : ['rear-roof-posts','rear-roof-caps','side-roof-brackets'].includes(entry.part.module) ? [0,.065,0]
        : entry.part.module === 'crown-bolts' ? [0,-.046,0]
        : entry.part.module === 'wall-blocks' ? [0,0,.065]
        : entry.part.module === 'wall-bolts' ? [0,0,.185]
        : drawer ? [-drawer.serviceTravelMm/1000,0,0]
        : entry.part.case ? [-.85,0,0] : entry.part.phase === 2 ? [0,.20,.85] : [-.85,.20,.25];
      const step = data.phases[entry.part.phase-1];
      const waypoints = entry.part.module === 'crown-lid'
        ? data.crownApproach : step.panelApproach ?? step.roofApproach;
      const route = waypoints
        ? waypoints.map(point=>({at:point.at,offset:point.offsetMm.map(mm=>mm/1000),
                                angle:(point.pitchDeg ?? 0)*Math.PI/180}))
        : [{at:0,offset:approach},{at:100,offset:[0,0,0]}];
      entry.approach = route.map(({at,offset,angle})=>({
        at,angle,offset:toLocal(entry.object.parent,new Vector3(...offset))
      }));
      const turnAbout = (pivot, axis) => {
        const parent = entry.object.parent;
        const worldPivot = assembly.getWorldPosition(new Vector3())
          .add(new Vector3(...pivot.map(mm=>mm/1000)));
        const handedness = Math.sign(parent.matrixWorld.determinant());
        return {pivot:parent.worldToLocal(worldPivot),
                axis:toLocal(parent,axis).normalize().multiplyScalar(handedness)};
      };
      if (step.placementPivotMm) {
        entry.placementTurn = turnAbout(step.placementPivotMm,new Vector3(1,0,0));
      }
      const serviceStep = serviceSteps.get(entry.part.id);
      if (serviceStep) {
        entry.serviceRoute = serviceStep.panelApproach.map(({at,offsetMm,yawDeg=0})=>({
          at,offset:toLocal(entry.object.parent,new Vector3(...offsetMm.map(mm=>mm/1000))),
          angle:yawDeg*Math.PI/180
        }));
        if (serviceStep.service.pivotMm) {
          // Portable exports remove the assembly translation and retain its reflection.
          entry.turn = turnAbout(serviceStep.service.pivotMm,new Vector3(0,1,0));
        }
      }
      if (entry.turn || entry.placementTurn) entry.orientation = entry.object.quaternion.clone();
      if (entry.part.latchCover) {
        entry.coverService = toLocal(entry.object.parent,new Vector3(entry.part.latchCover.serviceMm/1000,0,0));
      }
      entry.travel = toLocal(entry.object.parent,new Vector3(-data.drawerStroke/1000,0,0));
    }
  }
  let lastVisible = [];
  let highlighted = [];
  const highlights = new Map();
  const highlightColor = new Color(0xffad43);
  abort.signal.addEventListener('abort',() => {
    for (const material of highlights.values()) material.dispose();
  },{once:true});
  updateModel = () => {
    const active = Number(phase.value);
    const bench = phases[active-1].bench;
    const separateBenchParts = ['low','tall','keeper-fit'].includes(bench);
    const coverFit = phases[active-1].key === 'drawer-latch-cover';
    const fraction = Number(spread.value)/100;
    const pieces = explodeMode.value === 'parts';
    const drawerView = storage.getAttribute('aria-pressed') === 'true';
    const bearingOnly = bearingView.getAttribute('aria-pressed') === 'true';
    const transferOnly = transferView.getAttribute('aria-pressed') === 'true';
    const service = !drawerView && !bearingOnly && !transferOnly ? phases[active-1].service : null;
    for (const [mesh,material] of highlighted) mesh.material = material;
    highlighted = [];
    overlay.group.visible = transferOnly && !inspectPart.value;
    if (transferOnly) {
      const leg = data.transfer.legs[entryLeg.selectedIndex];
      const diameter = Number(entryWidth.value);
      const gap = leg.clearanceMm + (data.transfer.diameterMm-diameter)/2;
      const limiting = data.parts.find(part => part.id === leg.limitingPart).name.split(' | ').at(-1);
      overlay.show(leg,diameter,gap);
      const measurement = `${Math.round(Math.abs(gap))} mm`;
      entryResult.value = gap < 0 ? `Overlaps the ${limiting} by ${measurement}.`
        : `${measurement} minimum clearance at the ${limiting}.`;
    }
    const drawer = Number(drawerPicker.value);
    const travel = Number(drawerTravel.value)/100;
    const crownOnly = !drawerView && !transferOnly && !bearingOnly && crownDetail.checked && !inspectPart.value;
    const isolateCrown = crownOnly && phases[active-1].key === 'crown-bolts';
    const isolateRibs = crownOnly && phases[active-1].key === 'crown-rib-fit';
    for (const object of context) object.visible = room.checked && (!bench || drawerView);
    lastVisible = [];
    for (const entry of objects) {
      const {object,part,origin} = entry;
      const available = transferOnly ? isTransfer(part) : bearingOnly ? isBearing(part) : drawerView ? isStair(part) :
        (bench ? benchIncludes(part,bench,active) : installedAt(part,active) || service?.marks.includes(part.id));
      // Three.js skips an object only when visible is explicitly false.
      object.visible = Boolean(available) && (!inspectPart.value || part.id === inspectPart.value)
        && !service?.hidden.includes(part.id)
        && (!isolateRibs || ribInterfaces.has(part.id))
        && (!isolateCrown || ['crown-lid','crown-seats','crown-bolts'].includes(part.module));
      if (object.visible) lastVisible.push(object);
      object.position.copy(origin);
      if (entry.orientation) object.quaternion.copy(entry.orientation);
      if (service?.staged?.parts.includes(part.id)) {
        object.position.add(toLocal(object.parent,new Vector3(...service.staged.offsetMm.map(mm=>mm/1000))));
      }
      const currentPart = active === (bench ? part.bench : part.phase);
      if (highlightNew?.checked && object.visible && currentPart && !drawerView && !bearingOnly && !transferOnly) {
        object.traverse(mesh => {
          const finish = mesh.material;
          if (!mesh.isMesh || !finish?.emissive || finish.transparent) return;
          if (!highlights.has(finish)) {
            const marked = finish.clone();
            marked.color.lerp(highlightColor,.45);
            marked.emissive.setHex(0xa05c12);
            marked.emissiveIntensity = .4;
            highlights.set(finish,marked);
          }
          highlighted.push([mesh,finish]);
          mesh.material = highlights.get(finish);
        });
      }
      const amount = drawerView || transferOnly || pieces && (!bench || separateBenchParts) && !currentPart ? 0 : fraction;
      object.position.addScaledVector(pieces ? entry.pieces : entry.group,amount);
      if (service && serviceParts(service).includes(part.id)) {
        applyPlacement(object,entry.serviceRoute,Number(placeProgress.value),entry.turn);
      } else if (!drawerView && coverFit && entry.coverService) {
        object.position.addScaledVector(entry.coverService,1-Number(placeProgress.value)/100);
      } else if (!bench && !drawerView && phases[active-1].placement && part.phase === active) {
        applyPlacement(object,entry.approach,Number(placeProgress.value),entry.placementTurn);
      }
      const inPlacement = phases[active-1].placement && active === part.phase && Number(placeProgress.value) < 100;
      if (!inPlacement && part.drawer === drawer && (drawerView || ['dryfit','keeper-fit'].includes(bench) || (!bench && active >= part.phase))) {
        object.position.addScaledVector(entry.travel,travel);
      }
      if (part.module === 'uprights') {
        for (const stud of object.children) {
          const {originalX,boardSide} = stud.userData;
          if (boardSide) stud.position.x = originalX + boardSide * (pieces ? amount * .11 : 0);
        }
      }
    }
    const placement = (!bench || coverFit) && !drawerView && !bearingOnly && !transferOnly &&
      phases[active-1].placement && Number(placeProgress.value) < 100;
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
  focusPart = (id,angle = [-45,72],introduced = false) => {
    const step = Number(phase.value);
    const focus = id ? [entries.get(id)] : lastVisible;
    if (!model || !focus.length || !focus[0]) return;
    const bounds = new Box3();
    if (introduced) {
      const currentStep = phases[step-1];
      const service = currentStep.service;
      const moved = service ? serviceParts(service) : [];
      const targets = moved.length ? moved : currentStep.reviewParts ?? currentStep.fitParts;
      for (const entry of objects) {
        if (!entry.object.visible ||
            (targets ? !targets.includes(entry.part.id) : (currentStep.bench ? entry.part.bench : entry.part.phase) !== step)) continue;
        const current = new Box3().setFromObject(entry.object);
        bounds.union(current);
        if (phases[step-1].key === 'drawer-latch-cover' && entry.coverService) {
          const parent = entry.object.parent;
          const travel = parent.localToWorld(entry.coverService.clone()).sub(parent.localToWorld(new Vector3()));
          const progress = Number(placeProgress.value)/100;
          bounds.union(current.clone().translate(travel.clone().multiplyScalar(progress)));
          bounds.union(current.clone().translate(travel.multiplyScalar(progress-1)));
        } else if (entry.placementTurn && currentStep.placement) {
          const object = entry.object;
          const position = object.position.clone();
          const orientation = object.quaternion.clone();
          for (const point of entry.approach) {
            object.position.copy(entry.origin);
            object.quaternion.copy(entry.orientation);
            applyPlacement(object,entry.approach,point.at,entry.placementTurn);
            bounds.union(new Box3().setFromObject(object));
          }
          object.position.copy(position);
          object.quaternion.copy(orientation);
        } else if (phases[step-1].placement) {
          const parent = entry.object.parent;
          const route = service ? entry.serviceRoute : entry.approach;
          const currentOffset = parent.localToWorld(placementOffset(route,Number(placeProgress.value)));
          for (const point of route) {
            const delta = parent.localToWorld(point.offset.clone()).sub(currentOffset);
            bounds.union(current.clone().translate(delta));
          }
        }
      }
    } else {
      for (const object of focus) bounds.union(new Box3().setFromObject(object));
    }
    if (bounds.isEmpty()) return;
    const aspect = stage.clientWidth / Math.max(1,stage.clientHeight);
    const inspected = allParts.find(part=>part.id === id);
    const defaultMinimum = inspected?.seat || inspected?.rib || inspected?.hardware ? .24
      : phases[step-1].key === 'drawer-latch-cover' ? .46 : phases[step-1].bench === 'pods' ? .55 : 1.1;
    const minimum = phases[step-1].detailMinDistance ?? defaultMinimum;
    const distance = Math.max(minimum,bounds.getSize(new Vector3()).length()*1.68 / Math.min(1,aspect));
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
  return tr;
}
function selectablePart(part,stayInPhase = false) {
  const button = document.createElement('button');
  button.className = 'view-button';
  button.textContent = `${part.id} · ${part.name.split(' | ').at(-1)}`;
  button.disabled = !model;
  button.addEventListener('click', () => {
    if (stayInPhase) {
      inspectPart.value = part.id;
      updateSelection();
      focusPart(part.id);
      byId('assembly-heading').scrollIntoView({block:'start'});
      inspectPart.focus({preventScroll:true});
      return;
    }
    if (part.pod) podPicker.value = part.module;
    if (part.drawer) drawerPicker.value = String(part.drawer);
    else if (part.keeperFor) drawerPicker.value = String(part.keeperFor);
    else {
      const drawer = drawers.find(item => item.case === part.case);
      if (drawer) drawerPicker.value = String(drawer.id);
    }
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
  function adjacent(delta) {
    let index = select.selectedIndex + delta;
    while (select.options[index]?.disabled) index += delta;
    return index;
  }
  for (const [id,delta] of [[previous,-1],[next,1]]) {
    const button = byId(id);
    button.disabled = false;
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-disabled') === 'true') return;
      select.selectedIndex = adjacent(delta);
      onChange();
    });
  }
  return () => {
    byId(previous).setAttribute('aria-disabled',adjacent(-1) < 0);
    byId(next).setAttribute('aria-disabled',adjacent(1) >= select.length);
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
function presentStock(data, query) {
  const byPart = new Map(data.parts.map(p => [p.id,p]));
  const [width,height] = data.sheetSize;
  const layoutMode = byId('kit-layout-mode');
  const offcut = byId('kit-offcut');
  const rotationReview = byId('kit-rotation-review');
  const oldCount = data.shelfBaseline.reduce((sum,row) => sum+row.count,0);
  const plan = () => layoutMode.value === 'locked' ? data.grainSheets : data.sheets;
  const rotated = data.sheets.flatMap((item,index) => item.panels
    .filter(part=>part.rotated).map(blank=>({blank,index})));
  const stockByPart = new Map();
  let selectedBlank;
  const matchesBlank = part => part.id === selectedBlank?.id && part.part === selectedBlank.part;
  const cutsByPart = new Map();
  const seamRailBoards = data.seamRailBoards ?? [];
  for (const [stock,boards] of [['2×4',data.boards],['4×4',seamRailBoards]]) {
    for (const [i,board] of boards.entries()) {
      for (const cut of board) {
        if (!cutsByPart.has(cut.part)) cutsByPart.set(cut.part,[]);
        cutsByPart.get(cut.part).push(`${cut.id} · ${stock} board ${i+1} · ${cut.length} mm`);
      }
    }
  }
  const reasons = new Map();
  for (const {part,reason} of data.held) {
    if (!reasons.has(part)) reasons.set(part,[]);
    reasons.get(part).push(reason);
  }
  const modeName = () => layoutMode.value === 'locked' ? 'rotation locked' : 'rotation allowed';
  function listSheets() {
    const selected = Math.max(0,sheet.selectedIndex);
    sheet.replaceChildren(...plan().map((item,i) => new Option(`Sheet ${i+1} · ${stockNames[item.stock]}`,i)));
    stockByPart.clear();
    for (const [index,item] of plan().entries()) {
      for (const blank of item.panels) {
        if (!stockByPart.has(blank.part)) stockByPart.set(blank.part,[]);
        stockByPart.get(blank.part).push({blank,index});
      }
    }
    const same = plan().findIndex(item=>item.panels.some(matchesBlank));
    sheet.selectedIndex = same >= 0 ? same : Math.min(selected,sheet.length-1);
  }
  byId('kit-packing').textContent =
    `${data.grainSheets.length} sheets with all blanks aligned or ${data.sheets.length} sheets with ${rotated.length} blanks turned 90°. The same blanks take ${oldCount} sheets in rows. Verify the grain and face before fabrication.`;
  listSheets();
  const requestedSheet = Number(query.get('sheet'));
  if (Number.isInteger(requestedSheet) && requestedSheet >= 1 && requestedSheet <= plan().length) {
    sheet.selectedIndex = requestedSheet - 1;
  }
  if (query.get('offcut') === '1') offcut.checked = true;
  function renderSheet() {
    const item = plan()[Number(sheet.value)];
    if (!item.panels.some(matchesBlank)) selectedBlank = undefined;
    byId('kit-blank-selected').textContent = selectedBlank ? `Highlighted blank ${selectedBlank.id}.` : '';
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
      if(matchesBlank(p)) rect.classList.add('kit-highlighted-blank');
      svg.append(rect);
      if (p.outline?.length > 2) {
        const points = p.outline.map(([x,y]) => `${p.x+3+x},${p.y+3+y}`).join(' ');
        svg.append(svgElement('polygon',{points,fill:shade ?? '#75a58e',stroke:'#315f4b','stroke-width':2}));
      }
      for (const opening of p.openings ?? []) {
        const points = opening.map(([x,y]) => `${p.x+3+x},${p.y+3+y}`).join(' ');
        svg.append(svgElement('polygon',{points,fill:'#f7f3eb',stroke:'#754933','stroke-width':3}));
      }
      if (p.w >= 95 && p.h >= 34) {
        const label = svgElement('text',{x:p.x+8,y:p.y+25,'font-size':24,fill:'#173f35',stroke:'#fff','stroke-width':5,'paint-order':'stroke'});
        label.textContent = p.id;
        svg.append(label);
      }
      const columns = [p.id,selectablePart(byPart.get(p.part)),`${p.w} × ${p.h} mm${p.split?' · split allowance':''}${p.rotated?' · rotated 90°':''}`];
      if (paint.checked) columns.push(finishCell(finishes));
      const tr = row(table,columns);
      if (matchesBlank(p)) tr.classList.add('kit-highlighted-row');
    }
    byId('kit-nest').replaceChildren(svg);
  }
  function jumpToBlank(blank,index) {
    selectedBlank = blank;
    sheet.selectedIndex = index;
    renderSheet();
    byId('plywood-heading').scrollIntoView({block:'start'});
    sheet.focus({preventScroll:true});
  }
  for (const {blank,index} of rotated) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'view-button';
    button.textContent = `${blank.id} · sheet ${index+1}`;
    button.addEventListener('click',()=>jumpToBlank(blank,index));
    rotationReview.append(button);
  }
  renderPhaseStock = () => {
    const index = Number(phase.value);
    const step = phases[index-1];
    const moved = step.service ? serviceParts(step.service) : [];
    const cabinet = drawers.find(item=>item.id===Number(drawerPicker.value))?.case;
    const removed = allParts.filter(part => part.removePhase === index && !phases[part.phase-1].inspection);
    const parts = allParts.filter(part => {
      if (part.name.includes('isolation pad')) return false;
      if (moved.length) return moved.includes(part.id);
      if (step.reviewParts) return step.reviewParts.includes(part.id);
      if (step.bench === 'panel-pair') return step.fitParts.includes(part.id);
      if (step.bench === 'dryfit') return part.drawer===Number(drawerPicker.value) ||
        part.module==='tall' && part.case===cabinet && part.bench!==undefined;
      if (step.bench) return part.bench===index && benchIncludes(part,step.bench,index);
      return part.phase===index;
    });
    const body = byId('kit-phase-stock-items');
    body.replaceChildren();
    const partSummary = moved.length ? `Parts moved for service (${parts.length})`
        : step.reviewParts ? `Parts to inspect (${parts.length})`
        : step.inspection ? `Clearance checks (${parts.length})`
        : `${['dryfit','panel-pair'].includes(step.bench) ? 'Parts in this dry-fit' : 'Parts added in this phase'} (${parts.length})`;
    const removalSummary = removed.length ? `Temporary parts removed (${removed.length})` : '';
    byId('kit-phase-stock-summary').textContent = parts.length || !removed.length
      ? [partSummary,removalSummary].filter(Boolean).join(' · ')
      : removalSummary;
    for (const part of removed) {
      const li = document.createElement('li');
      li.textContent = `${part.id} · ${part.name}`;
      body.append(li);
    }
    for (const part of parts) {
      const li = document.createElement('li');
      li.append(selectablePart(part,true));
      const blanks = stockByPart.get(part.id) ?? [];
      if(blanks.length){
        const links = document.createElement('div');
        links.className = 'kit-phase-blanks';
        for (const {blank,index} of blanks) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'view-button';
          button.textContent = `Sheet ${index+1} · ${blank.id}`;
          button.addEventListener('click',()=>jumpToBlank(blank,index));
          links.append(button);
        }
        li.append(links);
      }
      const timber = cutsByPart.get(part.id) ?? [];
      for (const note of [...timber,...(reasons.get(part.id) ?? [])]) {
        const line = document.createElement('p');
        line.className = 'quiet';
        line.textContent = note;
        li.append(line);
      }
      if (!blanks.length && !timber.length && !reasons.has(part.id)) {
        const line = document.createElement('p');
        line.className = 'quiet';
        line.textContent = 'No separate stock blank listed.';
        li.append(line);
      }
      body.append(li);
    }
  };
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
  byId('kit-lumber-summary').textContent = `${[...lengths].map(([length,count]) => `${count} cuts at ${units(length)}`).join(' · ')} from ${data.boards.length} nominal 8 ft boards for the frame, rail and trim.`;
  const budgetBreakdown = byId('kit-budget-breakdown');
  if (seamRailBoards.length) {
    const qualifier = budgetBreakdown ? '.' : ', priced separately from the subtotal.';
    byId('kit-lumber-summary').textContent += ` Seam rails add ${seamRailBoards.length} nominal 8 ft 4×4s${qualifier}`;
  }
  for (const [i,board] of data.boards.entries()) {
    row(byId('kit-boards'),[`Board ${i+1}`,board.map(c => `${c.id} (${c.part}) · ${units(c.length)}`).join(', '),
      units(width-24-board.reduce((sum,c) => sum+c.length+4,0))]);
  }
  const inputs = ['kit-price-heavy','kit-price-light','kit-price-stud'].map(byId);
  const additions = budgetBreakdown ? [
    {input:byId('kit-price-rail'), quantity:seamRailBoards.length, label:'4×4 boards'},
    {input:byId('kit-price-slide'), quantity:data.drawers.length, label:'slide pairs'},
    {input:byId('kit-price-latch'), quantity:data.drawers.length, label:'latch assemblies'},
  ] : [];
  const headerPrice = byId('kit-price-header');
  if (budgetBreakdown && headerPrice) {
    additions.push({
      input:headerPrice,
      quantity:data.parts.filter(part => part.module === 'front-header').length,
      label:'front header members',
    });
  }
  const currency = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
  const result = byId('kit-cost');
  function price() {
    const counts = ['threeQuarter','half'].map(kind => plan().filter(s => s.stock === kind).length);
    counts.push(data.boards.length);
    const base = counts.reduce((sum,n,i) => sum+n*inputs[i].valueAsNumber,0);
    if (inputs.some(input => !input.validity.valid) || !Number.isFinite(base) ||
        additions.some(({input}) => !input.validity.valid)) {
      result.textContent = 'Enter valid unit prices to calculate the subtotal.';
      if (budgetBreakdown) budgetBreakdown.textContent = '';
      return;
    }
    if (!budgetBreakdown) {
      result.textContent = `${currency.format(base)} wood subtotal (${modeName()}) · ${counts[0]} heavy sheets, ${counts[1]} light sheets, ${counts[2]} boards`;
      return;
    }
    const [rail,slides,latches,header = 0] = additions.map(({input,quantity}) => quantity * (input.valueAsNumber || 0));
    const missing = additions.filter(({input,quantity}) => quantity > 0 && input.value === '')
      .map(({label,quantity}) => `${quantity} ${label}`);
    const wood = base + rail + header;
    const hardware = slides + latches;
    budgetBreakdown.textContent = `Priced wood ${currency.format(wood)}` +
      (data.drawers.length ? ` · Priced drawer hardware ${currency.format(hardware)}` : '') +
      (missing.length ? ` · Awaiting prices for ${missing.join(', ')}` : '');
    result.textContent = `${currency.format(wood+hardware)} priced subtotal (${modeName()})`;
  }
  for (const input of [...inputs,...additions.map(item => item.input)]) input.addEventListener('input',price);
  layoutMode.addEventListener('change',() => {
    rotationReview.hidden = layoutMode.value !== 'rotate' || !rotated.length;
    listSheets();
    renderSheet();
    price();
    renderPhaseStock();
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
let setPanelStops;
let uprightSection = [];
function updatePhase(selected = '', mode = 'assembly') {
  const cabinet = drawers.find(drawer => drawer.id === Number(drawerPicker.value))?.case;
  for (const [index,step] of phases.entries()) {
    if (!step.caseScoped) continue;
    phase.options[index].disabled = !allParts.some(part => part.bench === index+1 && part.case === cabinet);
  }
  while (phase.options[phase.selectedIndex]?.disabled) phase.selectedIndex -= 1;
  const number = Number(phase.value);
  const step = phases[number-1];
  cancelAnimationFrame(placementFrame);
  if ((step.service?.parts || step.placementPivotMm) && mode === 'assembly') spread.value = '0';
  placeProgress.value = step.service ? '0' : '100';
  const showCrownApproach = mode === 'assembly' && step.key === 'crown-fit';
  const showRoofApproach = mode === 'assembly' && Boolean(step.roofApproach);
  const showShoulderApproach = mode === 'assembly' && Boolean(step.panelApproach);
  const placed = (step.service && step.panelApproach?.[0]?.label)
    || (showCrownApproach || showRoofApproach || showShoulderApproach ? 'Seated' : '100%');
  byId('kit-placement-value').value = placed;
  if (showCrownApproach || showRoofApproach || showShoulderApproach) placeProgress.setAttribute('aria-valuetext',placed);
  else placeProgress.removeAttribute('aria-valuetext');
  crownWaypoints.hidden = !showCrownApproach;
  roofWaypoints.hidden = !showRoofApproach;
  shoulderWaypoints.hidden = !showShoulderApproach;
  setPanelStops?.(showShoulderApproach ? step.panelApproach : []);
  byId('kit-install-preview').hidden = mode !== 'assembly' || !step.placement;
  playPlacement.textContent = step.service ? 'Play service route'
    : showRoofApproach || showShoulderApproach ? 'Play placement route' : 'Play placement';
  byId('kit-placement-note').textContent = step.placementNote ?? (showShoulderApproach
    ? 'Use the stops in reverse to preview removal after releasing the fasteners.'
    : showRoofApproach
    ? 'Model clearance from bench height. Measure overhead obstructions and verify lifting equipment and support on site.'
    : 'Illustrative placement. Check handling and clearance on site.');
  byId('kit-crown-detail-control').hidden = mode !== 'assembly' ||
    !['crown-rib-fit','crown-bolts'].includes(step.key);
  byId('kit-pod-review').hidden = step.bench !== 'pods';
  byId('kit-canopy-review').hidden = mode !== 'assembly' || !/^(canopy|cupola|crown)-/.test(step.key);
  const cradle = byId('kit-cradle-review');
  cradle.hidden = mode !== 'assembly' || !step.roofSeam;
  if (step.roofSeam) {
    const link = cradle.firstElementChild;
    link.href = `lander-roof-fixtures.html#${step.roofSeam}`;
    link.textContent = step.key === 'aft-roof-rests' ? 'Open the CNC roof rest profiles' : 'Open the matching CNC cradle setup';
  }
  byId('kit-case-review').hidden = mode !== 'assembly' || !['low','tall','keeper-fit'].includes(step.bench);
  if (mode === 'assembly' && step.key.startsWith('insert-drawer-')) {
    drawerPicker.value = step.key.slice('insert-drawer-'.length);
  }
  if (!step.bench || step.bench === 'keeper-fit') {
    drawerTravel.value = '0';
    byId('kit-drawer-value').value = '0 mm';
    updateAisle?.();
  }
  inspectPart.replaceChildren(new Option('All visible parts',''));
  for (const part of allParts.filter(p => (mode === 'transfer' ? isTransfer(p) : mode === 'bearing' ? isBearing(p)
    : mode === 'storage' ? isStair(p) : step.bench ? benchIncludes(p,step.bench,number)
      : installedAt(p,number) || step.service?.marks.includes(p.id)) && !p.name.includes('isolation pad')
    && !(mode === 'assembly' && step.service?.hidden.includes(p.id)))) {
    inspectPart.add(new Option(`${part.id} · ${part.name.split(' | ').at(-1)}`,part.id));
  }
  inspectPart.value = selected;
  storage.setAttribute('aria-pressed',mode === 'storage');
  bearingView.setAttribute('aria-pressed',mode === 'bearing');
  transferView.setAttribute('aria-pressed',mode === 'transfer');
  byId('kit-phase-count').value = `Phase ${number} of ${phases.length}`;
  if (phaseSlider) {
    phaseSlider.value = number;
    phaseSlider.setAttribute('aria-valuetext',`Phase ${number} of ${phases.length} · ${step.name}`);
    const activeMilestone = [...document.querySelectorAll('.kit-milestone-links button')].findLast(b => Number(b.dataset.phase)<=number);
    for (const button of document.querySelectorAll('.kit-milestone-links button')) {
      if (button===activeMilestone) button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    }
    if (mode==='assembly') {
      const url = new URL(location.href);
      url.searchParams.set('step',step.key);
      url.searchParams.delete('phase');
      if (url.href!==location.href) history.replaceState(null,'',url);
    }
  }
  byId('kit-phase-note').textContent = mode === 'transfer'
    ? `The fixed returns are about ${transferEvidence.openingMm} mm apart. A ${transferEvidence.diameterMm} mm crouch proxy along the marked route leaves about ${transferEvidence.marginMm} mm minimum radial clearance to modeled parts. Compare footprints at the landing, returns and seat approach. Check the full motion, footwear, landing and guards with a physical mockup.`
    : mode === 'bearing'
    ? `Five paired uprights carry the modeled deck beams. The front header spans the doorway with ${bearingEvidence.longestClearBeamSpanMm.toLocaleString()} mm between the post faces. The landing rim reaches the fixed case side. Check the beam sections, load path, connections and floor before relying on the assembly. The wall blocks and accessible bolts show the intended lateral restraint.`
    : `${step.name}. ${step.note}`;
  syncPhases();

  updateSelection();
  entryCheck.hidden = mode !== 'transfer';
  byId('kit-phase-stock').hidden = mode !== 'assembly';
  if (mode==='assembly') renderPhaseStock?.();
  if (!selected && !cameraLock?.checked) resetView?.();
}
function updateSelection() {
  const part = allParts.find(p => p.id === inspectPart.value);
  const upright = part?.module === 'uprights';
  const detail = upright ? ` · two separate boards, each ${uprightSection.join(' × ')} mm actual cross-section`
    : part?.seat?.slot ? ` · ${part.seat.slot.widthMm} mm wide recess routed ${part.seat.slot.depthMm} mm deep on the mating face`
    : part?.rib ? ` · bridges ${part.rib.anchor} and ${part.rib.foot}`
    : part?.deckOpening?.pocketMm ? ' · 94 × 43 mm nominal through-opening for the aft post'
    : part?.module === 'cockpit-deck-seats' ? ' · connection envelope pending fastener design'
    : part?.bracket ? ` · post ${part.bracket.post} to ${part.bracket.rib} and its mate`
    : part?.bearing ? ` · passes through ${part.bearing.cassette} and bears on ${part.bearing.beam}`
    : part?.lid ? ' · four 9 mm nominal through-bores for the capture nuts'
    : '';
  byId('kit-part-note').textContent = part ? `Isolating ${part.id} · ${phases[part.phase-1].name}${detail}` : phases[Number(phase.value)-1].bench ? 'Bench work is shown on its own before installation.' : 'Installed parts from earlier phases stay visible.';
  updateModel?.();
}
async function start() {
  const recipe = document.body.dataset.kit ?? 'lander-kit.json';
  const response = await fetch(`./${recipe}${new URL(import.meta.url).search}`,{signal:abort.signal});
  if (!response.ok) throw new Error('Stock estimate unavailable');
  const data = await response.json();
  allParts = data.parts;
  bearingEvidence = data.bearing;
  transferEvidence = data.transfer;
  for (const [i,leg] of data.transfer.legs.entries()) entryLeg.add(new Option(leg.name,String(i)));
  for (const delta of [0,30,60]) {
    const diameter = data.transfer.diameterMm + delta;
    entryWidth.add(new Option(`${diameter} mm diameter`,String(diameter)));
  }
  entryLeg.value = '1';
  for (const control of [entryLeg,entryWidth]) control.addEventListener('change',() => updateModel?.());
  phases = data.phases;
  stairReadyPhase = data.stairReadyPhase;
  drawers = data.drawers;
  const hasDrawers = drawers.length > 0;
  storage.hidden = !hasDrawers;
  drawerPicker.closest('label').hidden = !hasDrawers;
  drawerTravel.closest('label').hidden = !hasDrawers;
  byId('kit-aisle').hidden = !hasDrawers;
  byId('kit-drawer-capacity').hidden = !hasDrawers;
  for (const drawer of drawers) drawerPicker.add(new Option(drawer.label,drawer.id));
  const capacity = drawers.reduce((sum,{depth,width,height}) => sum+depth*width*height/1e6,0);
  byId('kit-drawer-capacity').textContent = `${drawers.length} modeled drawer envelopes provide about ${Math.round(capacity)} L of combined nominal interior volume. This is a spatial estimate before hardware, corner relief and fit tolerances.`;
  uprightSection = data.uprightSectionMm;
  phases.forEach(({name},index) => phase.add(new Option(`${index+1} · ${name}`,index+1)));
  const query = new URLSearchParams(location.search);
  const namedPhase = phases.findIndex(step => step.key === query.get('step')) + 1;
  const requested = Number(query.get('phase'));
  phase.value = String(namedPhase || (Number.isInteger(requested) && requested >= 1 && requested <= phases.length
    ? requested : phases.length));
  if (drawers.some(drawer => drawer.id === Number(query.get('drawer')))) {
    drawerPicker.value = String(Number(query.get('drawer')));
  } else if (phases[namedPhase-1]?.caseScoped) {
    const firstCase = allParts.find(part => part.bench === namedPhase).case;
    drawerPicker.value = String(drawers.find(drawer => drawer.case === firstCase).id);
  }
  const fieldAisle = byId('kit-measured-aisle');
  const aisleResult = byId('kit-aisle-clearance');
  const serviceResult = byId('kit-service-clearance');
  const projection = byId('kit-aisle-projection');
  updateAisle = () => {
    const drawer = drawers.find(item => item.id === Number(drawerPicker.value));
    if (!drawer) return;
    const measured = fieldAisle.valueAsNumber;
    if (!fieldAisle.validity.valid) {
      aisleResult.value = 'Enter a positive measurement in millimetres.';
      serviceResult.value = '';
      projection.style.width = '0%';
      return;
    }
    const hasMeasurement = Number.isFinite(measured);
    const closed = hasMeasurement ? measured : data.drawerAisle.closedMm;
    const extension = Math.round(data.drawerStroke * Number(drawerTravel.value) / 100);
    const left = Math.round(closed - extension);
    const serviceLeft = Math.round(closed - drawer.serviceTravelMm);
    const raisedLeft = left-data.drawerLatch.raisedMm;
    serviceResult.value = serviceLeft < 0
      ? `Insertion and removal · ${drawer.label} needs ${units(-serviceLeft)} more for ${drawer.serviceTravelMm} mm of straight travel.`
      : `Insertion and removal · ${units(serviceLeft)} remains after ${drawer.serviceTravelMm} mm of straight travel.`;
    const source = hasMeasurement ? 'Field measurement' : `Room model · ${data.drawerAisle.obstruction.toLowerCase()}`;
    projection.style.width = `${Math.min(100,100*extension/closed)}%`;
    aisleResult.value = left < 0
      ? `${source} · drawer reaches ${units(-left)} past the obstruction at this extension.`
      : `${source} · ${units(left)} remains at ${extension} mm extension with the pull folded. ${units(raisedLeft)} remains with the pull raised.`;
  };
  fieldAisle.disabled = false;
  fieldAisle.addEventListener('input',updateAisle);
  updateAisle();
  const renderSheet = presentStock(data, query);
  try {
    model = await openSection(stage,`../assets/models/${data.source}`,abort.signal,{
      prepare: gltf => prepare(gltf,data),
      label:'Lunar Lander assembly model',
      partEdges:true,
      lost: () => { status.textContent = '3D rendering stopped. Reload to restore the assembly view.'; }
    });
    const reset = () => {
      const active = Number(phase.value);
      const drawerView = storage.getAttribute('aria-pressed') === 'true';
      const step = phases[active-1];
      if (transferView.getAttribute('aria-pressed') === 'true') {
        focusPart(undefined,[-55,35]);
      } else if (!drawerView && step.key === 'drawer-latch-cover') {
        focusPart(undefined,[65,44],true);
      } else if (!drawerView && step.bench === 'panel-pair') {
        focusPart(undefined,[-39,50],true);
      } else if (drawerView || bearingView.getAttribute('aria-pressed') === 'true' || step.bench) {
        focusPart(undefined,drawerView ? [-67,73] : [-58,73]);
      } else if (step.key === 'crown-rib-fit') {
        focusPart(undefined,crownDetail.checked ? [-18,106] : [-35,40],true);
      } else if (!step.service && !step.focusReview && focusBuildArea()) {
        return;
      } else if (step.detail) {
        const orbit = step.detailOrbit ?? (step.stair ? [-67,73] : step.key === 'crown-bolts' ? [-35,100] : [-35,69]);
        focusPart(undefined,orbit,true);
      } else {
        model.setView({name:'overview',distanceScale:1+Number(spread.value)/400});
      }
    };
    resetView = reset;
    mountBuildControls();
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
    podPicker.addEventListener('change', () => updatePhase());
    drawerPicker.addEventListener('change', () => {
      if (phases[Number(phase.value)-1].bench) updatePhase();
      syncDrawer();
      if (phases[Number(phase.value)-1].bench) reset();
    });
    drawerTravel.addEventListener('input',syncDrawer);
    playPlacement.addEventListener('click', () => {
      cancelAnimationFrame(placementFrame);
      const start = performance.now();
      const step = phases[Number(phase.value)-1];
      const hasWaypoints = step.key === 'crown-fit' || step.roofApproach || step.panelApproach;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        placeProgress.value = '0';
        syncPlacement();
        return;
      }
      function tick(now) {
        const amount = Math.min(1,(now-start)/(hasWaypoints ? 4200 : 1350));
        placeProgress.value = String(Math.round((hasWaypoints ? amount : 1-(1-amount)**3)*100));
        syncPlacement();
        if (amount < 1) placementFrame = requestAnimationFrame(tick);
      }
      placementFrame = requestAnimationFrame(tick);
    });
    function syncPlacement() {
      const step = phases[Number(phase.value)-1];
      let label = `${placeProgress.value}%`;
      const stops = step.panelApproach ?? step.roofApproach ?? (step.key === 'crown-fit' ? data.crownApproach : null);
      if (stops) {
        const stop = stops.find(point=>point.at === Number(placeProgress.value));
        if (stop) label = stop.label;
        placeProgress.setAttribute('aria-valuetext',label);
      }
      byId('kit-placement-value').value = label;
      updateModel();
    }
    function addPlacementStops(container,stops = []) {
      for (const stop of stops) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'view-button';
        button.textContent = stop.label;
        button.addEventListener('click', () => {
          cancelAnimationFrame(placementFrame);
          placeProgress.value = String(stop.at);
          syncPlacement();
        });
        container.append(button);
      }
    }
    addPlacementStops(crownWaypoints,data.crownApproach);
    addPlacementStops(roofWaypoints,data.phases.find(step=>step.roofApproach)?.roofApproach);
    setPanelStops = stops => {
      shoulderWaypoints.replaceChildren();
      addPlacementStops(shoulderWaypoints,stops);
    };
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
      phase.value = String(phases.length);
      room.checked = false;
      updatePhase('', 'bearing');
    });
    storage.addEventListener('click', () => {
      if (storage.getAttribute('aria-pressed') === 'true') {
        updatePhase();
        return;
      }
      phase.value = String(stairReadyPhase);
      room.checked = false;
      updatePhase('', 'storage');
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
    crownDetail.addEventListener('change', () => {
      updateModel();
      if (!inspectPart.value) reset();
    });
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
