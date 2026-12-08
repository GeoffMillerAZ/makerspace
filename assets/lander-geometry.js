import {Box3,BoxGeometry,CylinderGeometry,ExtrudeGeometry,Group,Mesh,MeshStandardMaterial,Path,Shape,Vector3} from 'three';
import {trimPanel} from './lander-panel-cut.js?v=aft-taper-020';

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

function extrudedProfile(points,depth,holes=[],pocket) {
  const shape = new Shape();
  points.forEach(([x,y],i) => shape[i ? 'lineTo' : 'moveTo'](x/1000,y/1000));
  shape.closePath();
  for (const {center,diameterMm} of holes) {
    const opening = new Path();
    opening.absarc(center[0]/1000,center[1]/1000,diameterMm/2000,0,2*Math.PI,true);
    shape.holes.push(opening);
  }
  if (pocket) {
    const [x,z,right,front] = pocket.map(mm=>mm/1000);
    const r = .003;
    const opening = new Path();
    opening.moveTo(x+r,z);
    opening.lineTo(right-r,z);
    opening.quadraticCurveTo(right,z,right,z+r);
    opening.lineTo(right,front-r);
    opening.quadraticCurveTo(right,front,right-r,front);
    opening.lineTo(x+r,front);
    opening.quadraticCurveTo(x,front,x,front-r);
    opening.lineTo(x,z+r);
    opening.quadraticCurveTo(x,z,x+r,z);
    shape.holes.push(opening);
  }
  return new ExtrudeGeometry(shape,{depth:depth/1000,bevelEnabled:false,curveSegments:24});
}

function clipProfile(points,edge,sign) {
  const clipped = [];
  for (let i=0;i<points.length;i++) {
    const [x,y] = points[i], [nextX,nextY] = points[(i+1)%points.length];
    const keep = (x-edge)*sign >= 0;
    if (keep) clipped.push([x,y]);
    if (keep !== ((nextX-edge)*sign >= 0)) {
      clipped.push([edge, y+(nextY-y)*(edge-x)/(nextX-x)]);
    }
  }
  return clipped;
}

function addOptions(assembly, entries, parts, pods) {
  const lens = new MeshStandardMaterial({color: 0x5be7fa, emissive: 0x22aacc, emissiveIntensity: .75});
  const restraint = new MeshStandardMaterial({color: 0x586b7a, roughness: .85});

  function box(parent, material, size, position) {
    const mesh = new Mesh(new BoxGeometry(...size), material);
    mesh.position.fromArray(position);
    parent.add(mesh);
  }
  function drawerPanel(parent, material, points, start, thickness, holes=[]) {
    const mesh = new Mesh(extrudedProfile(points,thickness,holes),material);
    mesh.rotation.y = -Math.PI/2;
    mesh.position.x = (start+thickness)/1000;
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
    if (!part.box && !part.polygon && !part.pod && !part.lid && !part.deckOpening && !part.seat && !part.rib && !part.hardware && !part.bracket && !part.bored) continue;
    const color = part.finishes[0].hex;
    if (!finishes.has(color)) finishes.set(color,new MeshStandardMaterial({color,roughness:.76}));
    const material = finishes.get(color);
    module(part.id, group => {
      if (part.drawerFace || part.drawerNotch || part.drawerLatch) {
        const {center,size} = part.box;
        const [x0,y0,z0] = center.map((v,i)=>v-size[i]/2);
        const y1=y0+size[1], z1=z0+size[2];
        const rectangle = [[z0,y0],[z1,y0],[z1,y1],[z0,y1]];
        if (part.drawerFace) {
          const {centerMm,boreMm,rimMm,recessMm} = part.drawerFace;
          drawerPanel(group,material,rectangle,x0,recessMm,[{center:centerMm,diameterMm:rimMm}]);
          drawerPanel(group,material,rectangle,x0+recessMm,size[0]-recessMm,
                      [{center:centerMm,diameterMm:boreMm}]);
        } else if (part.drawerNotch) {
          const {leftMm,rightMm,bottomMm} = part.drawerNotch;
          const outline = [...rectangle.slice(0,3),[rightMm,y1],[rightMm,bottomMm],
                           [leftMm,bottomMm],[leftMm,y1],rectangle[3]];
          drawerPanel(group,material,outline,x0,size[0]);
        } else {
          const {centerMm:[z,y]} = part.drawerLatch;
          const rim = new Mesh(new CylinderGeometry(.0305,.0305,.003,48),material);
          const body = new Mesh(new CylinderGeometry(.0245,.0245,.022,48),material);
          for (const [mesh,x] of [[rim,x0+1.5],[body,x0+14]]) {
            mesh.rotation.z = Math.PI/2;
            mesh.position.set(x/1000,y/1000,z/1000);
            group.add(mesh);
          }
        }
      } else if (part.box && !part.polygon) {
        box(group,material,part.box.size.map(mm => mm/1000),part.box.center.map(mm => mm/1000));
      } else if (part.bored) {
        const {outlineMm,thicknessMm,bores,frontMm} = part.bored;
        const mesh = new Mesh(extrudedProfile(outlineMm,thicknessMm,bores),material);
        if (part.panelCuts?.length) {
          mesh.geometry.translate(0,0,-frontMm/1000);
          for (const cut of part.panelCuts) mesh.geometry = trimPanel(mesh.geometry,cut);
        } else {
          mesh.position.z = -frontMm/1000;
        }
        group.add(mesh);
      } else if (part.lid || part.deckOpening) {
        const {outlineMm,lowerMm,thicknessMm,bores,pocketMm} = part.lid ?? part.deckOpening;
        const mesh = new Mesh(extrudedProfile(outlineMm,thicknessMm,bores,pocketMm),material);
        mesh.rotation.x = -Math.PI/2;
        mesh.position.y = lowerMm/1000;
        group.add(mesh);
      } else if (part.seat || part.rib) {
        const {pointsMm,axis,startMm,thicknessMm,slot} = part.seat ?? part.rib;
        const transverse = axis === 'x';
        const addProfile = (points,start,depth) => {
          const mesh = new Mesh(extrudedProfile(points.map(([x,y]) => [transverse?-x:x,y]),depth),material);
          if (transverse) {
            mesh.rotation.y = -Math.PI/2;
            mesh.position.x = (start+depth)/1000;
          } else {
            mesh.position.z = -(start+depth)/1000;
          }
          group.add(mesh);
        };
        if (!slot) {
          addProfile(pointsMm,startMm,thicknessMm);
          return;
        }
        const {centerMm,widthMm,depthMm,high} = slot;
        addProfile(pointsMm,startMm+(high?0:depthMm),thicknessMm-depthMm);
        const routedFace = startMm+(high?thicknessMm-depthMm:0);
        for (const side of [-1,1]) {
          addProfile(clipProfile(pointsMm,centerMm+side*widthMm/2,side),routedFace,depthMm);
        }
      } else if (part.bracket) {
        const {startMm:[x,z],endMm:[endX,endZ],profileMm,offsetMm,thicknessMm}=part.bracket;
        const run = Math.hypot(endX-x,endZ-z);
        const ux=(endX-x)/run, uz=(endZ-z)/run;
        const geometry = extrudedProfile(profileMm,thicknessMm);
        const position = geometry.attributes.position;
        for (let i=0;i<position.count;i++) {
          const u = position.getX(i)*1000;
          const v = thicknessMm-position.getZ(i)*1000+offsetMm;
          // Bevel the post end so both laminations finish on the same vertical plane.
          const along = u<.001 ? -v*ux/uz : u;
          position.setXYZ(i,(x+along*ux-v*uz)/1000,position.getY(i),-(z+along*uz+v*ux)/1000);
        }
        geometry.computeVertexNormals();
        group.add(new Mesh(geometry,material));
      } else if (part.hardware) {
        const {centerMm:[x,z],sectionsMm,axis} = part.hardware;
        for (const [bottom,top,diameter,bore] of sectionsMm) {
          const segments = !bore && (diameter === 11 || diameter === 22) ? 6 : 48;
          const points = Array.from({length:segments},(_,i) => {
            const angle = i*2*Math.PI/segments;
            return [diameter*Math.cos(angle)/2,diameter*Math.sin(angle)/2];
          });
          const holes = bore ? [{center:[0,0],diameterMm:bore}] : [];
          const mesh = new Mesh(extrudedProfile(points,top-bottom,holes),material);
          if (axis === 'z') {
            mesh.position.set(x/1000,z/1000,-top/1000);
          } else {
            mesh.rotation.x = -Math.PI/2;
            mesh.position.set(x/1000,bottom/1000,-z/1000);
          }
          group.add(mesh);
        }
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
        const {points,x,thickness,cutouts=[]} = part.polygon;
        const shape = new Shape();
        points.forEach(([z,y],i) => shape[i ? 'lineTo' : 'moveTo'](z/1000,y/1000));
        shape.closePath();
        for (const loop of cutouts) {
          const opening = new Path();
          loop.forEach(([z,y],i) => opening[i ? 'lineTo' : 'moveTo'](z/1000,y/1000));
          opening.closePath();
          shape.holes.push(opening);
        }
        const mesh = new Mesh(new ExtrudeGeometry(shape,{depth:thickness/1000,bevelEnabled:false}),material);
        mesh.rotation.y = -Math.PI/2;
        mesh.position.x = (x+thickness)/1000;
        group.add(mesh);
      }
    });
  }
  module('C01', group => box(group,restraint,[1.010,.590,.018],[2.328,.316,-.151]));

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
    if (part.lid || part.deckOpening || part.bored) {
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
