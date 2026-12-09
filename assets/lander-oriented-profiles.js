import {ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Path, Shape, Vector3} from 'three';

function buildProfile({pointsMm, thicknessMm, bores, originMm, u, v}) {
  const shape = new Shape();
  for (const [index, [x, y]] of pointsMm.entries()) {
    if (index === 0) shape.moveTo(x / 1000, y / 1000);
    else shape.lineTo(x / 1000, y / 1000);
  }
  shape.closePath();
  for (const {center: [x, y], diameterMm} of bores) {
    const hole = new Path();
    hole.absarc(x / 1000, y / 1000, diameterMm / 2000, 0, 2 * Math.PI, true);
    shape.holes.push(hole);
  }
  const geometry = new ExtrudeGeometry(shape, {
    depth: thicknessMm / 1000, bevelEnabled: false, curveSegments: 24
  });
  const inModel = ([x, y, z]) => new Vector3(x, y, -z);
  const along = inModel(u);
  const up = inModel(v);
  const normal = along.clone().cross(up);
  const origin = inModel(originMm).divideScalar(1000);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const point = origin.clone().addScaledVector(along, positions.getX(i))
      .addScaledVector(up, positions.getY(i)).addScaledVector(normal, positions.getZ(i));
    positions.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function addOrientedProfiles({assembly, entries}, parts) {
  for (const part of parts) {
    if (!part.orientedProfile) continue;
    if (entries.has(part.id)) throw new Error(`Duplicate oriented profile ${part.id}`);
    const group = new Group();
    const material = new MeshStandardMaterial({color: part.finishes[0].hex, roughness: .76});
    const profiles = Array.isArray(part.orientedProfile) ? part.orientedProfile : [part.orientedProfile];
    for (const profile of profiles) {
      group.add(new Mesh(buildProfile(profile), material));
    }
    assembly.add(group);
    entries.set(part.id, group);
  }
}
