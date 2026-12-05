// Visuals for cookware & appliances, item layout inside them, and the effects they emit.
import * as THREE from 'three';
import { ANCHORS } from './scene.js';
import { FoodViz } from './foodviz.js';
import { PAN_TYPES, POT_TYPES } from '../sim/vessels.js';
import { FATS } from '../sim/foods.js';
import { clamp } from '../sim/physics.js';

const rnd = (i, s) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };

function panMesh(kind) {
  const p = PAN_TYPES[kind];
  const rt = p.dia / 2, rb = rt - 0.028, h = kind === 'carbon' ? 0.07 : 0.048;
  const pts = [];
  if (kind === 'carbon') {
    for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(rb * 0.3 + (rt - rb * 0.3) * Math.sin(t * Math.PI / 2), 0.004 + h * (1 - Math.cos(t * Math.PI / 2)))); }
  } else {
    pts.push(new THREE.Vector2(0, 0.005), new THREE.Vector2(rb - 0.01, 0.005), new THREE.Vector2(rb, 0.008), new THREE.Vector2(rb + 0.006, 0.016), new THREE.Vector2(rt - 0.004, h));
  }
  pts.push(new THREE.Vector2(rt, h), new THREE.Vector2(rt, h - 0.003));
  if (kind === 'carbon') pts.push(new THREE.Vector2(rt - 0.003, h - 0.004), new THREE.Vector2(rb * 0.3, -0.001));
  else pts.push(new THREE.Vector2(rb + 0.004, 0.0), new THREE.Vector2(0, 0.0));
  const geo = new THREE.LatheGeometry(pts, 64);
  let mat;
  if (kind === 'castiron') mat = new THREE.MeshStandardMaterial({ color: 0x1e1e1f, metalness: 0.5, roughness: 0.62, side: THREE.DoubleSide });
  else if (kind === 'stainless') mat = new THREE.MeshStandardMaterial({ color: 0xd4d6d9, metalness: 1, roughness: 0.18, side: THREE.DoubleSide });
  else if (kind === 'nonstick') mat = new THREE.MeshStandardMaterial({ color: 0x26272a, metalness: 0.3, roughness: 0.38, side: THREE.DoubleSide });
  else mat = new THREE.MeshStandardMaterial({ color: 0x2b2724, metalness: 0.6, roughness: 0.5, side: THREE.DoubleSide });
  const g = new THREE.Group();
  const body = new THREE.Mesh(geo, mat); body.castShadow = true; body.receiveShadow = true; g.add(body);
  const hmat = kind === 'nonstick' ? new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 }) : mat;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.014, 0.028), hmat);
  handle.position.set(rt + 0.08, h - 0.01, 0); handle.rotation.z = 0.18; handle.castShadow = true; g.add(handle);
  g.userData = { body, mat, floor: kind === 'carbon' ? 0.006 : 0.006, radius: kind === 'carbon' ? rb * 0.55 : rb, rim: rt, h };
  return g;
}

function potMesh(kind) {
  const p = POT_TYPES[kind];
  const r = p.dia / 2, h = p.height;
  const pts = [new THREE.Vector2(0, 0.006), new THREE.Vector2(r - 0.006, 0.006), new THREE.Vector2(r - 0.003, h), new THREE.Vector2(r + 0.002, h), new THREE.Vector2(r + 0.002, 0.003), new THREE.Vector2(r - 0.004, 0), new THREE.Vector2(0, 0)];
  const mat = new THREE.MeshStandardMaterial({ color: kind === 'fryer' ? 0x3a3a3c : 0xcfd2d6, metalness: 1, roughness: kind === 'fryer' ? 0.45 : 0.2, side: THREE.DoubleSide });
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 64), mat); body.castShadow = true; body.receiveShadow = true; g.add(body);
  for (const s of [-1, 1]) {
    const hnd = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 12, Math.PI), mat);
    hnd.position.set(s * (r + 0.012), h - 0.02, 0); hnd.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; hnd.rotation.x = 0; g.add(hnd);
  }
  // liquid surface
  const lg = new THREE.CircleGeometry(r - 0.005, 48, 0, Math.PI * 2);
  lg.rotateX(-Math.PI / 2);
  const lmat = new THREE.MeshPhysicalMaterial({ color: 0x8fb8cc, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.55, depthWrite: false, clearcoat: 0.25, envMapIntensity: 0.35 });
  const liquid = new THREE.Mesh(lg, lmat); liquid.renderOrder = 2; g.add(liquid);
  const base = lg.attributes.position.array.slice();
  // body of liquid (column) for colour depth
  const col = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.006, r - 0.006, 1, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0x8fb8cc, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.BackSide }));
  g.add(col);
  // glass lid
  const lid = new THREE.Group();
  const lidGlass = new THREE.Mesh(new THREE.SphereGeometry(r * 2.2, 48, 8, 0, Math.PI * 2, 0, 0.24), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }));
  lidGlass.position.y = -r * 2.2 * Math.cos(0.24) + 0.002;
  lidGlass.scale.set(r / (r * 2.2 * Math.sin(0.24)), 1, r / (r * 2.2 * Math.sin(0.24)));
  lid.add(lidGlass);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.02, 12), new THREE.MeshStandardMaterial({ color: 0x111, roughness: 0.5 }));
  knob.position.y = 0.022; lid.add(knob);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.004, 6, 48), mat); ring.rotation.x = Math.PI / 2; lid.add(ring);
  lid.position.y = h + 0.002; lid.visible = false; g.add(lid);
  g.userData = { body, liquid, lmat, base, col, lid, radius: r - 0.006, h };
  return g;
}

export class VesselViz {
  constructor(scene, refs, world, particles) {
    this.scene = scene; this.refs = refs; this.world = world; this.particles = particles;
    this.root = new THREE.Group(); scene.add(this.root);
    this.foodRoot = new THREE.Group(); scene.add(this.foodRoot);
    this.burnerMeshes = [null, null, null, null];
    this.burnerKinds = [null, null, null, null];
    this.foods = new Map();
    this.bags = new Map();
    this.time = 0;
    // oven door pivot
    const door = refs.ovenDoor; const range = refs.range;
    this.doorPivot = new THREE.Group(); this.doorPivot.position.set(0, 0.13, 0.325); range.add(this.doorPivot);
    range.remove(door); this.doorPivot.add(door); door.position.set(0, -0.13, -0.325);
    this.selRing = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.068, 48), new THREE.MeshBasicMaterial({ color: 0x5fd4ff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    this.selRing.rotation.x = -Math.PI / 2; this.selRing.visible = false; this.selRing.renderOrder = 5; scene.add(this.selRing);
    this.activeRing = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.168, 64), new THREE.MeshBasicMaterial({ color: 0xffc04d, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }));
    this.activeRing.rotation.x = -Math.PI / 2; this.activeRing.visible = false; scene.add(this.activeRing);
    this.layoutKeys = new Map();
  }

  syncBurners() {
    this.world.burners.forEach((b, i) => {
      const v = b.vessel; const kind = v ? v.kind : null;
      if (kind !== this.burnerKinds[i]) {
        if (this.burnerMeshes[i]) this.root.remove(this.burnerMeshes[i]);
        this.burnerMeshes[i] = null;
        if (v) {
          const m = v.type === 'pan' ? panMesh(kind) : potMesh(kind);
          m.position.copy(ANCHORS.burners[i]);
          // handles point away from the cooktop centre
          if (v.type === 'pan') m.rotation.y = Math.atan2(-ANCHORS.burners[i].z + 0.3 * Math.sign(ANCHORS.burners[i].z), ANCHORS.burners[i].x * 3) * -1 + (ANCHORS.burners[i].z > 0 ? -0.4 : 0);
          if (v.type === 'pan') m.rotation.y = ANCHORS.burners[i].x < 0 ? Math.PI + (ANCHORS.burners[i].z > 0 ? 0.5 : -0.4) : (ANCHORS.burners[i].z > 0 ? -0.5 : 0.4);
          this.root.add(m); this.burnerMeshes[i] = m;
          if (v.type === 'pan') {
            const fat = new THREE.Mesh(new THREE.CircleGeometry(m.userData.radius * 0.95, 48), new THREE.MeshPhysicalMaterial({ color: 0xe8c860, roughness: 0.18, transparent: true, opacity: 0, depthWrite: false, clearcoat: 0.3, envMapIntensity: 0.3 }));
            fat.rotation.x = -Math.PI / 2; fat.position.y = m.userData.floor + 0.0012; fat.renderOrder = 1; m.add(fat); m.userData.fat = fat;
            const pool = new THREE.Mesh(new THREE.CircleGeometry(m.userData.radius * 0.7, 32), new THREE.MeshPhysicalMaterial({ color: 0x5a2a14, roughness: 0.25, transparent: true, opacity: 0, depthWrite: false, envMapIntensity: 0.25 }));
            pool.rotation.x = -Math.PI / 2; pool.position.y = m.userData.floor + 0.0018; pool.renderOrder = 1; m.add(pool); m.userData.pool = pool;
            const lid = new THREE.Mesh(new THREE.SphereGeometry(m.userData.rim * 1.6, 40, 6, 0, Math.PI * 2, 0, 0.6), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
            lid.position.y = m.userData.h - m.userData.rim * 1.6 * Math.cos(0.6) + 0.01; lid.scale.set(1 / (1.6 * Math.sin(0.6)), 1, 1 / (1.6 * Math.sin(0.6))); lid.visible = false; m.add(lid); m.userData.lid = lid;
          }
        }
        this.burnerKinds[i] = kind;
      }
    });
  }

  // world-space surface Y and layout region for a vessel
  region(v) {
    const b = this.world.burnerOf(v);
    if (b) {
      const m = this.burnerMeshes[b.index]; const a = ANCHORS.burners[b.index];
      if (v.type === 'pan') return { kind: 'flat', c: a.clone(), y: a.y + m.userData.floor + 0.002, R: m.userData.radius - 0.01 };
      const p = POT_TYPES[v.kind];
      const depth = clamp(v.mL / (v.liquid === 'oil' ? 920 : 1000) / v.area, 0, p.height - 0.01);
      return { kind: 'pot', c: a.clone(), y: a.y + 0.007, R: p.dia / 2 - 0.02, depth, oil: v.liquid === 'oil' };
    }
    if (v.type === 'oven') { const c = ANCHORS.ovenRack.clone(); return { kind: 'rect', c, y: c.y + 0.007, hx: 0.21, hz: 0.14 }; }
    if (v.type === 'grill') { const c = ANCHORS.grill.clone(); return { kind: 'grill', c, y: c.y + 0.001, R: 0.27 }; }
    if (v.type === 'bath') { const c = ANCHORS.bath.clone(); return { kind: 'bath', c, y: c.y + 0.02, hx: 0.14, hz: 0.08 }; }
    const c = ANCHORS.board.clone(); return { kind: 'rect', c, y: c.y + 0.026, hx: 0.2, hz: 0.13 };
  }

  layout(v) {
    const R = this.region(v);
    const pieces = [];
    for (const it of v.items) {
      const fv = this.foods.get(it.id); if (!fv) continue;
      for (let k = 0; k < fv.visCount; k++) pieces.push({ it, fv, k, r: fv.ext.r * (fv.visCount > 6 ? 0.55 : 0.92), h: fv.ext.h });
    }
    const placed = [];
    const out = new Map();
    const tryPlace = (p, cands, allowOverlap) => {
      for (const c of cands) {
        let ok = true;
        if (!allowOverlap) for (const q of placed) { if (Math.hypot(q.x - c.x, q.z - c.z) < (q.r + p.r) * 0.92) { ok = false; break; } }
        if (ok) return c;
      }
      return null;
    };
    pieces.forEach((p, idx) => {
      const seed = p.it.id * 13 + p.k;
      let x = 0, z = 0, y = R.y + p.h, extra = {};
      if (R.kind === 'flat' || R.kind === 'grill') {
        let cands = [];
        const isGrill = R.kind === 'grill';
        const zoneSign = isGrill ? (p.it.zone === 'indirect' ? 1 : -1) : 0;
        for (let s = 0; s < 260; s++) {
          const a = s * 2.39996 + rnd(seed, 1) * 0.3; const rr = Math.sqrt(s / 260) * Math.max(0, R.R - p.r * 0.6);
          let cx = Math.cos(a) * rr, cz = Math.sin(a) * rr;
          if (isGrill) { cx = zoneSign * (0.035 + Math.abs(cx) * 0.85); }
          cands.push({ x: cx, z: cz });
        }
        const pile = p.fv.visCount > 6;
        let c = tryPlace(p, cands, false);
        if (!c || pile) {
          const a = rnd(seed, 2) * Math.PI * 2, rr = Math.sqrt(rnd(seed, 3)) * Math.max(0.01, R.R - p.r * 0.5);
          c = { x: Math.cos(a) * rr, z: Math.sin(a) * rr };
          if (isGrill) c.x = zoneSign * (0.035 + Math.abs(c.x) * 0.85);
          if (pile) y += rnd(seed, 4) * p.h * 2.2;
        }
        x = c.x; z = c.z;
        placed.push({ x, z, r: p.r });
      } else if (R.kind === 'rect' || R.kind === 'bath') {
        const n = pieces.length;
        const cols = Math.max(1, Math.ceil(Math.sqrt(n * (R.hx / R.hz))));
        const rows = Math.ceil(n / cols);
        const ci = idx % cols, ri = Math.floor(idx / cols);
        x = -R.hx + (ci + 0.5) * (2 * R.hx / cols) + (rnd(seed, 5) - 0.5) * 0.01;
        z = -R.hz + (ri + 0.5) * (2 * R.hz / rows) + (rnd(seed, 6) - 0.5) * 0.01;
        if (R.kind === 'bath') { y = R.y + 0.07; extra = { yaw: 0, tumble: 0 }; }
      } else if (R.kind === 'pot') {
        const a = rnd(seed, 7) * Math.PI * 2, rr = Math.sqrt(rnd(seed, 8)) * Math.max(0.01, R.R - p.r * 0.4);
        x = Math.cos(a) * rr; z = Math.sin(a) * rr;
        const surf = R.y + R.depth;
        if (p.it.def.mesh === 'pasta') { x *= 0.3; z *= 0.3; y = R.y + Math.max(0.01, R.depth * 0.45); }
        else if (R.oil) y = R.y + R.depth - p.h * 1.1 - rnd(seed, 9) * 0.012;
        else if (p.it.def.id === 'egg' || p.it.def.mesh === 'bones' || p.it.def.mesh === 'potato') y = R.y + p.h + rnd(seed, 9) * Math.max(0, R.depth - 2 * p.h) * 0.3;
        else y = R.y + p.h + rnd(seed, 9) * Math.max(0, R.depth - 2 * p.h);
        if (R.depth < 0.01) y = R.y + p.h;
        y = Math.min(y, surf - p.h * 0.3);
        extra = { bob: 0.003, tumble: R.oil ? 0 : 1 };
      }
      const pos = new THREE.Vector3(R.c.x + x, y, R.c.z + z);
      if (!out.has(p.it.id)) out.set(p.it.id, []);
      out.get(p.it.id).push({ pos, yaw: undefined, ...extra });
    });
    for (const [id, list] of out) this.foods.get(id)?.setPieces(list);
    return R;
  }

  addFood(item) { const fv = new FoodViz(item, this.foodRoot); this.foods.set(item.id, fv); return fv; }
  removeFood(item) {
    const fv = this.foods.get(item.id); if (fv) fv.dispose(); this.foods.delete(item.id);
    const bag = this.bags.get(item.id); if (bag) { this.foodRoot.remove(bag); this.bags.delete(item.id); }
  }
  pickables() {
    const arr = [];
    for (const fv of this.foods.values()) fv.group.traverse((o) => { if (o.isMesh) arr.push(o); });
    return arr;
  }

  update(dt, speed, selected, activeVessel, station) {
    this.time += dt;
    const W = this.world; const P = this.particles; const t = this.time;
    this.syncBurners();
    const fx = Math.min(3, Math.max(1, Math.sqrt(speed)));
    // ---- burners: flames & knobs
    W.burners.forEach((b, i) => {
      const fl = this.refs.flames[i];
      fl.visible = b.flame > 0.02;
      if (fl.visible) {
        const s = 0.35 + b.flame * 0.9;
        fl.children.forEach((c, j) => { c.scale.set(1, s * (0.85 + 0.3 * Math.sin(t * 30 + j * 2.1)), 1); });
        fl.userData.mat.opacity = 0.45 + 0.4 * b.flame;
      }
      const kn = this.refs.knobs[i]; if (kn) kn.rotation.z = -(b.knob / 10) * 4.2;
      const m = this.burnerMeshes[i]; const v = b.vessel;
      if (!m || !v) return;
      const a = ANCHORS.burners[i];
      if (v.type === 'pan') {
        const fat = m.userData.fat;
        const fm = v.fatMass * 1000;
        fat.material.opacity = clamp(fm / 12, 0, 0.75);
        const fd = FATS[v.fat] || FATS.canola;
        const c = new THREE.Color(...(fd.color || [0.9, 0.8, 0.4]));
        if (v.fat === 'butter') {
          c.lerp(new THREE.Color(0.6, 0.38, 0.12), clamp(v.butterBrown / 1.5, 0, 1));
          c.lerp(new THREE.Color(0.15, 0.08, 0.03), clamp((v.butterBrown - 1.5) / 1.5, 0, 1));
          if (v.butterWater > 0.0002 && v.T > 95) { fat.material.opacity = 0.9; c.lerp(new THREE.Color(1, 0.97, 0.85), 0.5); }
        }
        c.lerp(new THREE.Color(0.35, 0.22, 0.08), clamp(v.oilDegrade, 0, 0.8));
        fat.material.color.copy(c);
        m.userData.pool.material.opacity = clamp(v.poolWater * 1000 / 15, 0, 0.7);
        m.userData.lid.visible = v.lid;
        // glowing hot metal
        const glow = clamp((v.T - 420) / 250, 0, 1);
        m.userData.mat.emissive = m.userData.mat.emissive || new THREE.Color();
        m.userData.mat.emissive.setRGB(glow * 0.6, glow * 0.12, 0);
        const surf = new THREE.Vector3(a.x, a.y + 0.012, a.z);
        if (v.steam > 0) P.steam('pan' + i, surf, m.userData.radius * 0.8, Math.min(60, v.steam * 2.5e5 * fx), dt, v.lid ? 0.3 : 1);
        if (v.sizzle > 0 && v.T > 120) P.spatter('spat' + i, surf, m.userData.radius * 0.7, Math.min(40, v.sizzle * 2e5), dt);
        if (v.smoke > 0.05) P.smoke('psmk' + i, surf, m.userData.radius * 0.7, Math.min(40, v.smoke * 6), dt, clamp(v.smoke / 8, 0.1, 0.9));
        if (v.T > 75 && v.items.length === 0 && v.fatMass > 0.004 && v.T > (FATS[v.fat]?.smoke || 999) - 30) P.smoke('pshim' + i, surf, m.userData.radius * 0.6, 3, dt, 0.05);
      } else {
        const u = m.userData; const R = this.region(v);
        const depth = R.depth;
        u.liquid.visible = v.mL > 0.02; u.col.visible = depth > 0.004;
        u.liquid.position.y = 0.006 + depth; u.col.scale.y = depth; u.col.position.y = 0.006 + depth / 2;
        u.lid.visible = v.lid;
        // colour
        let c;
        if (v.liquid === 'oil') {
          c = new THREE.Color(0.85, 0.62, 0.16).lerp(new THREE.Color(0.4, 0.2, 0.05), clamp(v.oilDegrade, 0, 1));
          u.lmat.opacity = 0.38;
        } else {
          c = new THREE.Color(0.55, 0.68, 0.74);
          const s = v.soup; const conc = s.colorW / Math.max(0.3, v.mL);
          if (s.colorW > 0) c.lerp(new THREE.Color(s.color[0] / s.colorW, s.color[1] / s.colorW, s.color[2] / s.colorW), clamp(conc * 6, 0, 0.85));
          if (s.browned > 0) c.lerp(new THREE.Color(0.45, 0.28, 0.12), clamp(s.browned / v.mL * 4, 0, 0.6));
          const cloudy = clamp((s.emulsified * 40 + s.starch * 8) / Math.max(0.3, v.mL), 0, 1);
          c.lerp(new THREE.Color(0.92, 0.9, 0.84), cloudy * 0.5);
          u.lmat.opacity = 0.42 + 0.45 * clamp(conc * 6 + cloudy, 0, 1);
          if (s.fat > 0.002) u.lmat.clearcoat = 1; // fat sheen
        }
        u.lmat.color.copy(c); u.col.material.color.copy(c);
        // ripples / boiling surface
        const pos = u.liquid.geometry.attributes.position; const base = u.base;
        const vig = v.liquid === 'oil' ? clamp(v.items.reduce((s, it) => s + it.flux.steam / (it.lastDt || 1) * it.count, 0) * 400, 0, 1) : clamp(v.vigor / 1500, 0, 1);
        const sim = v.liquid === 'water' && v.T > W.Tb - 8 ? 0.15 : 0;
        const amp = 0.0008 + 0.004 * Math.max(vig, sim);
        for (let k = 0; k < pos.count; k++) {
          const x = base[k * 3], z = base[k * 3 + 2];
          pos.setY(k, Math.sin(x * 90 + t * 9) * Math.cos(z * 80 - t * 7) * amp + Math.sin((x + z) * 140 + t * 15) * amp * 0.5 * vig);
        }
        pos.needsUpdate = true; u.liquid.geometry.computeVertexNormals();
        const surf = new THREE.Vector3(a.x, a.y + 0.008 + depth, a.z);
        if (v.mL > 0.02) {
          if (vig > 0.02 || sim) P.bubbles('bub' + i, surf, u.radius * 0.9, (vig * 120 + sim * 30) * (v.liquid === 'oil' ? 1.5 : 1), dt);
          if (v.steam > 0 && v.liquid === 'water') P.steam('pot' + i, surf, u.radius * 0.8, Math.min(50, v.steam * 9e4 * fx), dt, v.lid ? 0.25 : 1);
          if (v.liquid === 'oil' && vig > 0.05) P.steam('fry' + i, surf, u.radius * 0.6, vig * 30 * fx, dt, 0.8);
        }
        if (v.smoke > 0.05) P.smoke('potsmk' + i, surf, u.radius * 0.6, Math.min(30, v.smoke * 5), dt, 0.6);
      }
    });
    // ---- oven
    const ov = W.oven; const r = this.refs;
    const g1 = clamp((ov.elemBroil - 420) / 400, 0, 1), g2 = clamp((ov.elemBake - 420) / 400, 0, 1);
    r.broilMat.emissive.setRGB(g1 * 2.2, g1 * 0.5, g1 * 0.08); r.bakeMat.emissive.setRGB(g2 * 2.2, g2 * 0.5, g2 * 0.08);
    r.ovenGlow.intensity = (g1 + g2 * 0.6) * 0.8;
    const look = station === 'oven';
    r.ovenLight.intensity = look || ov.set > 0 ? 1.4 : 0;
    r.ovenGlass.material.opacity = look ? 0.12 : 0.55;
    this.doorPivot.rotation.x += ((ov.door ? 1.45 : 0) - this.doorPivot.rotation.x) * Math.min(1, dt * 5);
    r.trayDrip.material.opacity = clamp((ov.trayFat + ov.trayWater) * 1000 / 20, 0, 0.8);
    if (ov.steam > 0 && ov.door) P.steam('oven', new THREE.Vector3(0, 0.66, 0.32), 0.2, Math.min(40, ov.steam * 1e5), dt, 0.7);
    if (ov.smoke > 0.1) P.smoke('ovsmk', new THREE.Vector3(0, ov.door ? 0.7 : 0.78, 0.33), 0.2, Math.min(20, ov.smoke * 3), dt, 0.5);
    // ---- grill
    const gr = W.grill;
    const heat = clamp((gr.Tc - 300) / 600, 0, 1.2);
    r.coalMat.emissiveIntensity = heat * (2.2 + 0.4 * Math.sin(t * 3) + 0.2 * Math.sin(t * 11));
    r.coalMat.emissive.setRGB(1, 0.25 + 0.25 * clamp(heat - 0.6, 0, 1), 0.02);
    r.coalMat.color.setRGB(0.1 + 0.25 * clamp(gr.ash * 10, 0, 1), 0.1 + 0.25 * clamp(gr.ash * 10, 0, 1), 0.1 + 0.24 * clamp(gr.ash * 10, 0, 1));
    r.coalMesh.count = Math.round(70 * clamp(gr.coal / 2.2, 0, 1));
    r.coalLight.intensity = heat * 3;
    r.lidPivot.rotation.x += ((gr.lid ? 0 : -1.85) - r.lidPivot.rotation.x) * Math.min(1, dt * 4);
    r.lidMat.opacity = gr.lid ? 0.38 : 1; r.lidMat.depthWrite = !gr.lid;
    r.woodChunk.visible = gr.wood > 0.02; r.woodChunk.material.emissiveIntensity = gr.wood > 0 ? 0.4 + 0.2 * Math.sin(t * 5) : 0;
    const gc = ANCHORS.grill;
    if (heat > 0.3 && !gr.lid) P.fire('coalfire', new THREE.Vector3(gc.x - 0.12, gc.y - 0.12, gc.z), 0.15, heat * 20, dt, 0.4);
    if (heat > 0.5) P.sparks('coalsp', new THREE.Vector3(gc.x - 0.12, gc.y - 0.1, gc.z), 0.15, heat * (gr.lid ? 0.5 : 3), dt);
    if (gr.smokeLevel > 0.05) {
      if (gr.lid) P.smoke('gsmk', new THREE.Vector3(gc.x, gc.y + 0.3, gc.z), 0.03, 14 * gr.smokeLevel, dt, 0.3);
      else P.smoke('gsmk', new THREE.Vector3(gc.x - 0.1, gc.y, gc.z), 0.15, 10 * gr.smokeLevel, dt, 0.25);
    }
    // ---- bath display & water ripple
    r.bathDisplay.material.color.setHex(W.bath.set > 0 ? (Math.abs(W.bath.set - W.bath.T) < 0.5 ? 0x40ff90 : 0xffb030) : 0x223322);
    // ---- foods
    for (const v of W.vessels()) {
      const key = v.items.map((i) => `${i.id}:${i.zone || ''}`).join(',') + '|' + (v.type === 'pot' ? Math.round(v.mL * 50) : '');
      if (this.layoutKeys.get(v.uid) !== key) { this.layout(v); this.layoutKeys.set(v.uid, key); }
      for (const it of v.items) {
        const fv = this.foods.get(it.id); if (!fv) continue;
        fv.syncState();
        fv.animate(dt, t);
        // emitters
        const pos = fv.pieces[0]?.pos; if (!pos) continue;
        const kgps = (it.flux.evap / (it.lastDt || 1)) * it.count;
        if (v.type !== 'pot' && v.type !== 'bath' && kgps > 0) P.steam('it' + it.id, new THREE.Vector3(pos.x, pos.y + fv.ext.h, pos.z), Math.max(0.02, fv.ext.r * (fv.visCount > 1 ? 1.5 : 0.6)), Math.min(40, kgps * 3e5 * fx), dt, 0.8);
        if (it.flux.smoke > 0.2 && v.type !== 'pot') P.smoke('itsm' + it.id, new THREE.Vector3(pos.x, pos.y + fv.ext.h, pos.z), fv.ext.r * 0.6, Math.min(25, it.flux.smoke * 2), dt, 0.7);
        if (it.flareTimer > 0 && v.type === 'grill') P.fire('flare' + it.id, new THREE.Vector3(pos.x, ANCHORS.grill.y - 0.02, pos.z), fv.ext.r * 0.7, 80, dt, 1.2);
        if (v.type === 'bath') {
          let bag = this.bags.get(it.id);
          if (!bag) {
            bag = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.1, transparent: true, opacity: 0.18, depthWrite: false }));
            this.foodRoot.add(bag); this.bags.set(it.id, bag);
          }
          bag.visible = true; bag.position.copy(pos);
          bag.scale.set((fv.ext.w || fv.ext.r * 2) + 0.03, fv.ext.h * 2 + 0.01, (fv.ext.d || fv.ext.r * 2) + 0.03);
        } else { const bag = this.bags.get(it.id); if (bag) bag.visible = false; }
      }
    }
    // selection marker
    if (selected && this.foods.get(selected.id)) {
      const fv = this.foods.get(selected.id); const p = fv.pieces[0].pos;
      this.selRing.visible = true;
      const R = fv.ext.r * (fv.visCount > 1 ? 1.3 : 1.05) + 0.01;
      this.selRing.scale.setScalar(R / 0.064);
      this.selRing.position.set(p.x, p.y - fv.ext.h + 0.003, p.z);
      this.selRing.material.opacity = 0.55 + 0.3 * Math.sin(t * 5);
    } else this.selRing.visible = false;
    if (activeVessel) {
      const R = this.region(activeVessel);
      this.activeRing.visible = R.kind === 'flat' || R.kind === 'pot';
      if (this.activeRing.visible) { this.activeRing.position.set(R.c.x, ANCHORS.burners[0].y - 0.0, R.c.z); this.activeRing.scale.setScalar((R.R + 0.035) / 0.164); }
    } else this.activeRing.visible = false;
  }
}
