// Builds the 3D world: an indoor kitchen (range, oven, counters, sous-vide, board)
// and a backyard patio with a charcoal kettle grill.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/RoundedBoxGeometry.js';
import * as TX from './textures.js';

export const YARD_X = 8;

export const ANCHORS = {
  burners: [
    new THREE.Vector3(-0.19, 0.955, 0.13), new THREE.Vector3(0.19, 0.955, 0.13),
    new THREE.Vector3(-0.19, 0.955, -0.15), new THREE.Vector3(0.19, 0.955, -0.15),
  ],
  ovenRack: new THREE.Vector3(0, 0.36, -0.02),
  board: new THREE.Vector3(-0.85, 0.94, 0.06),
  bath: new THREE.Vector3(-1.38, 0.94, -0.04),
  grill: new THREE.Vector3(YARD_X, 0.69, 0),
};

const SHADOW = matchMedia('(pointer: coarse)').matches ? [1024, 1024] : [2048, 2048];

export const CAMERAS = {
  stove: { pos: [0.0, 1.62, 0.78], target: [0, 0.93, -0.01] },
  oven: { pos: [0.0, 0.62, 0.95], target: [0, 0.38, -0.05] },
  grill: { pos: [YARD_X + 0.05, 1.45, 0.85], target: [YARD_X, 0.68, 0] },
  bath: { pos: [-1.3, 1.42, 0.62], target: [-1.36, 0.98, -0.04] },
  board: { pos: [-0.82, 1.38, 0.58], target: [-0.85, 0.95, 0.06] },
  kitchen: { pos: [0.4, 1.75, 2.3], target: [-0.3, 1.0, 0] },
};

export function createScene(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  const coarse = matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, coarse ? 1.5 : 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1d1b19);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, 0.02, 120);
  camera.position.set(...CAMERAS.stove.pos);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...CAMERAS.stove.target);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minDistance = 0.25; controls.maxDistance = 5;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.update();

  const world = new THREE.Group(); scene.add(world);
  const refs = {};
  buildKitchen(world, refs);
  buildYard(world, refs, scene);
  buildLights(scene, refs);

  window.addEventListener('resize', () => {
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
  });
  return { renderer, scene, camera, controls, refs };
}

// ------------------------------------------------------------------ materials
const M = {};
function mats() {
  if (M.ready) return M;
  M.steel = new THREE.MeshStandardMaterial({ color: 0xc9ccd1, metalness: 1, roughness: 0.3, roughnessMap: TX.brushedTex() });
  M.darkSteel = new THREE.MeshStandardMaterial({ color: 0x2a2c2f, metalness: 0.8, roughness: 0.35 });
  M.enamel = new THREE.MeshStandardMaterial({ color: 0x0d0d0e, metalness: 0.3, roughness: 0.18 });
  M.castIron = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, metalness: 0.55, roughness: 0.72, roughnessMap: TX.speckleRough(0.7, 0.2) });
  M.granite = new THREE.MeshStandardMaterial({ map: TX.graniteTex(), roughness: 0.22, metalness: 0.05 });
  M.cabinet = new THREE.MeshStandardMaterial({ color: 0x3b4d5c, roughness: 0.55, metalness: 0.0 });
  M.cabinetEdge = new THREE.MeshStandardMaterial({ color: 0x33434f, roughness: 0.5 });
  M.handle = new THREE.MeshStandardMaterial({ color: 0xb08d57, metalness: 1, roughness: 0.25 });
  const tile = TX.tileTex(); tile.repeat.set(5, 1.2);
  const tb = TX.tileBump(); tb.repeat.set(5, 1.2);
  M.tile = new THREE.MeshStandardMaterial({ map: tile, bumpMap: tb, bumpScale: 1.5, roughness: 0.15 });
  M.wall = new THREE.MeshStandardMaterial({ color: 0xe6dccb, roughness: 0.9 });
  M.floor = new THREE.MeshStandardMaterial({ map: TX.floorTex(), roughness: 0.5 });
  M.wood = new THREE.MeshStandardMaterial({ map: TX.woodTex([0.62, 0.42, 0.24], 34, 3), roughness: 0.55 });
  M.deck = new THREE.MeshStandardMaterial({ map: TX.woodTex([0.48, 0.32, 0.2], 18, 8), roughness: 0.8 });
  M.glass = new THREE.MeshStandardMaterial({ color: 0x111418, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.55 });
  M.plastic = new THREE.MeshPhysicalMaterial({ color: 0xeef4f7, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
  M.blackPlastic = new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.5 });
  M.ovenInner = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.45, metalness: 0.1, side: THREE.BackSide });
  M.grillEnamel = new THREE.MeshStandardMaterial({ color: 0x0f0f10, metalness: 0.4, roughness: 0.25, side: THREE.DoubleSide });
  M.brick = new THREE.MeshStandardMaterial({ map: TX.brickTex(), roughness: 0.9 });
  M.grass = new THREE.MeshStandardMaterial({ map: TX.grassTex(), roughness: 1 });
  M.ready = true;
  return M;
}

function box(w, h, d, mat, x, y, z, parent, opts = {}) {
  const g = opts.round ? new RoundedBoxGeometry(w, h, d, 2, opts.round) : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(g, mat); m.position.set(x, y, z);
  m.castShadow = opts.cast !== false; m.receiveShadow = true;
  parent.add(m); return m;
}
function cyl(rt, rb, h, mat, x, y, z, parent, seg = 24) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}

// ------------------------------------------------------------------ kitchen
function buildKitchen(root, refs) {
  const m = mats();
  const k = new THREE.Group(); root.add(k);
  // room
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(7, 5), m.floor);
  floor.rotation.x = -Math.PI / 2; floor.position.set(-0.2, 0, 1.4); floor.receiveShadow = true; k.add(floor);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.8), m.wall); back.position.set(-0.2, 1.4, -0.345); back.receiveShadow = true; k.add(back);
  const left = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.8), m.wall); left.rotation.y = Math.PI / 2; left.position.set(-2.3, 1.4, 1.4); k.add(left);
  const splash = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.5), m.tile); splash.position.set(-0.25, 1.19, -0.34); splash.receiveShadow = true; k.add(splash);

  // counters + base cabinets
  const counter = (x0, x1) => {
    const w = x1 - x0, cx = (x0 + x1) / 2;
    box(w, 0.86, 0.6, m.cabinet, cx, 0.43, -0.03, k);
    box(w + 0.02, 0.04, 0.66, m.granite, cx, 0.92, 0.0, k, { round: 0.006 });
    box(w, 0.1, 0.55, m.cabinetEdge, cx, 0.05, -0.06, k);
    const doors = Math.max(1, Math.round(w / 0.45));
    for (let i = 0; i < doors; i++) {
      const dx = x0 + (i + 0.5) * (w / doors);
      box(w / doors - 0.012, 0.7, 0.02, m.cabinet, dx, 0.5, 0.275, k, { round: 0.005 });
      box(0.012, 0.12, 0.02, m.handle, dx + (i % 2 ? -1 : 1) * (w / doors / 2 - 0.05), 0.72, 0.29, k);
    }
  };
  counter(-2.2, -0.385); counter(0.385, 1.6);
  // upper cabinets
  const upper = (x0, x1) => {
    const w = x1 - x0, cx = (x0 + x1) / 2;
    box(w, 0.7, 0.34, m.cabinet, cx, 1.85, -0.17, k);
    const doors = Math.max(1, Math.round(w / 0.45));
    for (let i = 0; i < doors; i++) {
      const dx = x0 + (i + 0.5) * (w / doors);
      box(w / doors - 0.012, 0.66, 0.02, m.cabinet, dx, 1.85, 0.0, k, { round: 0.005 });
      box(0.012, 0.12, 0.02, m.handle, dx + (i % 2 ? -1 : 1) * (w / doors / 2 - 0.05), 1.6, 0.015, k);
    }
  };
  upper(-2.2, -0.5); upper(0.5, 1.6);
  // window on the left wall
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.8), new THREE.MeshBasicMaterial({ color: 0xcfe3f5 }));
  win.rotation.y = Math.PI / 2; win.position.set(-2.29, 1.55, 0.9); k.add(win);
  box(0.06, 0.86, 0.06, m.cabinetEdge, -2.27, 1.55, 0.33, k); box(0.06, 0.86, 0.06, m.cabinetEdge, -2.27, 1.55, 1.47, k);
  box(0.06, 0.06, 1.2, m.cabinetEdge, -2.27, 1.98, 0.9, k); box(0.08, 0.06, 1.2, m.cabinetEdge, -2.26, 1.13, 0.9, k);
  box(0.04, 0.8, 0.03, m.cabinetEdge, -2.27, 1.55, 0.9, k);

  // ---------- range
  const range = new THREE.Group(); k.add(range); refs.range = range;
  box(0.76, 0.06, 0.62, m.steel, 0, 0.06, -0.02, range); // plinth
  box(0.02, 0.84, 0.62, m.steel, -0.37, 0.48, -0.02, range); box(0.02, 0.84, 0.62, m.steel, 0.37, 0.48, -0.02, range);
  box(0.76, 0.03, 0.66, m.enamel, 0, 0.915, 0, range); // cooktop
  box(0.76, 0.12, 0.04, m.steel, 0, 0.98, -0.33, range); // backguard
  // control panel (front lip) with knobs
  box(0.76, 0.07, 0.03, m.steel, 0, 0.86, 0.315, range);
  refs.knobs = [];
  const knobX = [-0.29, -0.17, 0.17, 0.29, 0];
  const burnerOrder = [0, 2, 3, 1, 4];
  knobX.forEach((x, i) => {
    const kn = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.025, 24), m.darkSteel);
    body.rotation.x = Math.PI / 2; kn.add(body);
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.018, 0.004), new THREE.MeshStandardMaterial({ color: 0xff5522, emissive: 0x551100 }));
    mark.position.set(0, 0.01, 0.014); kn.add(mark);
    kn.position.set(x, 0.86, 0.34); range.add(kn); refs.knobs[burnerOrder[i]] = kn;
  });
  // burners and grates
  refs.flames = [];
  ANCHORS.burners.forEach((p, i) => {
    const big = i === 0;
    cyl(0.05, 0.055, 0.016, m.darkSteel, p.x, 0.935, p.z, range, 32);
    cyl(big ? 0.042 : 0.036, big ? 0.042 : 0.036, 0.01, m.castIron, p.x, 0.946, p.z, range, 32);
    // grate: 4 radial fingers + ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.006, 6, 40), m.castIron);
    ring.rotation.x = Math.PI / 2; ring.position.set(p.x, 0.95, p.z); ring.castShadow = true; range.add(ring);
    for (let a = 0; a < 4; a++) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.012, 0.012), m.castIron);
      const ang = a * Math.PI / 2 + Math.PI / 4;
      f.position.set(p.x + Math.cos(ang) * 0.09, 0.952, p.z + Math.sin(ang) * 0.09); f.rotation.y = -ang; f.castShadow = true; range.add(f);
    }
    // flame ring (blue gas flames) — animated in vesselviz
    const flames = new THREE.Group(); flames.position.set(p.x, 0.951, p.z);
    const n = big ? 22 : 16; const r = big ? 0.044 : 0.038;
    const fm = new THREE.MeshBasicMaterial({ color: 0x4f8dff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let j = 0; j < n; j++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.0045, 0.022, 6, 1, true), fm);
      const a = (j / n) * Math.PI * 2;
      c.position.set(Math.cos(a) * r, 0.01, Math.sin(a) * r);
      c.rotation.z = -Math.cos(a) * 0.6; c.rotation.x = Math.sin(a) * 0.6;
      flames.add(c);
    }
    flames.userData.mat = fm; flames.visible = false; range.add(flames); refs.flames.push(flames);
  });
  // oven: front door with large window, interior cavity
  const door = new THREE.Group(); range.add(door); refs.ovenDoor = door;
  box(0.72, 0.19, 0.03, m.steel, 0, 0.225, 0.31, door);
  box(0.72, 0.13, 0.03, m.steel, 0, 0.685, 0.31, door);
  box(0.10, 0.30, 0.03, m.steel, -0.31, 0.47, 0.31, door);
  box(0.10, 0.30, 0.03, m.steel, 0.31, 0.47, 0.31, door);
  box(0.74, 0.075, 0.03, m.steel, 0, 0.7875, 0.31, range);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.3), m.glass.clone());
  glass.position.set(0, 0.47, 0.326); door.add(glass); refs.ovenGlass = glass;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.6, 16), m.steel);
  handle.rotation.z = Math.PI / 2; handle.position.set(0, 0.7, 0.36); door.add(handle);
  box(0.02, 0.02, 0.04, m.steel, -0.25, 0.7, 0.34, door); box(0.02, 0.02, 0.04, m.steel, 0.25, 0.7, 0.34, door);
  // cavity
  const cav = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.5), m.ovenInner.clone());
  cav.position.set(0, 0.45, 0.04); range.add(cav); refs.ovenCavity = cav;
  // racks
  const rackMat = new THREE.MeshStandardMaterial({ color: 0x9a9da2, metalness: 1, roughness: 0.4 });
  for (let rz = -0.2; rz <= 0.2; rz += 0.04) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.58, 6), rackMat);
    bar.rotation.z = Math.PI / 2; bar.position.set(0, 0.335, rz); range.add(bar);
  }
  // elements
  const elemMat = (name) => new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.6, roughness: 0.5, emissive: 0x000000, name });
  refs.broilMat = elemMat('broil'); refs.bakeMat = elemMat('bake');
  const zig = (y, mat) => {
    const pts = [];
    for (let i = 0; i <= 6; i++) { pts.push(new THREE.Vector3(-0.25 + i * (0.5 / 6), y, i % 2 ? 0.18 : -0.18)); }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.006, 6), mat); range.add(tube);
  };
  zig(0.655, refs.broilMat); zig(0.245, refs.bakeMat);
  refs.ovenLight = new THREE.PointLight(0xffd6a0, 0, 1.2, 1.5); refs.ovenLight.position.set(0, 0.6, 0.1); range.add(refs.ovenLight);
  refs.ovenGlow = new THREE.PointLight(0xff5a1e, 0, 0.9, 2); refs.ovenGlow.position.set(0, 0.62, 0.0); range.add(refs.ovenGlow);
  // sheet tray
  const tray = new THREE.Group(); tray.position.copy(ANCHORS.ovenRack); range.add(tray); refs.ovenTray = tray;
  const trayMat = new THREE.MeshStandardMaterial({ color: 0xa8a9ab, metalness: 0.9, roughness: 0.45 });
  box(0.46, 0.006, 0.33, trayMat, 0, 0.003, 0, tray);
  box(0.46, 0.02, 0.006, trayMat, 0, 0.01, 0.165, tray); box(0.46, 0.02, 0.006, trayMat, 0, 0.01, -0.165, tray);
  box(0.006, 0.02, 0.33, trayMat, 0.23, 0.01, 0, tray); box(0.006, 0.02, 0.33, trayMat, -0.23, 0.01, 0, tray);
  refs.trayDrip = new THREE.Mesh(new THREE.CircleGeometry(0.1, 24), new THREE.MeshStandardMaterial({ color: 0x8a5a2a, roughness: 0.1, transparent: true, opacity: 0.0 }));
  refs.trayDrip.rotation.x = -Math.PI / 2; refs.trayDrip.position.y = 0.0075; tray.add(refs.trayDrip);

  // hood
  const hood = new THREE.Group(); k.add(hood);
  box(0.82, 0.08, 0.5, m.steel, 0, 1.56, -0.1, hood);
  const chimney = box(0.3, 0.7, 0.25, m.steel, 0, 1.95, -0.21, hood);
  refs.hoodLight = new THREE.SpotLight(0xfff0d8, 3.2, 2.5, Math.PI / 3.2, 0.6, 1.2);
  refs.hoodLight.position.set(0, 1.5, 0.0); refs.hoodLight.target.position.set(0, 0.9, 0.0);
  refs.hoodLight.castShadow = true; refs.hoodLight.shadow.mapSize.set(1024, 1024); refs.hoodLight.shadow.bias = -0.0008;
  hood.add(refs.hoodLight); hood.add(refs.hoodLight.target);

  // cutting board
  const board = new THREE.Group(); board.position.copy(ANCHORS.board); k.add(board); refs.board = board;
  box(0.44, 0.025, 0.3, m.wood, 0, 0.0125, 0, board, { round: 0.008 });
  // sous-vide container + circulator
  const bath = new THREE.Group(); bath.position.copy(ANCHORS.bath); k.add(bath); refs.bath = bath;
  const tub = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.24), m.plastic); tub.position.y = 0.11; bath.add(tub);
  const water = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.17, 0.23), new THREE.MeshPhysicalMaterial({ color: 0x9fd0e8, roughness: 0.05, transparent: true, opacity: 0.28, depthWrite: false }));
  water.position.y = 0.088; bath.add(water); refs.bathWater = water;
  const circ = new THREE.Group(); circ.position.set(0.11, 0, -0.1); bath.add(circ);
  cyl(0.025, 0.025, 0.36, m.blackPlastic, 0, 0.2, 0, circ);
  cyl(0.027, 0.027, 0.06, m.steel, 0, 0.35, 0, circ);
  const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.02), new THREE.MeshBasicMaterial({ color: 0x40ff90 }));
  disp.position.set(0, 0.36, 0.028); circ.add(disp); refs.bathDisplay = disp;

  // a few props: oil bottle, salt cellar, utensil crock
  const bottle = cyl(0.03, 0.03, 0.22, new THREE.MeshPhysicalMaterial({ color: 0x9a8a20, roughness: 0.05, transparent: true, opacity: 0.75 }), 0.7, 1.05, -0.2, k);
  cyl(0.012, 0.016, 0.06, m.blackPlastic, 0.7, 1.19, -0.2, k);
  cyl(0.05, 0.045, 0.07, new THREE.MeshStandardMaterial({ color: 0xf0ebe0, roughness: 0.3 }), 0.88, 0.975, -0.15, k);
  cyl(0.06, 0.055, 0.16, new THREE.MeshStandardMaterial({ color: 0x8a4b2d, roughness: 0.4 }), 1.15, 1.02, -0.18, k);
  for (let i = 0; i < 4; i++) {
    const u = cyl(0.007, 0.007, 0.28, i % 2 ? m.wood : m.steel, 1.15 + (i - 1.5) * 0.02, 1.18, -0.18 + (i % 2 ? 0.015 : -0.01), k, 8);
    u.rotation.z = (i - 1.5) * 0.08;
  }
}

// ------------------------------------------------------------------ backyard
function buildYard(root, refs, scene) {
  const m = mats();
  const y = new THREE.Group(); y.position.x = YARD_X; root.add(y); refs.yard = y;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.MeshBasicMaterial({ map: TX.skyTexture(), side: THREE.BackSide, fog: false }));
  sky.position.set(0, 0, 0); y.add(sky); refs.sky = sky;
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), m.grass);
  grass.rotation.x = -Math.PI / 2; grass.position.y = -0.02; grass.receiveShadow = true; y.add(grass);
  // deck
  for (let i = -8; i <= 8; i++) {
    const b = box(4, 0.03, 0.14, m.deck, 0, 0.0, i * 0.145, y, { cast: false });
    b.material = m.deck;
  }
  // brick wall behind
  const wall = box(5, 1.4, 0.2, m.brick, 0, 0.7, -2.2, y);
  wall.material.map.repeat.set(4, 1.4);
  // hedges / planters
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35 + (i % 3) * 0.08, 1), new THREE.MeshStandardMaterial({ color: 0x2f5a25, roughness: 0.95, flatShading: true }));
    s.position.set(-2 + i * 0.8, 0.35, -1.9); s.castShadow = true; y.add(s);
  }
  // side table
  box(0.6, 0.03, 0.4, m.deck, 0.75, 0.75, 0, y);
  for (const [dx, dz] of [[-0.27, -0.17], [0.27, -0.17], [-0.27, 0.17], [0.27, 0.17]]) box(0.03, 0.75, 0.03, m.deck, 0.75 + dx, 0.375, dz, y);

  // kettle grill
  const g = new THREE.Group(); y.add(g); refs.grill = g;
  const R = 0.3, cy = 0.69;
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), m.grillEnamel);
  bowl.position.y = cy; bowl.castShadow = true; bowl.receiveShadow = true; g.add(bowl);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.006, 8, 64), m.steel); rim.rotation.x = Math.PI / 2; rim.position.y = cy; g.add(rim);
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + 0.4;
    const leg = cyl(0.011, 0.011, 0.62, m.steel, Math.cos(a) * 0.2, 0.31, Math.sin(a) * 0.2, g, 8);
    leg.rotation.z = Math.cos(a) * 0.2; leg.rotation.x = -Math.sin(a) * 0.2;
  }
  cyl(0.2, 0.2, 0.004, m.darkSteel, 0, 0.18, 0, g, 32);
  // charcoal grate + coals (left half = direct zone)
  refs.coals = [];
  const coalMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.95, emissive: 0xff4400, emissiveIntensity: 0 });
  refs.coalMat = coalMat;
  const coalGeo = new THREE.DodecahedronGeometry(0.022, 0);
  const coalMesh = new THREE.InstancedMesh(coalGeo, coalMat, 70);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 70; i++) {
    const rr = Math.sqrt(Math.random()) * 0.2; const a = Math.PI / 2 + Math.random() * Math.PI;
    const x = Math.cos(a) * rr - 0.02, z = Math.sin(a) * rr;
    const depth = Math.sqrt(Math.max(0, R * R - x * x - z * z));
    dummy.position.set(x, cy - depth + 0.03 + Math.random() * 0.03 * (i > 40 ? 2 : 1), z);
    dummy.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    const s = 0.7 + Math.random() * 0.6; dummy.scale.set(s, s * 0.8, s);
    dummy.updateMatrix(); coalMesh.setMatrixAt(i, dummy.matrix);
  }
  coalMesh.castShadow = false; g.add(coalMesh); refs.coalMesh = coalMesh;
  refs.coalLight = new THREE.PointLight(0xff6a20, 0, 1.2, 2); refs.coalLight.position.set(-0.12, cy - 0.12, 0); g.add(refs.coalLight);
  // cooking grate
  const grate = new THREE.Group(); grate.position.y = ANCHORS.grill.y - 0.005; g.add(grate);
  for (let i = -13; i <= 13; i++) {
    const z = i * 0.021; const half = Math.sqrt(Math.max(0, (R - 0.01) ** 2 - z * z));
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, half * 2, 6), m.steel);
    bar.rotation.z = Math.PI / 2; bar.position.z = z; grate.add(bar);
  }
  const gr = new THREE.Mesh(new THREE.TorusGeometry(R - 0.01, 0.004, 6, 64), m.steel); gr.rotation.x = Math.PI / 2; grate.add(gr);
  refs.grate = grate;
  // lid (hinged at back)
  const lidPivot = new THREE.Group(); lidPivot.position.set(0, cy, -R); g.add(lidPivot); refs.lidPivot = lidPivot;
  const lidMat = m.grillEnamel.clone(); lidMat.transparent = true; refs.lidMat = lidMat;
  const lid = new THREE.Mesh(new THREE.SphereGeometry(R + 0.004, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2 * 0.92), lidMat);
  lid.position.set(0, -0.005, R); lid.castShadow = true; lidPivot.add(lid);
  const lh = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 8, 16, Math.PI), m.blackPlastic);
  lh.position.set(0, R * 0.98, R); lidPivot.add(lh);
  const vent = cyl(0.04, 0.04, 0.01, m.steel, 0, R * 0.96, R - 0.0, lidPivot);
  refs.lidVent = vent;
  // wood chunk visual
  const woodChunk = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.04), new THREE.MeshStandardMaterial({ color: 0x5a3a20, roughness: 0.9, emissive: 0xff3300, emissiveIntensity: 0 }));
  woodChunk.position.set(-0.08, cy - 0.17, 0.05); woodChunk.visible = false; g.add(woodChunk); refs.woodChunk = woodChunk;
}

// ------------------------------------------------------------------ lights
function buildLights(scene, refs) {
  const hemi = new THREE.HemisphereLight(0xfff4e6, 0x3a3028, 0.55); scene.add(hemi);
  // kitchen window light
  const key = new THREE.DirectionalLight(0xfff1dc, 1.6);
  key.position.set(-2.0, 3.0, 2.2); key.target.position.set(-0.3, 0.9, 0);
  key.castShadow = true; key.shadow.mapSize.set(...SHADOW);
  Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 2, bottom: -1.5, near: 0.5, far: 8 });
  key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02;
  scene.add(key); scene.add(key.target);
  const fill = new THREE.PointLight(0xffe2c0, 0.6, 6, 1.5); fill.position.set(0.5, 2.3, 1.2); scene.add(fill);
  // sun for the yard
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.6);
  sun.position.set(YARD_X + 3, 6, 4); sun.target.position.set(YARD_X, 0.6, 0);
  sun.castShadow = true; sun.shadow.mapSize.set(...SHADOW);
  Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 1, far: 15 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
  scene.add(sun); scene.add(sun.target);
  refs.sun = sun; refs.key = key;
}
