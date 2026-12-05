// Lightweight GPU point-sprite particle systems for steam, smoke, fire, bubbles and sparks.
import * as THREE from 'three';
import { smokeSpriteTex, spriteTex } from './textures.js';

const VERT = `
attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
varying float vAlpha; varying vec3 vColor;
uniform float uScale;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uScale / -mv.z;
  vAlpha = aAlpha; vColor = aColor;
}`;
const FRAG = `
uniform sampler2D uTex; varying float vAlpha; varying vec3 vColor;
void main() {
  vec4 t = texture2D(uTex, gl_PointCoord);
  gl_FragColor = vec4(vColor, t.a * vAlpha);
  if (gl_FragColor.a < 0.003) discard;
}`;

class System {
  constructor(scene, max, tex, blending) {
    this.max = max; this.n = 0;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3);
    this.size = new Float32Array(max); this.alpha = new Float32Array(max); this.color = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.grow = new Float32Array(max); this.a0 = new Float32Array(max); this.type = new Uint8Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.color, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: tex }, uScale: { value: 600 } },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false;
    scene.add(this.points);
  }
  spawn(p, v, size, life, color, alpha, grow, type = 0) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.pos.set(p, i * 3); this.vel.set(v, i * 3); this.color.set(color, i * 3);
    this.size[i] = size; this.life[i] = 0; this.maxLife[i] = life; this.a0[i] = alpha; this.grow[i] = grow; this.type[i] = type;
    this.alpha[i] = 0;
  }
  update(dt) {
    let i = 0;
    while (i < this.n) {
      this.life[i] += dt;
      if (this.life[i] >= this.maxLife[i]) {
        const j = --this.n;
        if (i !== j) {
          for (let k = 0; k < 3; k++) { this.pos[i * 3 + k] = this.pos[j * 3 + k]; this.vel[i * 3 + k] = this.vel[j * 3 + k]; this.color[i * 3 + k] = this.color[j * 3 + k]; }
          this.size[i] = this.size[j]; this.life[i] = this.life[j]; this.maxLife[i] = this.maxLife[j]; this.a0[i] = this.a0[j]; this.grow[i] = this.grow[j]; this.type[i] = this.type[j];
        }
        continue;
      }
      const t = this.life[i] / this.maxLife[i];
      const ty = this.type[i];
      // buoyant plumes accelerate up and spread; drag
      if (ty === 0) { this.vel[i * 3 + 1] += dt * 0.06; this.vel[i * 3] *= 0.985; this.vel[i * 3 + 2] *= 0.985; this.vel[i * 3] += (Math.random() - 0.5) * dt * 0.05; this.vel[i * 3 + 2] += (Math.random() - 0.5) * dt * 0.05; }
      if (ty === 2) { this.vel[i * 3 + 1] -= dt * 3; }
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] += this.grow[i] * dt;
      const fade = ty === 1 ? Math.sin(Math.PI * t) : Math.min(1, t * 6) * (1 - t) * (1 - t);
      this.alpha[i] = this.a0[i] * fade;
      i++;
    }
    this.geo.setDrawRange(0, this.n);
    for (const k of ['position', 'aSize', 'aAlpha', 'aColor']) this.geo.attributes[k].needsUpdate = true;
  }
}

export class Particles {
  constructor(scene) {
    this.soft = new System(scene, 3000, smokeSpriteTex(), THREE.NormalBlending);
    this.glow = new System(scene, 1500, spriteTex(), THREE.AdditiveBlending);
    this.acc = new Map();
  }
  setScale(h) { this.soft.mat.uniforms.uScale.value = h * 0.9; this.glow.mat.uniforms.uScale.value = h * 0.9; }
  // accumulate fractional spawns per emitter key
  _count(key, rate, dt) {
    const a = (this.acc.get(key) || 0) + rate * dt;
    const n = Math.floor(a); this.acc.set(key, a - n); return n;
  }
  steam(key, pos, radius, rate, dt, strength = 1) {
    const n = Math.min(this._count(key, rate, dt), 12);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * radius;
      this.soft.spawn([pos.x + Math.cos(a) * r, pos.y, pos.z + Math.sin(a) * r], [(Math.random() - 0.5) * 0.03, 0.08 + Math.random() * 0.1, (Math.random() - 0.5) * 0.03],
        0.025 + Math.random() * 0.025, 1.6 + Math.random() * 1.2, [0.95, 0.96, 0.98], 0.09 * strength, 0.06);
    }
  }
  smoke(key, pos, radius, rate, dt, dark = 0.5) {
    const n = Math.min(this._count(key, rate, dt), 10);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * radius;
      const c = 0.75 - dark * 0.5;
      this.soft.spawn([pos.x + Math.cos(a) * r, pos.y, pos.z + Math.sin(a) * r], [(Math.random() - 0.5) * 0.04, 0.12 + Math.random() * 0.12, (Math.random() - 0.5) * 0.04],
        0.04 + Math.random() * 0.04, 3 + Math.random() * 2, [c, c * 0.98, c * 0.96], 0.22 + dark * 0.2, 0.1);
    }
  }
  fire(key, pos, radius, rate, dt, height = 1) {
    const n = Math.min(this._count(key, rate, dt), 20);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * radius;
      const h = Math.random();
      this.glow.spawn([pos.x + Math.cos(a) * r, pos.y, pos.z + Math.sin(a) * r], [(Math.random() - 0.5) * 0.05, (0.25 + Math.random() * 0.35) * height, (Math.random() - 0.5) * 0.05],
        0.03 + Math.random() * 0.035, 0.25 + Math.random() * 0.3, [1.0, 0.45 + h * 0.3, 0.1 + h * 0.1], 0.65, -0.06, 1);
    }
  }
  bubbles(key, pos, radius, rate, dt) {
    const n = Math.min(this._count(key, rate, dt), 16);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * radius;
      this.glow.spawn([pos.x + Math.cos(a) * r, pos.y + 0.002, pos.z + Math.sin(a) * r], [0, 0.004, 0], 0.006 + Math.random() * 0.01, 0.25 + Math.random() * 0.4, [0.55, 0.55, 0.55], 0.6, 0.02, 1);
    }
  }
  spatter(key, pos, radius, rate, dt) {
    const n = Math.min(this._count(key, rate, dt), 8);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * radius;
      this.glow.spawn([pos.x + Math.cos(a) * r, pos.y, pos.z + Math.sin(a) * r], [(Math.random() - 0.5) * 0.4, 0.3 + Math.random() * 0.5, (Math.random() - 0.5) * 0.4], 0.004, 0.25 + Math.random() * 0.2, [1, 0.95, 0.8], 0.8, 0, 2);
    }
  }
  sparks(key, pos, radius, rate, dt) {
    const n = Math.min(this._count(key, rate, dt), 6);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * radius;
      this.glow.spawn([pos.x + Math.cos(a) * r, pos.y, pos.z + Math.sin(a) * r], [(Math.random() - 0.5) * 0.2, 0.4 + Math.random() * 0.6, (Math.random() - 0.5) * 0.2], 0.006, 0.8 + Math.random() * 0.8, [1, 0.6, 0.2], 1, -0.004, 2);
    }
  }
  update(dt) { this.soft.update(dt); this.glow.update(dt); }
}
