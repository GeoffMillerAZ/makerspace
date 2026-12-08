import {
  Box3, BufferGeometry, Color, DoubleSide, EdgesGeometry, Group, LineBasicMaterial, LineLoop, LineSegments,
  LoadingManager, MathUtils, Mesh, MeshBasicMaterial, NeutralToneMapping,
  PerspectiveCamera, Plane, PlaneGeometry, PMREMGenerator, Scene, Vector3, WebGLRenderer
} from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {draggedPercent, sectionPlane} from './section-controls.js';

function disposeModel(gltf, originalMaterials) {
  const geometries = new Set();
  const materials = new Set(originalMaterials);
  const textures = new Set();
  const bitmaps = new Set();
  const skeletons = new Set();
  for (const scene of gltf.scenes) {
    scene.traverse(object => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.skeleton) skeletons.add(object.skeleton);
      if (object.material) {
        for (const material of [].concat(object.material)) materials.add(material);
      }
    });
  }
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value?.isTexture) textures.add(value);
    }
    material.dispose();
  }
  for (const texture of textures) {
    if (texture.image?.close) bitmaps.add(texture.image);
    texture.dispose();
  }
  for (const bitmap of bitmaps) bitmap.close();
  for (const geometry of geometries) geometry.dispose();
  for (const skeleton of skeletons) skeleton.dispose();
}

function environmentMap(renderer) {
  const room = new RoomEnvironment();
  const generator = new PMREMGenerator(renderer);
  try {
    return generator.fromScene(room, 0.04, 0.1, 100, {size: 128});
  } finally {
    generator.dispose();
    room.dispose();
  }
}

export async function openSection(stage, source, signal, handlers) {
  const url = new URL(source, document.baseURI);
  const models = new URL('./models/', import.meta.url);
  if (url.origin !== location.origin ||
      (url.protocol !== 'blob:' &&
       (!url.pathname.startsWith(models.pathname) || !url.pathname.endsWith('.glb') || url.search || url.hash))) {
    throw new Error('Invalid section model source');
  }
  const response = await fetch(url, {signal, redirect: 'error'});
  if (!response.ok) throw new Error('Section model is unavailable');
  const data = await response.arrayBuffer();
  signal.throwIfAborted();
  const manager = new LoadingManager().setURLModifier(resource => {
    if (resource.startsWith('data:')) return resource;
    if (resource.startsWith('blob:') && new URL(resource).origin === location.origin) return resource;
    throw new Error('Section models require embedded resources');
  });
  const gltf = await new GLTFLoader(manager).parseAsync(data, '');
  const originalMaterials = new Set();
  let renderer;
  let environment;
  try {
    signal.throwIfAborted();
    const subject = handlers.prepare?.(gltf) ?? gltf.scene;
    const bounds = new Box3().setFromObject(subject);
    const size = bounds.getSize(new Vector3());
    if (bounds.isEmpty() || !Number.isFinite(size.length()) || size.length() === 0) {
      throw new Error('Section model has no usable bounds');
    }
    renderer = new WebGLRenderer({antialias: true});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = NeutralToneMapping;
    environment = environmentMap(renderer);
    return mountInspection(stage, gltf, originalMaterials, renderer, environment, bounds, size, handlers, subject);
  } catch (error) {
    disposeModel(gltf, originalMaterials);
    environment?.dispose();
    renderer?.dispose();
    renderer?.forceContextLoss();
    throw error;
  }
}

function mountInspection(stage, gltf, originalMaterials, renderer, environment, bounds, size, handlers, subject) {
  const diameter = size.length();
  const center = bounds.getCenter(new Vector3());
  const scene = new Scene();
  scene.background = new Color(0xe9ece6);
  scene.environment = environment.texture;
  scene.add(gltf.scene);

  const clippingPlane = new Plane();
  const clippedMaterials = new Map();
  function clip(material) {
    originalMaterials.add(material);
    if (!clippedMaterials.has(material)) {
      const clone = material.clone();
      clone.clippingPlanes = [clippingPlane];
      clone.side = DoubleSide;
      clippedMaterials.set(material, clone);
    }
    return clippedMaterials.get(material);
  }
  gltf.scene.traverse(object => {
    if (object.material) object.material = Array.isArray(object.material) ? object.material.map(clip) : clip(object.material);
  });

  if (handlers.partEdges) {
    const edges = new Map();
    const material = new LineBasicMaterial({
      color: 0x737d74, toneMapped: false, depthWrite: false, clippingPlanes: [clippingPlane]
    });
    originalMaterials.add(material);
    subject.traverse(mesh => {
      const finish = mesh.material;
      if (!mesh.isMesh || !finish?.color || finish.transparent) return;
      const {r,g,b} = finish.color;
      const luminance = .2126*r + .7152*g + .0722*b;
      if (luminance < .55) return;
      if (!edges.has(mesh.geometry)) edges.set(mesh.geometry,new EdgesGeometry(mesh.geometry,24));
      const line = new LineSegments(edges.get(mesh.geometry),material);
      line.renderOrder = 1;
      finish.polygonOffset = true;
      finish.polygonOffsetFactor = 1;
      finish.polygonOffsetUnits = 1;
      mesh.add(line);
    });
  }

  const plane = new Group();
  const planeFill = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({
    color: 0x1e6caa, transparent: true, opacity: 0.12, depthWrite: false, side: DoubleSide
  }));
  const corners = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]];
  const planeEdge = new LineLoop(new BufferGeometry().setFromPoints(corners.map(([x, y]) => new Vector3(x, y, 0))),
    new LineBasicMaterial({color: 0x1e6caa, depthTest: false, depthWrite: false, transparent: true, opacity: 0.85}));
  planeEdge.renderOrder = 1;
  plane.add(planeFill, planeEdge);
  scene.add(plane);

  const surface = document.createElement('div');
  surface.className = 'section-surface';
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', handlers.label || 'Sectioned 3D model');
  canvas.setAttribute('aria-describedby', 'section-help');
  const grip = document.createElement('div');
  grip.className = 'section-grip';
  grip.hidden = true;
  grip.title = 'Drag the cutting plane';
  grip.setAttribute('aria-hidden', 'true');
  const arrow = document.createElement('span');
  arrow.textContent = '↕';
  grip.append(arrow);
  surface.append(canvas, grip);
  const standardViewer = stage.querySelector('model-viewer');
  if (standardViewer) standardViewer.after(surface);
  else stage.append(surface);

  const camera = new PerspectiveCamera(35, 1, diameter * 0.001, diameter * 100);
  const orbit = new OrbitControls(camera, canvas);
  orbit.minDistance = diameter * 0.025;
  orbit.maxDistance = diameter * 12;
  orbit.maxPolarAngle = MathUtils.degToRad(175);
  orbit.listenToKeyEvents(canvas);
  orbit.addEventListener('change', renderSoon);
  if (handlers.orbit) orbit.addEventListener('start', handlers.orbit);
  let frame = 0;
  let width = 1;
  let height = 1;
  let drag;
  let axis = 'y';
  let sign = 1;
  let percent = 50;
  let travelX = 0;
  let travelY = 1;
  const handlePoint = new Vector3();
  const projected = new Vector3();
  const inward = new Vector3();
  const planeZ = new Vector3(0, 0, 1);
  const planeNormal = new Vector3();
  const pointers = new AbortController();
  const resize = new ResizeObserver(renderSoon);
  resize.observe(stage);

  function setCut(settings) {
    percent = settings.percent;
    const section = sectionPlane(bounds, settings.direction, percent);
    ({axis, sign} = section);
    const position = section.position;
    clippingPlane.normal.set(0, 0, 0);
    clippingPlane.normal[axis] = -sign;
    clippingPlane.constant = sign * position - (percent === 100 ? diameter * 1e-6 : 0);
    renderer.localClippingEnabled = percent > 0;
    plane.position.copy(center);
    plane.position[axis] = position;
    planeNormal.set(0, 0, 0);
    planeNormal[axis] = 1;
    plane.quaternion.setFromUnitVectors(planeZ, planeNormal);
    plane.scale.set(axis === 'x' ? size.z : size.x, axis === 'y' ? size.z : size.y, 1);
    plane.visible = settings.showPlane;
    renderSoon();
  }

  function setView({name, detail, distanceScale = 1}, snapshot) {
    camera.fov = snapshot?.fov ?? 35;
    const aspect = stage.clientWidth / Math.max(1, stage.clientHeight);
    const halfFov = MathUtils.degToRad(camera.fov / 2);
    const fit = diameter * 0.53 / Math.sin(Math.min(halfFov, Math.atan(aspect * Math.tan(halfFov))));
    let radius = fit * distanceScale;
    let [theta, phi] = {
      overview: [-35, 45], top: [0, 0], front: [0, 90], rear: [165, 80], side: [90, 90], detail: [-35, 45]
    }[name];
    theta = MathUtils.degToRad(theta);
    phi = MathUtils.degToRad(phi);
    orbit.target.copy(center);
    if (snapshot && snapshot.radius > 0 && Number.isFinite(snapshot.radius)) {
      ({theta, phi, radius} = snapshot);
      orbit.target.set(snapshot.x, snapshot.y, snapshot.z);
    } else if (name === 'detail' && detail) {
      orbit.target.fromArray(detail.target);
      const [azimuth, polar, distance] = detail.orbit;
      theta = MathUtils.degToRad(azimuth);
      phi = MathUtils.degToRad(polar);
      radius = distance;
    }
    camera.position.setFromSphericalCoords(radius, Math.max(0.00001, phi), theta).add(orbit.target);
    camera.updateProjectionMatrix();
    orbit.update();
    renderSoon();
  }

  function positionGrip() {
    handlePoint.copy(orbit.target).clamp(bounds.min, bounds.max);
    handlePoint[axis] = plane.position[axis];
    projected.copy(handlePoint).project(camera);
    grip.hidden = !plane.visible || projected.z < -1 || projected.z > 1 || !Number.isFinite(projected.x + projected.y);
    if (grip.hidden) return;
    const x = (projected.x + 1) * width / 2;
    const y = (1 - projected.y) * height / 2;
    grip.style.left = `${MathUtils.clamp(x, 27, width - 27)}px`;
    grip.style.top = `${MathUtils.clamp(y, 27, height - 27)}px`;
    inward.copy(handlePoint);
    inward[axis] -= sign * size[axis] * 0.02;
    inward.project(camera);
    travelX = (inward.x - projected.x) * width * 25;
    travelY = (projected.y - inward.y) * height * 25;
    // Looking along the normal leaves too little projected travel for precise dragging.
    if (!Number.isFinite(travelX + travelY) || Math.hypot(travelX, travelY) < 64) {
      travelX = 0;
      travelY = Math.max(120, height * 0.65);
    }
    arrow.style.transform = `rotate(${Math.atan2(travelY, travelX) - Math.PI / 2}rad)`;
  }

  function renderSoon() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  function render() {
    frame = 0;
    const nextWidth = stage.clientWidth;
    const nextHeight = stage.clientHeight;
    if (!nextWidth || !nextHeight) return;
    if (width !== nextWidth || height !== nextHeight) {
      width = nextWidth;
      height = nextHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    }
    renderer.render(scene, camera);
    positionGrip();
  }

  const listenerOptions = {signal: pointers.signal};
  grip.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drag) return;
    const {pointerId, clientX, clientY} = event;
    grip.setPointerCapture(pointerId);
    drag = {pointerId, clientX, clientY, start: percent, travelX, travelY};
    orbit.enabled = false;
    grip.dataset.dragging = '';
    event.preventDefault();
  }, listenerOptions);
  grip.addEventListener('pointermove', event => {
    if (drag?.pointerId !== event.pointerId) return;
    handlers.move(draggedPercent(drag.start, event.clientX - drag.clientX, event.clientY - drag.clientY, drag.travelX, drag.travelY));
  }, listenerOptions);
  grip.addEventListener('lostpointercapture', event => {
    if (drag?.pointerId !== event.pointerId) return;
    drag = undefined;
    orbit.enabled = true;
    delete grip.dataset.dragging;
  }, listenerOptions);
  canvas.addEventListener('webglcontextlost', handlers.lost, listenerOptions);

  return {
    setCut,
    setView,
    refresh: renderSoon,
    scaleDistance(factor) {
      camera.position.sub(orbit.target).multiplyScalar(factor).add(orbit.target);
      orbit.update();
      renderSoon();
    },
    dispose() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      pointers.abort();
      orbit.dispose();
      surface.remove();
      disposeModel(gltf, originalMaterials);
      planeFill.geometry.dispose();
      planeFill.material.dispose();
      planeEdge.geometry.dispose();
      planeEdge.material.dispose();
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
