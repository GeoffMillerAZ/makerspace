import {Box3,BoxGeometry,CylinderGeometry,ExtrudeGeometry,Group,Mesh,MeshStandardMaterial,Shape,Vector3} from 'three';
import {trimPanel} from './lander-panel-cut.js';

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

function addOptions(assembly, entries, parts, pods) {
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
  const finishes = new Map();
  for (const part of parts) {
    if (!part.box && !part.polygon && !part.pod && !part.lid && !part.seat) continue;
    const color = part.finishes[0].hex;
    if (!finishes.has(color)) finishes.set(color,new MeshStandardMaterial({color,roughness:.76}));
    const material = finishes.get(color);
    module(part.id, group => {
      if (part.box) {
        box(group,material,part.box.size.map(mm => mm/1000),part.box.center.map(mm => mm/1000));
      } else if (part.lid) {
        const {outlineMm,lowerMm,thicknessMm} = part.lid;
        const shape = new Shape();
        outlineMm.forEach(([x,z],i) => shape[i ? 'lineTo' : 'moveTo'](x/1000,z/1000));
        shape.closePath();
        const mesh = new Mesh(new ExtrudeGeometry(shape,{depth:thicknessMm/1000,bevelEnabled:false}),material);
        mesh.rotation.x = -Math.PI/2;
        mesh.position.y = lowerMm/1000;
        group.add(mesh);
      } else if (part.seat) {
        const {pointsMm,axis,startMm,thicknessMm} = part.seat;
        const transverse = axis === 'x';
        const shape = new Shape();
        pointsMm.forEach(([x,y],i) => shape[i ? 'lineTo' : 'moveTo']((transverse?-x:x)/1000,y/1000));
        shape.closePath();
        const mesh = new Mesh(new ExtrudeGeometry(shape,{depth:thicknessMm/1000,bevelEnabled:false}),material);
        if (transverse) {
          mesh.rotation.y = -Math.PI/2;
          mesh.position.x = (startMm+thicknessMm)/1000;
        } else {
          mesh.position.z = -(startMm+thicknessMm)/1000;
        }
        group.add(mesh);
      } else if (part.pod) {
        const {shape:profile,centerMm} = part.pod;
        const center = centerMm.map(mm=>mm/1000);
        if (profile === 'insert') {
          const radius = pods.insertDiameterMm/2000;
          const light = new Mesh(new CylinderGeometry(radius,radius,pods.insertDepthMm/1000,40),lens);
          light.rotation.x = Math.PI/2;
          light.position.fromArray(center);
          group.add(light);
          return;
        }
        const shape = new Shape();
        pods.outlineMm.forEach(([x,y],i) => shape[i ? 'lineTo' : 'moveTo'](x/1000,y/1000));
        shape.closePath();
        if (profile === 'ring') {
          const opening = new Shape();
          opening.absarc(0,0,pods.pocketDiameterMm/2000,0,2*Math.PI,true);
          shape.holes.push(opening);
        }
        const depth = pods.layerMm/1000;
        const mesh = new Mesh(new ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:24}),material);
        mesh.position.set(center[0],center[1],center[2]-depth/2);
        group.add(mesh);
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
    for (const cut of part.panelCuts ?? []) mesh.geometry = trimPanel(mesh.geometry,cut);
    position.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
  });
}

// The browser and standalone export use the same closed, assembled geometry.
export function buildLanderGeometry(gltf,data) {
  const nodes = new Map();
  gltf.scene.traverse(object => {
    const index = gltf.parser.associations.get(object)?.nodes;
    if (index !== undefined) nodes.set(index,object);
  });
  const assembly = nodes.get(data.assembly);
  if (!assembly) throw new Error('Assembly root missing');
  const entries = new Map();
  for (const index of data.omitNodes) if (nodes.has(index)) nodes.get(index).visible = false;
  for (const part of data.parts) {
    if (part.node === undefined) continue;
    const object = nodes.get(part.node);
    if (!object) throw new Error('Assembly part missing');
    if (part.lid) {
      object.visible = false;
      continue;
    }
    const cuts = data.boards.flat().filter(cut => cut.part === part.id);
    if (part.name.includes('isolation pad')) {
      object.visible = false;
      continue;
    }
    if (part.wallFit || part.xSplice || part.zRearFace || part.panelCuts) fitMesh(object,part);
    const entry = cuts.length ? partGeometry(object,cuts,data.uprightSectionMm) : object;
    entry.position.z += part.rearShift ?? 0;
    if (part.shiftMm) entry.position.add(new Vector3(...part.shiftMm.map(mm=>mm/1000)));
    entries.set(part.id,entry);
  }
  addOptions(assembly,entries,data.parts,data.podGeometry);
  return {assembly,entries};
}
