// Procedurally generated canvas textures (no image assets needed).
import * as THREE from 'three';

// ---------------------------------------------------------------- noise
function hash(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177; h = h ^ (h >>> 16);
  return (h & 0xffffff) / 0xffffff;
}
function vnoise(x, y, s, period) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const p = period || 1e9;
  const w = (a) => ((a % p) + p) % p;
  const a = hash(w(xi), w(yi), s), b = hash(w(xi + 1), w(yi), s), c = hash(w(xi), w(yi + 1), s), d = hash(w(xi + 1), w(yi + 1), s);
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, s = 1, oct = 4, period = 0) {
  let f = 0, amp = 0.5, fr = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    f += amp * vnoise(x * fr, y * fr, s + i * 17, period ? period * fr : 0);
    norm += amp; amp *= 0.5; fr *= 2;
  }
  return f / norm;
}

function canvas(w, h = w) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
function pixelTex(size, fn, { srgb = true, repeat = 1 } = {}) {
  const c = canvas(size); const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size); const d = img.data;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [r, g, b, a = 255] = fn(x / size, y / size, x, y);
    const k = (y * size + x) * 4; d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = a;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const C = (v) => Math.max(0, Math.min(255, v * 255));

// ---------------------------------------------------------------- environment textures
export function graniteTex() {
  return pixelTex(512, (u, v) => {
    const n = fbm(u * 24, v * 24, 3, 3, 24);
    const s = hash(Math.floor(u * 512), Math.floor(v * 512), 9);
    let r = 0.20 + 0.10 * n, g = 0.19 + 0.10 * n, b = 0.18 + 0.09 * n;
    if (s > 0.93) { r += 0.35; g += 0.33; b += 0.3; }
    else if (s < 0.06) { r *= 0.4; g *= 0.4; b *= 0.4; }
    const vein = fbm(u * 6, v * 6, 11, 4, 6);
    if (Math.abs(vein - 0.5) < 0.012) { r += 0.2; g += 0.18; b += 0.16; }
    return [C(r), C(g), C(b)];
  }, { repeat: 2 });
}
export function woodTex(base = [0.55, 0.36, 0.2], rings = 40, seed = 5) {
  return pixelTex(512, (u, v) => {
    const n = fbm(u * 3, v * 30, seed, 4, 3);
    const g = Math.sin((v * rings + n * 6) * Math.PI) * 0.5 + 0.5;
    const fine = fbm(u * 80, v * 4, seed + 2, 2, 80);
    const k = 0.75 + 0.18 * g + 0.12 * fine;
    return [C(base[0] * k), C(base[1] * k), C(base[2] * k)];
  });
}
export function tileTex() {
  // white subway tiles with grout
  const W = 512;
  return pixelTex(W, (u, v, x, y) => {
    const rows = 8, cols = 4;
    const row = Math.floor(v * rows);
    const off = row % 2 ? 0.5 / cols : 0;
    const cu = ((u + off) * cols) % 1, cv = (v * rows) % 1;
    const grout = cu < 0.02 || cu > 0.98 || cv < 0.04 || cv > 0.96;
    if (grout) return [C(0.62), C(0.6), C(0.57)];
    const n = fbm(u * 40, v * 40, 4, 2, 40) * 0.05;
    const edge = Math.min(cu, 1 - cu, cv * 0.5, (1 - cv) * 0.5);
    const shade = 0.92 + n - (edge < 0.03 ? (0.03 - edge) * 2 : 0);
    return [C(shade * 0.95), C(shade * 0.96), C(shade * 0.94)];
  }, { repeat: 1 });
}
export function tileBump() {
  return pixelTex(512, (u, v) => {
    const rows = 8, cols = 4; const row = Math.floor(v * rows); const off = row % 2 ? 0.5 / cols : 0;
    const cu = ((u + off) * cols) % 1, cv = (v * rows) % 1;
    const e = Math.min(cu, 1 - cu, cv * 0.5, (1 - cv) * 0.5);
    const h = e < 0.012 ? 0 : Math.min(1, e * 30);
    return [C(h), C(h), C(h)];
  }, { srgb: false });
}
export function floorTex() {
  return pixelTex(512, (u, v) => {
    const cu = (u * 4) % 1, cv = (v * 4) % 1;
    const ti = Math.floor(u * 4) + Math.floor(v * 4) * 4;
    const grout = cu < 0.015 || cv < 0.015;
    if (grout) return [C(0.3), C(0.28), C(0.26)];
    const n = fbm(u * 16, v * 16, 7 + ti, 4, 16);
    const base = 0.42 + 0.12 * n + hash(ti, 1, 3) * 0.06;
    return [C(base * 1.05), C(base * 0.95), C(base * 0.82)];
  }, { repeat: 4 });
}
export function brushedTex() {
  return pixelTex(256, (u, v) => {
    const s = fbm(u * 2, v * 200, 13, 3, 2);
    const k = 0.35 + 0.3 * s;
    return [C(k), C(k), C(k)];
  }, { srgb: false });
}
export function speckleRough(base = 0.6, amt = 0.25, seed = 21) {
  return pixelTex(256, (u, v) => {
    const k = base + amt * (fbm(u * 30, v * 30, seed, 3, 30) - 0.5) * 2;
    return [C(k), C(k), C(k)];
  }, { srgb: false });
}
export function grassTex() {
  return pixelTex(512, (u, v) => {
    const n = fbm(u * 20, v * 20, 31, 5, 20);
    const s = hash(Math.floor(u * 512), Math.floor(v * 512), 2);
    const k = 0.6 + 0.4 * n + (s - 0.5) * 0.2;
    return [C(0.20 * k), C(0.42 * k), C(0.13 * k)];
  }, { repeat: 12 });
}
export function brickTex() {
  return pixelTex(512, (u, v) => {
    const rows = 10, cols = 4; const row = Math.floor(v * rows); const off = row % 2 ? 0.5 / cols : 0;
    const cu = ((u + off) * cols) % 1, cv = (v * rows) % 1;
    if (cu < 0.03 || cv < 0.08) return [C(0.65), C(0.62), C(0.58)];
    const b = hash(Math.floor((u + off) * cols), row, 4);
    const n = fbm(u * 50, v * 50, 2, 3, 50);
    const k = 0.75 + 0.2 * b + 0.15 * n;
    return [C(0.55 * k), C(0.25 * k), C(0.18 * k)];
  }, { repeat: 2 });
}
export function skyTexture() {
  const c = canvas(16, 256); const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#3d79c7'); g.addColorStop(0.45, '#8db8e6'); g.addColorStop(0.55, '#d8e6f0'); g.addColorStop(1, '#e9e2d0');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 16, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function spriteTex() {
  const c = canvas(64); const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
export function smokeSpriteTex() {
  const t = pixelTex(128, (u, v) => {
    const dx = u - 0.5, dy = v - 0.5; const r = Math.sqrt(dx * dx + dy * dy) * 2;
    const n = fbm(u * 6, v * 6, 77, 4);
    const a = Math.max(0, 1 - r) ** 1.5 * (0.5 + n);
    return [255, 255, 255, C(Math.min(1, a))];
  }, { srgb: false });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// ---------------------------------------------------------------- food detail textures
// R = fat/secondary mask, G = luminance detail (0.5 = neutral), B = browning variation
const FOOD_CACHE = {};
export function foodTex(kind) {
  if (FOOD_CACHE[kind]) return FOOD_CACHE[kind];
  const S = 256; let fn;
  const seed = [...kind].reduce((a, c) => a + c.charCodeAt(0), 0);
  const browning = (u, v) => fbm(u * 10, v * 10, seed + 3, 4, 10);
  switch (kind) {
    case 'marbled': case 'brisket':
      fn = (u, v) => {
        const n = fbm(u * 5, v * 5, seed, 5, 5);
        const veins = Math.abs(fbm(u * 3, v * 3, seed + 9, 5, 3) - 0.5);
        let fat = veins < 0.035 ? 1 - veins / 0.035 : 0;
        fat = Math.max(fat, n > 0.68 ? (n - 0.68) * 5 : 0);
        if (kind === 'brisket' && v > 0.85) fat = 1;
        const fib = 0.5 + 0.15 * (fbm(u * 60, v * 6, seed + 1, 2, 60) - 0.5);
        return [C(Math.min(1, fat)), C(fib), C(browning(u, v))];
      };
      break;
    case 'lean': case 'pork': case 'chicken': case 'shrimp':
      fn = (u, v) => {
        const fib = 0.5 + 0.25 * (fbm(u * 50, v * 5, seed, 3, 50) - 0.5);
        const fat = kind === 'pork' && v > 0.88 ? 1 : (fbm(u * 4, v * 4, seed + 4, 4, 4) > 0.74 ? 0.5 : 0);
        return [C(fat), C(fib), C(browning(u, v))];
      };
      break;
    case 'ground':
      fn = (u, v, x, y) => {
        const cell = hash(Math.floor(u * 90), Math.floor(v * 90), seed);
        const fat = cell > 0.72 ? 1 : 0;
        const det = 0.5 + 0.25 * (fbm(u * 40, v * 40, seed + 1, 3, 40) - 0.5);
        return [C(fat), C(det), C(browning(u, v))];
      };
      break;
    case 'bacon':
      fn = (u, v) => {
        const w = fbm(u * 2, v * 2, seed, 3, 2) * 0.2;
        const band = Math.sin((v + w) * Math.PI * 7);
        const fat = band > 0.2 ? 1 : 0;
        return [C(fat), C(0.5 + 0.1 * fbm(u * 30, v * 30, seed, 2, 30)), C(browning(u, v))];
      };
      break;
    case 'salmon':
      fn = (u, v) => {
        const line = Math.abs(Math.sin((u * 1.4 + v * 0.6 + fbm(u * 3, v * 3, seed, 3, 3) * 0.2) * Math.PI * 9));
        const fat = line < 0.12 ? 1 - line / 0.12 : 0;
        return [C(fat), C(0.5 + 0.08 * fbm(u * 30, v * 30, seed + 1, 2, 30)), C(browning(u, v))];
      };
      break;
    case 'chickenskin':
      fn = (u, v) => {
        const bump = hash(Math.floor(u * 60), Math.floor(v * 60), seed);
        const fat = 0.55 + 0.4 * fbm(u * 8, v * 8, seed, 3, 8);
        return [C(fat), C(0.45 + bump * 0.12), C(browning(u, v))];
      };
      break;
    case 'sausage':
      fn = (u, v) => {
        const fat = hash(Math.floor(u * 50), Math.floor(v * 50), seed) > 0.8 ? 0.6 : 0.15;
        return [C(fat), C(0.5 + 0.06 * fbm(u * 20, v * 20, seed, 2, 20)), C(browning(u, v))];
      };
      break;
    case 'corn':
      fn = (u, v) => {
        const cu = (u * 16) % 1, cv = (v * 22 + (Math.floor(u * 16) % 2) * 0.5) % 1;
        const d = Math.hypot(cu - 0.5, cv - 0.5);
        const k = d < 0.42 ? 0.6 - d * 0.4 : 0.2;
        return [0, C(k), C(browning(u, v))];
      };
      break;
    case 'broccoli':
      fn = (u, v) => {
        const n = fbm(u * 30, v * 30, seed, 4, 30);
        return [0, C(0.3 + n * 0.5), C(browning(u, v))];
      };
      break;
    case 'potato':
      fn = (u, v) => {
        const n = fbm(u * 12, v * 12, seed, 4, 12);
        const eye = hash(Math.floor(u * 9), Math.floor(v * 9), seed) > 0.93 ? 0.25 : 0;
        return [C(1), C(0.42 + n * 0.2 - eye), C(browning(u, v))];
      };
      break;
    case 'mushroom':
      fn = (u, v) => [0, C(0.45 + 0.15 * fbm(u * 14, v * 14, seed, 4, 14)), C(browning(u, v))];
      break;
    default:
      fn = (u, v) => [0, C(0.5 + 0.1 * (fbm(u * 16, v * 16, seed, 3, 16) - 0.5)), C(browning(u, v))];
  }
  const t = pixelTex(S, fn, { srgb: false });
  FOOD_CACHE[kind] = t;
  return t;
}

export function foodBump(kind) {
  const key = 'bump_' + kind;
  if (FOOD_CACHE[key]) return FOOD_CACHE[key];
  const seed = [...kind].reduce((a, c) => a + c.charCodeAt(0), 0);
  let fn;
  if (kind === 'corn') fn = (u, v) => { const cu = (u * 16) % 1, cv = (v * 22 + (Math.floor(u * 16) % 2) * 0.5) % 1; const d = Math.hypot(cu - 0.5, cv - 0.5); const h = Math.max(0, 1 - d * 2.2); return [C(h), C(h), C(h)]; };
  else if (kind === 'broccoli') fn = (u, v) => { const h = fbm(u * 40, v * 40, seed, 3, 40); return [C(h), C(h), C(h)]; };
  else if (kind === 'chickenskin') fn = (u, v) => { const h = fbm(u * 60, v * 60, seed, 2, 60) * 0.6 + fbm(u * 6, v * 6, seed + 1, 3, 6) * 0.4; return [C(h), C(h), C(h)]; };
  else if (kind === 'ground') fn = (u, v) => { const h = fbm(u * 45, v * 45, seed, 3, 45); return [C(h), C(h), C(h)]; };
  else fn = (u, v) => { const h = 0.5 + 0.5 * (fbm(u * 24, v * 24, seed, 3, 24) - 0.5) + 0.3 * (fbm(u * 80, v * 8, seed + 1, 2, 80) - 0.5); return [C(h), C(h), C(h)]; };
  const t = pixelTex(256, fn, { srgb: false });
  FOOD_CACHE[key] = t;
  return t;
}
