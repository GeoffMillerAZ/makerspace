import {BufferGeometry,Float32BufferAttribute,Vector3} from 'three';

// Keep the part on the positive side of the cut plane and close the cut face.
export function trimPanel(geometry,{normal,offsetMm}) {
  const axis = new Vector3().fromArray(normal);
  const offset = offsetMm/1000;
  const positions = geometry.attributes.position;
  const index = geometry.index;
  const border = new Map();
  const vertices = [];
  const append = (a,b,c) => {
    // Test the coordinates as stored by the output buffer. A clipped
    // sliver can collapse after Float32 rounding.
    const points = [a,b,c].map(p=>new Vector3(Math.fround(p.x),Math.fround(p.y),Math.fround(p.z)));
    const [p,q,r] = points;
    if (q.clone().sub(p).cross(r.clone().sub(p)).lengthSq() === 0) return;
    for (const point of points) vertices.push(point.x,point.y,point.z);
  };

  for (let i=0;i<(index?.count ?? positions.count);i+=3) {
    const triangle = [0,1,2].map(j => new Vector3()
      .fromBufferAttribute(positions,index ? index.getX(i+j) : i+j));
    const polygon = [];
    for (let j=0;j<3;j++) {
      const a=triangle[j], b=triangle[(j+1)%3];
      const d=axis.dot(a)-offset, e=axis.dot(b)-offset;
      if (d >= 0) polygon.push(a);
      if ((d >= 0) !== (e >= 0)) {
        const p = a.clone().lerp(b,d/(d-e));
        polygon.push(p);
        border.set(p.toArray().map(value=>Math.round(value*1e7)).join(','),p);
      }
    }
    for (let j=1;j+1<polygon.length;j++) append(polygon[0],polygon[j],polygon[j+1]);
  }

  const boundary = [...border.values()];
  if (boundary.length < 3) throw new Error('Expected closed canopy edge section');
  const center = boundary.reduce((sum,p)=>sum.add(p),new Vector3()).divideScalar(boundary.length);
  const u = new Vector3(0,0,1).cross(axis).normalize();
  const v = axis.clone().cross(u).normalize();
  const angle = p => {
    const delta=p.clone().sub(center);
    return Math.atan2(delta.dot(v),delta.dot(u));
  };
  boundary.sort((a,b)=>angle(b)-angle(a));
  for (const [i,p] of boundary.entries()) append(center,p,boundary[(i+1)%boundary.length]);
  const trimmed = new BufferGeometry().setAttribute('position',new Float32BufferAttribute(vertices,3));
  trimmed.computeVertexNormals();
  trimmed.computeBoundingBox();
  trimmed.computeBoundingSphere();
  return trimmed;
}
