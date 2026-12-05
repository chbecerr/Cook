// Procedural food geometry. All sizes in metres. Slab foods: thickness along Y,
// centred at the origin. Radial foods (cylinders/spheres): long axis along X.
import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/RoundedBoxGeometry.js';
import { fbm } from './textures.js';

function planarUV(g, s = 0.12) {
  const p = g.attributes.position; const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    uv[i * 2] = (x + y * 0.6) / s; uv[i * 2 + 1] = (z + y * 0.4) / s;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
function axialUV(g, s = 0.06) {
  const p = g.attributes.position; const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    uv[i * 2] = x / s; uv[i * 2 + 1] = (Math.atan2(z, y) / (Math.PI * 2) + 0.5) * 3;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
function finish(g, uvFn = planarUV) {
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-6);
  g.computeVertexNormals();
  return uvFn(g);
}

// Extruded organic outline; outline(a) returns radius multiplier (or [x,y] in units of w/2,d/2)
function blob(w, d, t, outline, { seed = 1, bevel = 0.35, taper = null } = {}) {
  const shape = new THREE.Shape();
  const N = 64;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    let [x, y] = outline(a);
    const n = 1 + 0.05 * (fbm(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5, seed, 3) - 0.5) * 2;
    x *= n * w / 2; y *= n * d / 2;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  const bt = t * bevel;
  let g = new THREE.ExtrudeGeometry(shape, { depth: t - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: Math.min(bt, w * 0.06), bevelSegments: 4, curveSegments: 12, steps: 1 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, -(t - 2 * bt) / 2, 0);
  g = finish(g);
  if (taper) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * taper(p.getX(i) / (w / 2), p.getZ(i) / (d / 2)));
    g.computeVertexNormals();
  }
  return g;
}
const ellipse = (a) => [Math.cos(a), Math.sin(a)];
const lump = (k1, k2, ph) => (a) => { const r = 1 + k1 * Math.sin(3 * a + ph) + k2 * Math.sin(5 * a + ph * 2); return [Math.cos(a) * r, Math.sin(a) * r]; };

function lathe(profile, seg = 32) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  let g = new THREE.LatheGeometry(pts, seg);
  g.rotateZ(-Math.PI / 2); // axis Y → X
  return finish(g, axialUV);
}
function displaceSphere(r, amt, seed, sx = 1, sy = 1, sz = 1, seg = 32) {
  let g = new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7));
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-6);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + amt * (fbm(x / r * 1.5 + 9, y / r * 1.5 + z / r, seed, 3) - 0.5) * 2;
    p.setXYZ(i, x * n * sx, y * n * sy, z * n * sz);
  }
  g.computeVertexNormals();
  return axialUV(g, r * 2);
}
function mergeAll(list) {
  const prepared = list.map((g) => {
    g = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) planarUV(g);
    return g;
  });
  const m = mergeGeometries(prepared, false);
  return m;
}

export function buildFoodGeometry(def) {
  const d = def.dims; const id = def.id;
  switch (def.mesh) {
    case 'steak': return blob(d.w, d.d, d.t, lump(0.07, 0.04, id.length), { seed: 3 });
    case 'filet': return lathe([[0, -d.t / 2], [d.w * 0.44, -d.t / 2], [d.w * 0.5, -d.t * 0.3], [d.w * 0.51, 0], [d.w * 0.5, d.t * 0.3], [d.w * 0.44, d.t / 2], [0, d.t / 2]].map(([r, y]) => [r, y]), 40).rotateZ(Math.PI / 2);
    case 'patty': return lathe([[0, -d.t / 2], [d.w * 0.46, -d.t / 2], [d.w * 0.5, -d.t * 0.2], [d.w * 0.49, d.t * 0.25], [d.w * 0.44, d.t / 2], [0, d.t * 0.45]], 40).rotateZ(Math.PI / 2);
    case 'chop': return blob(d.w, d.d, d.t, (a) => { const [x, y] = ellipse(a); return [x, y * (0.75 + 0.3 * Math.cos(a))]; }, { seed: 7 });
    case 'brisket': return blob(d.w, d.d, d.t, lump(0.04, 0.03, 1), { seed: 4, bevel: 0.3, taper: (x) => 0.75 + 0.25 * (1 - x * x) });
    case 'breast': return blob(d.w, d.d, d.t, (a) => { const c = Math.cos(a); return [c, Math.sin(a) * (0.62 + 0.38 * c)]; }, { seed: 11, bevel: 0.45, taper: (x) => 0.5 + 0.5 * Math.min(1, (x + 1.1) / 1.3) });
    case 'thigh': return blob(d.w, d.d, d.t, lump(0.12, 0.06, 2), { seed: 13, bevel: 0.45 });
    case 'salmon': return blob(d.w, d.d, d.t, (a) => { const c = Math.cos(a); return [c, Math.sin(a) * (0.7 + 0.3 * c)]; }, { seed: 17, bevel: 0.3, taper: (x) => 0.55 + 0.45 * Math.min(1, (x + 1.2) / 1.4) });
    case 'bacon': {
      let g = new THREE.BoxGeometry(d.w, d.t, d.d, 40, 1, 4);
      g = finish(g); const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) + Math.sin(x * 60) * 0.0025 + Math.sin(x * 23 + 1) * 0.0015); p.setZ(i, p.getZ(i) * (1 + 0.1 * Math.sin(x * 31))); }
      g.computeVertexNormals(); return g;
    }
    case 'sausage': { let g = new THREE.CapsuleGeometry(d.r, d.len - 2 * d.r, 8, 24); g.rotateZ(Math.PI / 2); return finish(g, axialUV); }
    case 'drumstick': return lathe([[0.004, -d.len / 2 - 0.02], [0.006, -d.len / 2], [0.009, -d.len * 0.25], [d.r * 0.85, d.len * 0.1], [d.r * 1.08, d.len * 0.32], [d.r * 0.9, d.len * 0.48], [0, d.len / 2 + 0.002]], 32);
    case 'wholechicken': {
      const R = def.visR || d.r;
      const body = displaceSphere(R, 0.06, 5, 1.15, 0.82, 0.92, 40);
      const legs = [-1, 1].map((s) => { const g = new THREE.CapsuleGeometry(R * 0.28, R * 0.6, 6, 12); g.rotateZ(Math.PI / 2 - 0.5); g.rotateY(s * 0.4); g.translate(R * 0.6, R * 0.25, s * R * 0.48); return g; });
      const wings = [-1, 1].map((s) => { const g = new THREE.SphereGeometry(R * 0.3, 12, 8); g.scale(1.4, 0.5, 0.7); g.translate(-R * 0.2, R * 0.15, s * R * 0.85); return g; });
      const g = mergeAll([body, ...legs, ...wings]);
      return finish(g, axialUV);
    }
    case 'shrimp': {
      const parts = []; const n = 7;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1); const a = Math.PI * 0.15 + t * Math.PI * 1.05;
        const rad = d.len * 0.38;
        const s = d.r * (1.15 - 0.6 * t);
        const g = new THREE.SphereGeometry(s, 12, 8); g.scale(1.25, 1, 1);
        g.translate(Math.cos(a) * rad, 0, Math.sin(a) * rad); parts.push(g);
      }
      const tail = new THREE.ConeGeometry(d.r * 0.8, d.r * 1.6, 8); tail.rotateZ(Math.PI / 2); tail.translate(Math.cos(Math.PI * 1.3) * d.len * 0.38 - d.r, 0, Math.sin(Math.PI * 1.3) * d.len * 0.38); parts.push(tail);
      return finish(mergeAll(parts));
    }
    case 'egg': { const g = displaceSphere(d.r, 0.0, 1, 1.25, 1, 1, 32); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); if (x > 0) p.setX(i, x * 1.12); } g.computeVertexNormals(); return g; }
    case 'friedegg': return blob(0.13, 0.11, 0.004, lump(0.1, 0.06, 3), { seed: 23, bevel: 0.45 });
    case 'pasta': {
      const parts = [];
      for (let i = 0; i < 26; i++) {
        const pts = []; const ph = i * 1.7;
        for (let j = 0; j <= 10; j++) {
          const t = j / 10;
          pts.push(new THREE.Vector3((t - 0.5) * 0.16 + Math.sin(ph + t * 4) * 0.02, Math.sin(ph * 2 + t * 6) * 0.012, Math.cos(ph + t * 5) * 0.05 * Math.sin(ph)));
        }
        parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, d.r || 0.0012, 5));
      }
      return mergeAll(parts);
    }
    case 'potato': return displaceSphere(d.r, 0.12, 31, 1.35, 0.85, 0.95, 32);
    case 'tomato': { const g = displaceSphere(d.r, 0.05, 37, 1, 0.82, 1, 32); return g; }
    case 'mushroom': {
      const cap = new THREE.SphereGeometry(d.r, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55); cap.scale(1, 0.75, 1); cap.translate(0, d.r * 0.05, 0);
      const stem = new THREE.CylinderGeometry(d.r * 0.38, d.r * 0.45, d.r * 0.9, 12); stem.translate(0, -d.r * 0.4, 0);
      const under = new THREE.CircleGeometry(d.r * 0.98, 20); under.rotateX(Math.PI / 2); under.translate(0, d.r * 0.08, 0);
      const g = finish(mergeAll([cap, stem, under]), axialUV); g.rotateZ(Math.PI / 2); return g;
    }
    case 'broccoli': {
      const parts = [];
      const stem = new THREE.CylinderGeometry(d.r * 0.3, d.r * 0.35, d.r * 1.4, 10); stem.rotateZ(Math.PI / 2); stem.translate(-d.r * 0.6, 0, 0); parts.push(stem);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, rr = i === 0 ? 0 : d.r * 0.5;
        const g = new THREE.IcosahedronGeometry(d.r * (i === 0 ? 0.6 : 0.45), 2);
        g.translate(d.r * 0.25, Math.cos(a) * rr, Math.sin(a) * rr); parts.push(g);
      }
      return finish(mergeAll(parts), axialUV);
    }
    case 'carrot': return lathe([[0.003, -d.len / 2], [d.r * 0.5, -d.len * 0.35], [d.r * 0.85, 0], [d.r, d.len * 0.38], [d.r * 0.9, d.len / 2 - 0.002], [0, d.len / 2]], 24);
    case 'asparagus': return lathe([[0, -d.len / 2], [d.r, -d.len / 2 + 0.002], [d.r, d.len * 0.35], [d.r * 1.2, d.len * 0.42], [d.r * 0.4, d.len / 2], [0, d.len / 2 + 0.002]], 12);
    case 'corn': { let g = new THREE.CapsuleGeometry(d.r, d.len - 2 * d.r, 6, 28); g.rotateZ(Math.PI / 2); g.scale(1, 1, 1); return finish(g, (gg) => axialUV(gg, 0.05)); }
    case 'bones': { const g = new THREE.CylinderGeometry(d.r, d.r * 1.05, d.len, 24, 1, false); g.rotateZ(Math.PI / 2); return finish(g, axialUV); }
    case 'fries': return finish(new RoundedBoxGeometry(d.w, d.t, d.d, 2, d.t * 0.12));
    case 'zucchini': return finish(new RoundedBoxGeometry(d.w, d.t, d.d, 2, d.t * 0.25));
    case 'pepper': {
      let g = new THREE.SphereGeometry(0.045, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
      g.scale(1.1, 0.7, 0.85); g.translate(0, 0.012, 0);
      return finish(g);
    }
    case 'onion': {
      let g = new THREE.TorusGeometry(0.022, 0.0028, 6, 18, Math.PI * 1.1); g.rotateX(Math.PI / 2); g.scale(1, 0.8, 1);
      return finish(g);
    }
    case 'dice': {
      if (def.geom === 'slab') return finish(new RoundedBoxGeometry(d.w, d.t, d.d, 1, Math.min(d.t, d.w) * 0.2));
      const a = (d.r * 2) * 0.95;
      return finish(new RoundedBoxGeometry(a, a, a, 1, a * 0.18));
    }
    default: return finish(new THREE.SphereGeometry(0.03, 16, 12));
  }
}

// extents (for layout): half-height above the cooking surface and footprint radius
export function foodExtent(def) {
  const d = def.dims;
  if (def.mesh === 'friedegg') return { h: 0.002, r: 0.065 };
  if (def.mesh === 'pepper') return { h: 0.02, r: 0.05 };
  if (def.mesh === 'onion') return { h: 0.003, r: 0.024 };
  if (def.mesh === 'pasta') return { h: 0.02, r: 0.08 };
  if (def.mesh === 'wholechicken') { const R = def.visR || d.r; return { h: R * 0.82, r: R * 1.2, w: R * 2.3, d: R * 1.9 }; }
  if (def.mesh === 'shrimp') return { h: d.r, r: d.len * 0.45 };
  if (def.mesh === 'egg') return { h: d.r, r: d.r * 1.3 };
  if (def.geom === 'slab') return { h: d.t / 2, r: Math.hypot(d.w, d.d) / 2 * 0.8, w: d.w, d: d.d };
  if (def.geom === 'cyl') return { h: d.r, r: d.len / 2, w: d.len, d: d.r * 2 };
  return { h: d.r, r: d.r };
}
