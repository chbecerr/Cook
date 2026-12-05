// Food rendering: a physically based material whose colour is driven per face/sector by
// the simulation (protein denaturation, Maillard browning, caramelisation, char, grill marks,
// surface moisture → gloss, chlorophyll loss → olive, etc.).
import * as THREE from 'three';
import { buildFoodGeometry, foodExtent } from './foodgeo.js';
import { foodTex, foodBump } from './textures.js';
import { clamp } from '../sim/physics.js';

// colours in the database are sRGB; shader math happens in linear space
const lin = (x) => Math.pow(Math.max(0, x), 2.2);
const v3 = (a) => new THREE.Vector3(lin(a[0]), lin(a[1]), lin(a[2]));

function makeMaterial(def) {
  const c = def.colors;
  const uniforms = {
    uRaw: { value: v3(c.raw) }, uMid: { value: v3(c.mid) }, uDone: { value: v3(c.done) },
    uFatRaw: { value: v3(c.fatRaw || c.raw) }, uFatDone: { value: v3(c.fatDone || c.done) },
    uOlive: { value: v3(c.olive || [0.45, 0.48, 0.2]) }, uOliveAmt: { value: 0 },
    uMarb: { value: def.marbling ?? (def.tex === 'chickenskin' ? 0 : 0) },
    uMode: { value: def.geom === 'slab' ? 0 : 1 }, uK: { value: def.sectors || 4 },
    uCook: { value: new THREE.Vector4() }, uBrown: { value: new THREE.Vector4() }, uChar: { value: new THREE.Vector4() },
    uMark: { value: new THREE.Vector4() }, uWet: { value: new THREE.Vector4() },
    uSideCook: { value: 0 }, uMarkFreq: { value: 125 }, uSkin: { value: -1 }, uSkinCol: { value: v3(def.skinColor || [0.96, 0.86, 0.7]) },
    uFatLum: { value: 1 },
  };
  const mat = new THREE.MeshStandardMaterial({
    map: foodTex(def.tex || 'default'), bumpMap: foodBump(def.tex || 'default'), bumpScale: ['corn', 'broccoli', 'chickenskin', 'ground'].includes(def.tex) ? 0.06 : 0.025,
    roughness: 0.6, metalness: 0, side: def.mesh === 'pepper' ? THREE.DoubleSide : THREE.FrontSide,
  });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos; varying vec3 vObjN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = position; vObjN = normalize(objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vObjPos; varying vec3 vObjN;
uniform vec3 uRaw, uMid, uDone, uFatRaw, uFatDone, uOlive, uSkinCol;
uniform float uOliveAmt, uMarb, uMode, uK, uSideCook, uMarkFreq, uSkin, uFatLum;
uniform vec4 uCook, uBrown, uChar, uMark, uWet;
float gRough = 0.6;
float pick(vec4 v, float i) { return i < 0.5 ? v.x : i < 1.5 ? v.y : i < 2.5 ? v.z : v.w; }
float faceVal(vec4 v, float sideF, float sideOverride) {
  vec3 n = normalize(vObjN);
  if (uMode < 0.5) {
    float top = smoothstep(0.3, 0.8, n.y);
    float bot = smoothstep(0.3, 0.8, -n.y);
    float side = clamp(1.0 - top - bot, 0.0, 1.0);
    float sv = sideOverride >= 0.0 ? sideOverride : mix(v.x, v.y, 0.5) * sideF;
    return bot * v.x + top * v.y + side * sv;
  }
  float a = atan(-n.z, -n.y); if (a < 0.0) a += 6.2831853;
  float s = a / (6.2831853 / uK);
  float i0 = floor(s); float f = s - i0;
  float v0 = pick(v, mod(i0, uK)); float v1 = pick(v, mod(i0 + 1.0, uK));
  float ring = mix(v0, v1, smoothstep(0.0, 1.0, f));
  float avg = uK > 2.5 ? (v.x + v.y + v.z + v.w) * 0.25 : (v.x + v.y) * 0.5;
  return mix(ring, avg, smoothstep(0.75, 0.98, abs(n.x)));
}`)
      .replace('#include <map_fragment>', `
vec4 tx = texture2D(map, vMapUv);
float fatM = clamp(tx.r * uMarb, 0.0, 1.0);
float cook = faceVal(uCook, 1.0, uSideCook);
vec3 lean = mix(uRaw, uMid, smoothstep(0.0, 0.5, cook));
lean = mix(lean, uDone, smoothstep(0.45, 1.0, cook));
vec3 fatc = mix(uFatRaw, uFatDone, smoothstep(0.2, 1.0, cook)) * uFatLum;
vec3 col = mix(lean, fatc, fatM);
float skinW = uSkin > 2.5 ? 1.0 : uSkin < -0.5 ? 0.0 : (uMode < 0.5 ? (uSkin < 0.5 ? smoothstep(0.3, 0.8, -vObjN.y) : smoothstep(0.3, 0.8, vObjN.y)) : 0.0);
col = mix(col, uSkinCol * mix(1.0, 0.92, cook), skinW * 0.85);
col *= 0.72 + 0.56 * tx.g;
col = mix(col, uOlive, uOliveAmt);
float br = faceVal(uBrown, 0.25, -1.0) * (0.6 + 0.8 * tx.b);
float mk = faceVal(uMark, 0.0, -1.0);
float stripe = 0.0;
if (mk > 0.001) {
  stripe = smoothstep(0.55, 0.85, abs(sin(vObjPos.x * uMarkFreq + vObjPos.z * uMarkFreq * 0.55)));
  br += stripe * mk * 1.6;
}
vec3 golden = vec3(0.65, 0.30, 0.06), brown = vec3(0.21, 0.06, 0.012), dark = vec3(0.045, 0.013, 0.004);
vec3 bc = mix(golden, brown, smoothstep(0.4, 2.4, br));
bc = mix(bc, dark, smoothstep(2.6, 6.5, br));
float bAmt = 1.0 - exp(-br * 1.5);
col = mix(col, bc * (0.82 + 0.36 * tx.g), bAmt * 0.96);
float ch = faceVal(uChar, 0.3, -1.0) * (0.5 + tx.b) + stripe * max(0.0, mk - 2.2) * 0.6;
col = mix(col, vec3(0.004, 0.003, 0.002), smoothstep(0.15, 1.3, ch));
diffuseColor.rgb = col;
float wet = faceVal(uWet, 1.0, -1.0);
gRough = mix(0.82, 0.28, wet) + smoothstep(0.5, 2.5, br) * 0.08;
`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;');
  };
  mat.userData.uniforms = uniforms;
  mat.customProgramCacheKey = () => 'food-v1';
  return mat;
}

function setV4(v, arr) { v.set(arr[0] || 0, arr[1] || 0, arr[2] || 0, arr[3] || 0); }

export class FoodViz {
  constructor(item, parent) {
    this.item = item;
    const def = item.def;
    this.def = def;
    this.ext = foodExtent(def);
    this.group = new THREE.Group();
    this.group.userData.item = item;
    parent.add(this.group);
    this.visCount = Math.min(item.count, def.mesh === 'pasta' ? 1 : def.mesh === 'dice' ? 60 : 40);
    this.mat = makeMaterial(def);
    const geo = buildFoodGeometry(def);
    if (def.mesh === 'friedegg') this.buildFriedEgg(geo);
    else if (def.mesh === 'egg') {
      this.shellMat = new THREE.MeshStandardMaterial({ color: 0xe9d3b5, roughness: 0.55 });
      this.mesh = new THREE.Mesh(geo, this.shellMat);
    } else if (this.visCount > 1) {
      this.mesh = new THREE.InstancedMesh(geo, this.mat, this.visCount);
      this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    } else this.mesh = new THREE.Mesh(geo, this.mat);
    if (this.mesh) {
      this.mesh.castShadow = true; this.mesh.receiveShadow = true;
      this.mesh.userData.item = item;
      this.group.add(this.mesh);
    }
    if (def.mesh === 'drumstick') {
      const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.03, 8), new THREE.MeshStandardMaterial({ color: 0xf2e6d0, roughness: 0.4 }));
      bone.rotation.z = Math.PI / 2; bone.position.x = -def.dims.len / 2 - 0.02;
      if (this.visCount === 1) this.group.add(bone);
    }
    this.pieces = [];
    for (let i = 0; i < this.visCount; i++) this.pieces.push({ pos: new THREE.Vector3(), yaw: Math.random() * Math.PI * 2, roll: 0, flipAng: 0, bob: Math.random() * 10 });
    this.dummy = new THREE.Object3D();
    this.highlight = null;
    this.flipAnim = 0; this.lastOrient = item.orient;
    this.scale = new THREE.Vector3(1, 1, 1);
  }

  buildFriedEgg(geo) {
    this.mat.transparent = true;
    this.mat.userData.uniforms.uRaw.value.set(0.82, 0.78, 0.6);
    this.white = new THREE.Mesh(geo, this.mat); this.white.receiveShadow = true; this.white.castShadow = true;
    this.white.userData.item = this.item;
    this.group.add(this.white);
    const yg = new THREE.SphereGeometry(0.018, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2); yg.scale(1, 0.62, 1);
    this.yolkMat = new THREE.MeshPhysicalMaterial({ color: 0xffa21a, roughness: 0.12, clearcoat: 0.8, clearcoatRoughness: 0.1 });
    this.yolkMesh = new THREE.Mesh(yg, this.yolkMat); this.yolkMesh.position.set(0.006, 0.0018, 0.004); this.yolkMesh.castShadow = true;
    this.yolkMesh.userData.item = this.item;
    this.group.add(this.yolkMesh);
    this.mesh = null;
  }

  dispose() {
    this.group.parent && this.group.parent.remove(this.group);
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    this.mat.dispose();
  }

  // set uniforms from simulation state
  syncState() {
    const it = this.item; const def = this.def; const u = this.mat.userData.uniforms;
    const F = it.nFaces;
    const cook = [], brown = [], char = [], mark = [], wet = [];
    for (let f = 0; f < Math.min(F, 4); f++) {
      const fs = it.faceState[f]; const i = it.faces[f].node;
      let c;
      if (it.kind === 'meat' || it.kind === 'egg') c = it.myo[i];
      else if (it.kind === 'pasta') c = clamp(it.mw[i] / it.mwSat[i], 0, 1);
      else c = clamp((1 - it.firm[i]) * 1.6, 0, 1);
      cook.push(c);
      brown.push(Math.min(8, fs.maillard + fs.caramel * 1.2));
      char.push(fs.char);
      mark.push(Math.min(4, fs.mark));
      const glossy = (fs.film > 1e-6 ? 0.75 : 0) + (fs.fat > 1e-6 ? 0.65 : 0) + (it.location?.type === 'pot' || it.location?.type === 'bath' ? 0.7 : 0);
      wet.push(clamp(glossy + (1 - fs.crisp) * 0.35 - fs.char * 0.4, 0.05, 1));
    }
    setV4(u.uCook.value, cook); setV4(u.uBrown.value, brown); setV4(u.uChar.value, char); setV4(u.uMark.value, mark); setV4(u.uWet.value, wet);
    if (it.kind === 'meat') u.uSideCook.value = it.avg(it.myo);
    else if (it.kind === 'pasta') u.uSideCook.value = cook[0];
    else if (it.kind === 'egg') u.uSideCook.value = it.avg(it.white, (i) => !it.yolkPart[i]);
    else u.uSideCook.value = clamp((1 - it.firmness()) * 1.6, 0, 1);
    if (def.chloro) u.uOliveAmt.value = clamp((1 - it.avg(it.chl)) * 0.95, 0, 0.95);
    if (def.skin === 1 || def.skin === 0) u.uSkin.value = def.skin;
    else if (def.skin === 'all') u.uSkin.value = 3;
    if (def.mesh === 'potato') u.uSkin.value = 3;
    if (def.mesh === 'pepper') u.uSkin.value = 0;
    // translucent onions as they soften
    if (def.translucent) u.uFatLum.value = 1;
    // shrinkage
    const wl = clamp(it.weightLoss(), 0, 0.6);
    if (it.kind === 'meat') this.scale.set(1 - 0.32 * wl, 1 + 0.35 * wl, 1 - 0.32 * wl);
    else if (it.kind === 'veg') { const s = 1 - 0.55 * wl; this.scale.set(s, Math.max(0.4, 1 - 0.8 * wl), s); }
    else if (it.kind === 'pasta') { const h = clamp(it.mw[0] / it.mwSat[0], 0, 1); this.scale.set(1, 1 + 0.6 * h, 1 + 0.6 * h); }
    else this.scale.set(1, 1, 1);
    // fried egg: white opacity and yolk state
    if (def.mesh === 'friedegg') {
      const wset = it.avg(it.white, (i) => !it.yolkPart[i]);
      this.mat.opacity = 0.45 + 0.55 * clamp(wset * 1.3, 0, 1);
      u.uCook.value.set(Math.min(1, wset * 1.2), Math.min(1, wset * 1.2), 0, 0);
      u.uRaw.value.set(0.82, 0.78, 0.6); u.uMid.value.set(0.93, 0.91, 0.86); u.uDone.value.set(0.97, 0.96, 0.92);
      const ys = it.avg(it.yolk, (i) => it.yolkPart[i]);
      const top = it.faces[1].node; const film = it.white[top] > 0.4 ? 0 : 0;
      const topSet = clamp(it.yolk[top] * 1.2, 0, 1);
      const col = new THREE.Color(1.0, 0.63, 0.1).lerp(new THREE.Color(1.0, 0.82, 0.38), clamp(ys * 1.3, 0, 1));
      col.lerp(new THREE.Color(0.98, 0.9, 0.82), topSet * 0.55 + film);
      this.yolkMat.color.copy(col);
      this.yolkMat.roughness = 0.1 + 0.6 * clamp(ys, 0, 1);
      this.yolkMat.clearcoat = 0.8 * (1 - clamp(ys * 1.5, 0, 1));
    }
  }

  // positions for pieces are provided by the vessel layout (local coords inside vessel group)
  setPieces(list) {
    for (let i = 0; i < this.pieces.length; i++) {
      const L = list[i % list.length];
      this.pieces[i].target = L;
    }
  }

  animate(dt, time) {
    const it = this.item;
    // flip / roll animation
    const radial = it.isRadial();
    const K = it.K || 2;
    const targetRoll = radial ? -(it.orient * 2 * Math.PI) / K : it.orient * Math.PI;
    for (const p of this.pieces) {
      if (!p.target) continue;
      // smooth move
      p.pos.lerp(p.target.pos, Math.min(1, dt * 6));
      let diff = targetRoll - p.roll;
      if (!radial) { p.roll += diff * Math.min(1, dt * 7); } else {
        while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
        p.roll += diff * Math.min(1, dt * 7);
      }
      p.lift = Math.sin(Math.min(1, Math.abs(diff) / (radial ? 1 : Math.PI)) * Math.PI) * 0.03;
    }
    if (this.mesh && this.mesh.isInstancedMesh) {
      for (let i = 0; i < this.pieces.length; i++) {
        const p = this.pieces[i];
        this.composeMatrix(p, time);
        this.mesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.mesh.instanceMatrix.needsUpdate = true;
      this.group.position.set(0, 0, 0); this.group.rotation.set(0, 0, 0);
      this.mesh.computeBoundingSphere();
    } else {
      const p = this.pieces[0];
      this.composeMatrix(p, time);
      this.group.position.copy(this.dummy.position);
      this.group.quaternion.copy(this.dummy.quaternion);
      this.group.scale.copy(this.dummy.scale);
    }
  }
  composeMatrix(p, time) {
    const d = this.dummy;
    const t = p.target || {};
    d.position.copy(p.pos);
    d.position.y += (p.lift || 0) + (t.bob ? Math.sin(time * 2.2 + p.bob) * t.bob : 0);
    d.rotation.set(0, 0, 0);
    d.quaternion.identity();
    const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.yaw ?? p.yaw);
    const extra = t.tumble ? new THREE.Quaternion().setFromEuler(new THREE.Euler(p.bob * 3 + time * 0.2 * t.tumble, p.bob * 5, p.bob)) : new THREE.Quaternion();
    const rollAxis = new THREE.Vector3(this.item.isRadial() ? 1 : 0, 0, this.item.isRadial() ? 0 : 1);
    const roll = new THREE.Quaternion().setFromAxisAngle(rollAxis, p.roll);
    d.quaternion.copy(yaw).multiply(extra).multiply(roll);
    d.scale.copy(this.scale);
    if (t.scale) d.scale.multiplyScalar(t.scale);
    d.updateMatrix();
  }
}

export { foodExtent };
