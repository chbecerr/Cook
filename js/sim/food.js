// FoodItem: a finite-volume heat & mass transfer model of one piece of food,
// coupled with first-order / equilibrium chemical kinetics.
//
// Geometry is discretised into a graph of control volumes:
//   slab   → a 1-D chain through the thickness; both ends are surfaces (face 0 = side A, face 1 = side B)
//   cyl / sphere → radial shells from the centre; the outermost shell is split into K angular
//                  sectors, each one a separate surface face, so a sausage browns where it touches.
// Each node tracks temperature and the masses of water, fat, protein, carbohydrate and ash, plus
// chemical state (protein denaturation, collagen hydrolysis, starch gelatinisation, pectin
// softening, chlorophyll loss, pathogen log-reductions). Each face tracks a surface water film,
// a fat film and the Maillard / caramelisation / pyrolysis progress of its crust.

import {
  CP, KC, L_VAP, L_FUS, clamp, logistic, rhoVapSat, radFlux, arrhenius,
} from './physics.js';

let NEXT_ID = 1;

const SKIN = { water: 0.54, protein: 0.13, fat: 0.32, carb: 0, ash: 0.01 };
const YOLK = { water: 0.48, protein: 0.16, fat: 0.33, carb: 0.02, ash: 0.01 };
const WHITE = { water: 0.88, protein: 0.11, fat: 0.002, carb: 0.007, ash: 0.003 };

// Ambient air vapour density (≈ 22 °C, 50 % RH), kg/m³
export let RHO_V_AIR = 0.0097;

export class FoodItem {
  constructor(def, opts = {}) {
    this.id = NEXT_ID++;
    this.def = def;
    this.name = def.name;
    this.count = def.count || 1;
    this.geom = def.geom;
    this.kind = def.kind;
    this.startTemp = opts.startTemp ?? 4;
    this.target = def.target;
    this.orient = 0;               // which face/sector is currently "down"
    this.age = 0;                  // seconds since added
    this.cookTime = 0;             // seconds spent on active heat
    this.restTime = 0;             // seconds since last left heat
    this.salted = opts.salted ? -1 : null; // sim time salted (relative) or null
    this.saltAge = 0;
    this.location = null;          // the vessel holding this item
    this.history = [];
    this.histTimer = 0;
    this.events = new Set();
    this.flareTimer = 0;
    this.basteTimer = 0;
    this.stirTimer = 0;
    this.oilAbsorbed = 0;          // kg per piece (frying)
    this.smokeFlavor = 0;
    this.smokeRing = 0;            // mm
    this.saltInWater = 0;          // g/kg absorbed from brine/salted water
    this.served = false;
    this.buildGrid();
    this.initState();
    this.flux = { contact: 0, liquid: 0, air: 0, evap: 0, dripWater: 0, dripFat: 0, steam: 0, sizzle: 0, smoke: 0 };
  }

  // ------------------------------------------------------------------ geometry
  buildGrid() {
    const d = this.def;
    const nodes = []; const links = []; const faces = [];
    if (this.geom === 'slab') {
      const { t, w, d: dd } = d.dims;
      const N = d.nodes || clamp(Math.round(t / 0.0013) + 1, 7, 31);
      const dx = t / (N - 1);
      const A = w * dd;
      for (let i = 0; i < N; i++) {
        const v = A * dx * (i === 0 || i === N - 1 ? 0.5 : 1);
        nodes.push({ vol: v, pos: i * dx / t });
      }
      for (let i = 0; i < N - 1; i++) links.push([i, i + 1, A / dx]);
      const sideArea = 2 * (w + dd) * t * 0.5;
      faces.push({ node: 0, area: A, side: sideArea, dist: [] });
      faces.push({ node: N - 1, area: A, side: sideArea, dist: [] });
      this.N = N; this.thickness = t; this.surfArea = 2 * A + 2 * sideArea;
      this.volume = A * t;
      // water expelled from interior nodes drains to the nearer surface
      this.drain = nodes.map((n, i) => {
        const x = i / (N - 1);
        const w0 = (1 - x) * (1 - x) + 0.01, w1 = x * x + 0.01;
        return [[0, w0 / (w0 + w1)], [1, w1 / (w0 + w1)]];
      });
      this.depth = nodes.map((n, i) => Math.min(i, N - 1 - i) * dx);
    } else {
      const R = d.dims.r;
      const isSph = this.geom === 'sphere';
      const len = d.dims.len || 0;
      const Nr = d.nodes || clamp(Math.round(R / 0.0015) + 2, 6, 18);
      const K = d.sectors || 4;
      const dr = R / (Nr - 1);
      const shellVol = (a, b) => (isSph ? (4 / 3) * Math.PI * (b ** 3 - a ** 3) : Math.PI * (b * b - a * a) * len);
      const areaAt = (r) => (isSph ? 4 * Math.PI * r * r : 2 * Math.PI * r * len);
      for (let i = 0; i < Nr - 1; i++) {
        const a = Math.max(0, (i - 0.5) * dr), b = (i + 0.5) * dr;
        nodes.push({ vol: shellVol(a, b), pos: i * dr / R });
      }
      for (let i = 0; i < Nr - 2; i++) links.push([i, i + 1, areaAt((i + 0.5) * dr) / dr]);
      const outerVol = shellVol(R - dr / 2, R) / K;
      const inner = Nr - 2;
      const surfA = areaAt(R) / K;
      const endA = isSph ? 0 : (2 * Math.PI * R * R) / K;
      for (let k = 0; k < K; k++) {
        const idx = nodes.length;
        nodes.push({ vol: outerVol, pos: 1, sector: k });
        links.push([inner, idx, (areaAt(R - dr / 2) / K) / (0.75 * dr)]);
        faces.push({ node: idx, area: surfA, side: endA, dist: [] });
      }
      // tangential conduction between adjacent sectors
      const arc = (2 * Math.PI * (R - dr / 4)) / K;
      const tangA = isSph ? (dr / 2) * Math.PI * R * 0.5 : (dr / 2) * len;
      for (let k = 0; k < K; k++) {
        if (K === 2 && k === 1) break;
        links.push([inner + 1 + k, inner + 1 + ((k + 1) % K), tangA / arc]);
      }
      this.N = nodes.length; this.Nr = Nr; this.K = K; this.thickness = 2 * R;
      this.surfArea = areaAt(R) + endA * K;
      this.volume = isSph ? (4 / 3) * Math.PI * R ** 3 : Math.PI * R * R * len;
      this.drain = nodes.map((n) => (n.sector !== undefined ? [[n.sector, 1]] : faces.map((f, k) => [k, 1 / K])));
      this.depth = nodes.map((n) => (1 - n.pos) * R);
    }
    this.nodes = nodes; this.links = links; this.faces = faces;
    // squeezed-out juice takes time to migrate to the surface (capillary flow ~ depth²/D)
    this.drainTau = this.depth.map((z) => 45 + (z * z) / 1.5e-7);
    this.nFaces = faces.length;
    // node → face lookup
    this.faceOfNode = new Int16Array(this.N).fill(-1);
    faces.forEach((f, k) => { this.faceOfNode[f.node] = k; });
  }

  isRadial() { return this.geom !== 'slab'; }

  // composition of node i at construction
  nodeComp(i) {
    const d = this.def; const n = this.nodes[i];
    if (d.kind === 'egg') {
      if (d.fried) return n.pos > 1 - d.yolkFrac ? YOLK : WHITE;
      return n.pos < Math.cbrt(d.yolkFrac) ? YOLK : WHITE;
    }
    if (d.skin !== undefined && d.skin !== null) {
      const f = this.faceOfNode[i];
      if (d.skin === 'all' && f >= 0) return SKIN;
      if (d.skin === f) return SKIN;
    }
    return d.comp;
  }

  initState() {
    const N = this.N; const d = this.def;
    const A = () => new Float64Array(N);
    this.T = A().fill(this.startTemp);
    this.mw = A(); this.mf = A(); this.mp = A(); this.mc = A(); this.ma = A();
    this.mw0 = A(); this.mf0 = A();
    this.myos = A(); this.myo = A(); this.coll = A(); this.act = A(); this.gel = A();
    this.Tpeak = A().fill(this.startTemp);
    this.LR = A(); this.firm = A().fill(1); this.chl = A().fill(1); this.starch = A();
    this.white = A(); this.yolk = A(); this.yolkPart = new Uint8Array(N); this.render = A();
    this.hot85 = 0;
    for (let i = 0; i < N; i++) {
      const c = this.nodeComp(i);
      if (c === YOLK) this.yolkPart[i] = 1;
      const m = d.density * this.nodes[i].vol;
      this.mw[i] = m * c.water; this.mf[i] = m * c.fat; this.mp[i] = m * c.protein;
      this.mc[i] = m * c.carb; this.ma[i] = m * c.ash;
      this.mw0[i] = this.mw[i]; this.mf0[i] = this.mf[i];
    }
    if (d.kind === 'pasta') {
      // dry pasta can absorb ~1.6× its dry solids in water
      this.mwSat = A();
      for (let i = 0; i < N; i++) this.mwSat[i] = (this.mp[i] + this.mc[i] + this.mf[i] + this.ma[i]) * 1.65;
    }
    this.faceState = this.faces.map(() => ({
      film: 0, fat: 0, maillard: 0, caramel: 0, char: 0, mark: 0, smoke: 0, crisp: 0, Ts: this.startTemp, evap: 0, q: 0,
    }));
    this.mass0 = this.totalMass();
    this.water0 = this.sum(this.mw);
    this.fat0 = this.sum(this.mf);
  }

  sum(a) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; }
  totalMass() {
    let s = 0;
    for (let i = 0; i < this.N; i++) s += this.mw[i] + this.mf[i] + this.mp[i] + this.mc[i] + this.ma[i];
    return s;
  }
  pieceMass() { return this.totalMass(); }

  // ------------------------------------------------------------------ properties
  heatCap(i) {
    const T = this.T[i]; const mw = this.mw[i];
    let ice = 0, latent = 0;
    if (T < -1) { ice = 1 + 1 / T; latent = mw * L_FUS / (T * T); }
    return mw * ((1 - ice) * CP.water + ice * CP.ice) + this.mp[i] * CP.protein + this.mf[i] * CP.fat
      + this.mc[i] * CP.carb + this.ma[i] * CP.ash + latent;
  }
  conductivity(i) {
    const m = this.mw[i] + this.mp[i] + this.mf[i] + this.mc[i] + this.ma[i];
    if (m <= 0) return 0.1;
    const T = this.T[i];
    const ice = T < -1 ? 1 + 1 / T : 0;
    const xw = this.mw[i] / m;
    const kw = (1 - ice) * KC.water + ice * KC.ice;
    // dried crust contains air voids → lower conductivity
    const dry = clamp(1 - this.mw[i] / Math.max(this.mw0[i], 1e-9), 0, 1);
    const kSolid = (this.mp[i] * KC.protein + this.mf[i] * KC.fat + this.mc[i] * KC.carb + this.ma[i] * KC.ash) / m;
    return (xw * kw + (1 - xw) * kSolid) * (1 - 0.2 * dry * dry) + 0.02;
  }

  // ------------------------------------------------------------------ faces
  faceRole(k) {
    if (!this.isRadial()) return k === this.orient ? 'down' : 'up';
    const diff = (k - this.orient + this.K) % this.K;
    if (diff === 0) return 'down';
    if (this.K === 2 || diff === this.K / 2) return 'up';
    return 'side';
  }
  flip() {
    if (this.isRadial()) this.orient = (this.orient + 1) % this.K; else this.orient = 1 - this.orient;
    this.flipCount = (this.flipCount || 0) + 1;
  }

  // ------------------------------------------------------------------ simulation step
  // bcs: array (per face) of boundary condition objects created by the vessel:
  //   { Tair, hAir, Trad, radView, bgView, contactT, hContact, contactFrac,
  //     liquid: {T, h, type:'water'|'oil'|'bag'}, markT, markFrac, smoke, Tb }
  step(dt, bcs, Tb) {
    this.age += dt; this.lastDt = dt;
    const N = this.N;
    const fl = this.flux;
    fl.contact = 0; fl.liquid = 0; fl.air = 0; fl.evap = 0; fl.dripWater = 0; fl.dripFat = 0; fl.steam = 0; fl.sizzle = 0; fl.smoke = 0; fl.oilIn = 0;

    const C = this._C || (this._C = new Float64Array(N));
    const Kc = this._K || (this._K = new Float64Array(N));
    const Q = this._Q || (this._Q = new Float64Array(N));
    const G = this._G || (this._G = new Float64Array(N));

    let remaining = dt;
    let guard = 0;
    while (remaining > 1e-9 && guard++ < 4000) {
      // material properties
      for (let i = 0; i < N; i++) { C[i] = this.heatCap(i); Kc[i] = this.conductivity(i); Q[i] = 0; G[i] = 0; }
      // conduction
      for (let l = 0; l < this.links.length; l++) {
        const [a, b, g] = this.links[l];
        const k = (2 * Kc[a] * Kc[b]) / (Kc[a] + Kc[b]);
        const q = k * g * (this.T[b] - this.T[a]);
        Q[a] += q; Q[b] -= q;
        G[a] += k * g; G[b] += k * g;
      }
      // surfaces
      for (let f = 0; f < this.nFaces; f++) {
        const face = this.faces[f]; const bc = bcs[f]; const fs = this.faceState[f];
        const i = face.node; const Ts = this.T[i];
        let q = 0, g = 0, qc = 0, ql = 0; fs.qa = 0;
        const A = face.area, As = face.side;
        if (bc.liquid) {
          const L = bc.liquid;
          ql = L.h * (A + As) * (L.T - Ts);
          q += ql; g += L.h * (A + As);
        } else {
          const cf = bc.contactFrac || 0;
          if (cf > 0) {
            qc = bc.hContact * A * cf * (bc.contactT - Ts);
            q += qc; g += bc.hContact * A * cf;
          }
          if (bc.markFrac) {
            const qm = bc.hMark * A * bc.markFrac * (bc.markT - Ts);
            qc += qm; q += qm; g += bc.hMark * A * bc.markFrac;
          }
          const Ae = A * (1 - cf - (bc.markFrac || 0)) + As;
          const qa = bc.hAir * Ae * (bc.Tair - Ts);
          let qr = 0;
          if (bc.radView > 0) qr += Ae * radFlux(bc.Trad, Ts, bc.radView);
          if (bc.radView2 > 0) qr += A * (1 - cf) * radFlux(bc.Trad2, Ts, bc.radView2);
          qr += Ae * radFlux(bc.Tbg ?? bc.Tair, Ts, bc.bgView ?? 0.75);
          const Tk = Ts + 273.15;
          g += bc.hAir * Ae + 4 * 5.67e-8 * Tk * Tk * Tk * Ae * ((bc.radView || 0) + (bc.radView2 || 0) + (bc.bgView ?? 0.75));
          if (bc.basteH) { const qb = bc.basteH * A * (bc.basteT - Ts); q += qb; g += bc.basteH * A; }
          q += qa + qr;
          fs.qa = qa + qr;
          // evaporative cooling below the boiling point (above it the boiling clamp handles it)
          if (!bc.noEvap && Ts < Tb) {
            const hm = bc.hAir / 1150;
            const drive = Math.max(0, rhoVapSat(Ts) - (bc.rhoV ?? RHO_V_AIR));
            let aw = 1;
            if (fs.film < 1e-7) {
              const xw = this.mw[i] / Math.max(1e-12, this.mw[i] + this.mp[i] + this.mf[i] + this.mc[i] + this.ma[i]);
              aw = clamp(xw / 0.45, 0, 1) ** 1.5;
            }
            const rate = hm * (Ae + A * cf * 0.3) * drive * aw; // kg/s
            const dm = Math.min(rate * remaining, fs.film + this.mw[i] * 0.5);
            fs._evapPending = dm;
            q -= (dm / Math.max(remaining, 1e-9)) * L_VAP;
          } else fs._evapPending = 0;
        }
        fs.q = q; fs.qc = qc; fs.ql = ql;
        Q[i] += q; G[i] += g;
      }
      // stable sub-step
      let hmax = 1e9;
      for (let i = 0; i < N; i++) { const lim = C[i] / Math.max(G[i], 1e-9); if (lim < hmax) hmax = lim; }
      const h = Math.min(remaining, Math.max(0.0005, 0.45 * hmax));
      // integrate
      for (let i = 0; i < N; i++) this.T[i] += (h * Q[i]) / C[i];
      // book-keeping of exchanged heat, evaporation
      for (let f = 0; f < this.nFaces; f++) {
        const fs = this.faceState[f]; const i = this.faces[f].node;
        fl.contact += fs.qc * h; fl.liquid += fs.ql * h; fl.air += fs.qa * h;
        if (fs._evapPending > 0) {
          let dm = fs._evapPending * (h / remaining);
          const fromFilm = Math.min(fs.film, dm); fs.film -= fromFilm; dm -= fromFilm;
          const fromNode = Math.min(this.mw[i], dm); this.mw[i] -= fromNode;
          fl.evap += fromFilm + fromNode;
        }
      }
      // boiling clamp: liquid water cannot exceed the local boiling point; excess energy boils it off.
      for (let i = 0; i < N; i++) {
        if (this.T[i] <= Tb) continue;
        const f = this.faceOfNode[i];
        const film = f >= 0 ? this.faceState[f].film : 0;
        const avail = this.mw[i] + film;
        if (avail <= 1e-12) continue;
        const excess = (this.T[i] - Tb) * C[i];
        const m = Math.min(excess / L_VAP, avail);
        let rem = m;
        if (f >= 0) {
          const fs = this.faceState[f];
          const a = Math.min(fs.film, rem); fs.film -= a; rem -= a;
          fl.sizzle += m;
        }
        this.mw[i] -= rem;
        this.T[i] -= (m * L_VAP) / C[i];
        fl.evap += m; fl.steam += m;
      }
      remaining -= h;
    }
    if (this.basteTimer > 0) this.basteTimer -= dt;
    if (this.flareTimer > 0) this.flareTimer -= dt;
    this.chemistry(dt, bcs, Tb);
    this.recordHistory(dt);
  }

  // ------------------------------------------------------------------ chemistry
  chemistry(dt, bcs, Tb) {
    const d = this.def; const N = this.N; const fl = this.flux;
    const kind = d.kind;
    const sp = d.species;
    const isFish = sp === 'fish' || sp === 'shellfish';
    const relax = (cur, eq, k) => (eq > cur ? cur + (eq - cur) * (1 - Math.exp(-k * dt)) : cur);
    // surfaces first: judge wetness from the film left after this step's evaporation
    for (let f = 0; f < this.nFaces; f++) this.surfaceChem(f, dt, bcs[f], Tb);

    for (let i = 0; i < N; i++) {
      const T = this.T[i];
      if (T > this.Tpeak[i]) this.Tpeak[i] = T;
      if (kind === 'meat') {
        const kd = 1 / 25;
        this.myos[i] = relax(this.myos[i], logistic(T, isFish ? 40 : 50, 2.5), kd);
        const cTm = sp === 'beef' ? 62 : sp === 'pork' ? 60 : sp === 'poultry' ? 62 : sp === 'fish' ? 50 : 54;
        const cW = sp === 'beef' ? 4.5 : 3.2;
        this.myo[i] = relax(this.myo[i], logistic(T, cTm, cW), kd);
        this.coll[i] = relax(this.coll[i], logistic(T, isFish ? 45 : 62, 2.5), kd);
        this.act[i] = relax(this.act[i], logistic(T, isFish ? 60 : 71, 2.6), kd);
        // collagen → gelatin hydrolysis (slow; drives brisket / stock / short-rib tenderness)
        if (T > 55 && d.collagen) {
          const kg = Math.exp((T - 70) / 8) / (14 * 3600);
          this.gel[i] += (1 - this.gel[i]) * (1 - Math.exp(-kg * dt));
        }
        // water holding capacity drops as proteins contract
        const sq = (isFish ? 0.7 : 1) * (0.04 * this.myos[i] + 0.09 * this.coll[i] + 0.14 * this.act[i]);
        const gelHold = 0.06 * this.gel[i] * Math.min(1, d.collagen || 0);
        const eq = this.mw0[i] * clamp(1 - sq + gelHold, 0.3, 1);
        if (this.mw[i] > eq && T > 35) this.expel(i, (this.mw[i] - eq) * (1 - Math.exp(-dt / this.drainTau[i])));
        // fat rendering
        if (T > 45 && this.mf[i] > this.mf0[i] * 0.25) {
          const kr = Math.exp((T - 75) / 12) / 900;
          const dm = (this.mf[i] - this.mf0[i] * 0.25) * (1 - Math.exp(-kr * dt));
          this.mf[i] -= dm; this.renderFat(i, dm);
        }
      } else if (kind === 'egg') {
        const kd = 1 / 40;
        if (this.yolkPart[i]) {
          this.yolk[i] = relax(this.yolk[i], 0.55 * logistic(T, 65, 1.2) + 0.45 * logistic(T, 70, 1.8), kd);
        } else {
          this.white[i] = relax(this.white[i], 0.55 * logistic(T, 62.5, 1.3) + 0.2 * logistic(T, 70, 2) + 0.25 * logistic(T, 80, 2), kd);
        }
        this.myo[i] = this.yolkPart[i] ? this.yolk[i] : this.white[i];
        if (T > 70) {
          const eq = this.mw0[i] * (1 - 0.08 * logistic(T, 85, 4));
          if (this.mw[i] > eq) this.expel(i, (this.mw[i] - eq) * (1 - Math.exp(-dt / 60)));
        }
      } else if (kind === 'veg' || kind === 'pasta') {
        if (T > 50 && d.tau100) {
          const k = (1 / d.tau100) * Math.pow(10, (T - 100) / d.z);
          this.firm[i] *= Math.exp(-k * dt);
        }
        if (d.chloro && T > 50) {
          // brief blanch brightens (air expelled); chlorophyll → pheophytin turns olive
          const k = (1 / d.chloro) * Math.pow(10, (T - 100) / 35);
          this.chl[i] *= Math.exp(-k * dt);
        }
        if (kind === 'veg' && d.release) {
          const eq = this.mw0[i] * (1 - d.release * (1 - this.firm[i]));
          if (this.mw[i] > eq) this.expel(i, (this.mw[i] - eq) * (1 - Math.exp(-dt / 90)));
        }
      }
      // starch gelatinisation — needs water
      if (d.starch && T > 55) {
        const m = this.mw[i] + this.mp[i] + this.mf[i] + this.mc[i] + this.ma[i];
        const xw = this.mw[i] / m;
        const wet = clamp((xw - 0.25) / 0.25, 0, 1);
        const k = Math.exp((T - 72) / 4.5) / 120;
        this.starch[i] += (1 - this.starch[i]) * (1 - Math.exp(-Math.min(k, 0.2) * wet * dt));
        if (kind === 'pasta') this.firm[i] = 1 - this.starch[i] * 0.7 - 0.3 * clamp(this.mw[i] / this.mwSat[i], 0, 1);
      }
      // pathogen inactivation (log10 reductions)
      if (d.patho && T > 48) {
        const D = d.patho.D60 * Math.pow(10, (60 - T) / d.patho.z);
        this.LR[i] = Math.min(this.LR[i] + dt / D, 20);
      }
      // overcooked-yolk green ring (ferrous sulfide) — time above ~80 °C at the yolk boundary
      if (kind === 'egg' && this.yolkPart[i] && T > 80) this.hot85 += dt / N;
    }

    // pasta / noodles: water uptake by diffusion when submerged
    if (kind === 'pasta') this.hydrate(dt, bcs);
    else if (kind === 'meat' || kind === 'veg') this.moistureMigration(dt);


    // salting: osmotic draw then reabsorption (dry-brine)
    if (this.salted !== null) {
      this.saltAge += dt;
      for (let f = 0; f < this.nFaces; f++) {
        const i = this.faces[f].node; const fs = this.faceState[f];
        if (this.saltAge < 40 * 60 && this.T[i] < 50) {
          const draw = this.mw[i] * 0.00002 * dt * Math.exp(-this.saltAge / 900);
          this.mw[i] -= draw; fs.film += draw;
        } else if (this.T[i] < 50 && fs.film > 0) {
          const back = fs.film * (1 - Math.exp(-dt / 600)); fs.film -= back; this.mw[i] += back;
        }
      }
    }
    // film overflow → drips
    for (let f = 0; f < this.nFaces; f++) {
      const fs = this.faceState[f]; const A = this.faces[f].area + this.faces[f].side;
      const capW = 0.12 * A, capF = 0.08 * A;
      if (fs.film > capW) { fl.dripWater += fs.film - capW; fs.film = capW; }
      if (fs.fat > capF) { fl.dripFat += fs.fat - capF; fs.fat = capF; }
    }
  }

  expel(i, dm) {
    if (dm <= 0) return;
    this.mw[i] -= dm;
    if (this.location && this.location.type === 'bath') { this.bagJuice = (this.bagJuice || 0) + dm; return; }
    for (const [f, w] of this.drain[i]) this.faceState[f].film += dm * w;
  }
  renderFat(i, dm) {
    for (const [f, w] of this.drain[i]) this.faceState[f].fat += dm * w;
  }

  // moisture migrates from wet interior toward drying surfaces (capillary flow + diffusion)
  moistureMigration(dt) {
    const N = this.N; const dW = this._dW || (this._dW = new Float64Array(N));
    dW.fill(0);
    for (const [a, b, g] of this.links) {
      const T = 0.5 * (this.T[a] + this.T[b]);
      const D = 1.2e-9 * Math.exp((T - 60) / 40);
      const ca = this.mw[a] / this.nodes[a].vol, cb = this.mw[b] / this.nodes[b].vol;
      // only flow toward relatively drier nodes (relative to their own capacity)
      const ra = this.mw[a] / Math.max(this.mw0[a], 1e-12), rb = this.mw[b] / Math.max(this.mw0[b], 1e-12);
      const flow = D * g * (cb - ca) * dt * (Math.abs(rb - ra) > 0.02 ? 1 : 0.2);
      dW[a] += flow; dW[b] -= flow;
    }
    for (let i = 0; i < N; i++) this.mw[i] = Math.max(0, this.mw[i] + dW[i]);
  }

  hydrate(dt, bcs) {
    const submerged = bcs.every((b) => b.liquid && b.liquid.type === 'water');
    const N = this.N;
    const D0 = 6.5e-10;
    for (let s = 0; s < 4; s++) {
      const h = dt / 4;
      const dW = this._dW || (this._dW = new Float64Array(N));
      dW.fill(0);
      for (const [a, b, g] of this.links) {
        const T = 0.5 * (this.T[a] + this.T[b]);
        const D = D0 * Math.exp((T - 100) / 18);
        const ca = this.mw[a] / this.nodes[a].vol, cb = this.mw[b] / this.nodes[b].vol;
        const flow = D * g * (cb - ca) * h;
        dW[a] += flow; dW[b] -= flow;
      }
      for (let i = 0; i < N; i++) this.mw[i] = clamp(this.mw[i] + dW[i], 0, this.mwSat[i]);
      if (submerged) {
        for (const f of this.faces) {
          const i = f.node; const T = this.T[i];
          const k = 0.025 * Math.exp((T - 100) / 18);
          const add = (this.mwSat[i] - this.mw[i]) * (1 - Math.exp(-k * h));
          this.mw[i] += add; this.flux.waterUptake = (this.flux.waterUptake || 0) + add;
        }
      }
    }
  }

  surfaceChem(f, dt, bc, Tb) {
    const d = this.def; const fs = this.faceState[f]; const i = this.faces[f].node;
    const Ts = this.T[i]; fs.Ts = Ts;
    const m = this.mw[i] + this.mp[i] + this.mf[i] + this.mc[i] + this.ma[i];
    const xw = this.mw[i] / Math.max(m, 1e-12);
    const x0 = this.mw0[i] / Math.max(1e-12, this.mw0[i] + this.mp[i] + this.mf0[i] + this.mc[i] + this.ma[i]);
    const filmPerA = fs.film / (this.faces[f].area + this.faces[f].side);
    const wet = (filmPerA > 0.003 && Ts < Tb + 3) || (bc.liquid && bc.liquid.type !== 'oil');
    const dryness = clamp(1 - xw / Math.max(x0, 0.05), 0, 1);
    fs.crisp = dryness;
    const wetFactor = wet ? 0.25 : 0.4 + 0.6 * clamp(dryness * 2, 0, 1);
    // Maillard reaction (amino acids + reducing sugars), Ea ≈ 80 kJ/mol
    if (Ts > 90) {
      const k = (d.maillard || 1) * arrhenius(Math.min(Ts, 240), 1 / 550, 150, 80000) * wetFactor;
      fs.maillard += k * dt;
      // caramelisation of sugars, Ea ≈ 110 kJ/mol, onset ~110–160 °C
      if (d.sugar > 0.05 && Ts > 105) fs.caramel += d.sugar * (d.caramel || 1) * arrhenius(Math.min(Ts, 230), 1 / 160, 160, 110000) * wetFactor * dt * 2;
    }
    // pyrolysis / charring, Ea ≈ 150 kJ/mol
    if (Ts > 165 && !wet) {
      fs.char += arrhenius(Math.min(Ts, 300), 1 / 5000, 210, 150000) * dt;
      if (Ts > 220) this.flux.smoke += (Ts - 220) * 0.002;
    }
    // grill-bar marks: local quasi-steady temperature where a hot bar touches
    if (bc.markFrac && !wet) {
      const kLoc = 0.35 / 0.0008;
      const Tm = Math.min((bc.hMark * bc.markT + kLoc * Ts) / (bc.hMark + kLoc), 260);
      const TmEff = wet ? Math.min(Tm, Tb + 5) : Tm;
      fs.mark += (d.maillard || 1) * arrhenius(TmEff, 1 / 400, 150, 80000) * dt;
      if (TmEff > 200) fs.mark += arrhenius(TmEff, 1 / 5000, 210, 150000) * dt * 3;
    } else if (bc.markFrac) {
      fs.mark += 0.2 * arrhenius(Math.min(Ts + 30, Tb + 15), 1 / 600, 150, 80000) * dt;
    }
    // flare-ups: flames lick the surface
    if (this.flareTimer > 0 && this.faceRole(f) === 'down') {
      fs.char += dt * 0.004; this.flux.smoke += 0.5;
    }
    // smoke absorption — sticks best to cool, moist surfaces; smoke ring until surface ~60 °C
    if (bc.smoke > 0) {
      const stick = (wet ? 1 : 0.4) * (Ts < 80 ? 1 : 0.35);
      fs.smoke += bc.smoke * stick * dt / 1800;
      if (Ts < 62 && d.kind === 'meat') this.smokeRing = Math.min(12, this.smokeRing + bc.smoke * dt / 900);
    }
    // fat film on a hot surface sizzles; oil absorption when frying
    if (bc.liquid && bc.liquid.type === 'oil') {
      const absorb = dryness * 0.00002 * (this.faces[f].area) * dt * (bc.liquid.T < 160 ? 2 : 1);
      this.oilAbsorbed += absorb;
    }
  }

  recordHistory(dt) {
    this.histTimer += dt;
    const every = this.history.length > 900 ? 20 : this.history.length > 300 ? 5 : 1;
    if (this.histTimer >= every) {
      this.histTimer = 0;
      const fs = this.faceState;
      this.history.push({ t: this.age, core: this.coreTemp(), s0: this.T[this.faces[0].node], s1: this.T[this.faces[this.nFaces > 2 ? Math.floor(this.nFaces / 2) : 1].node], env: this.envTemp ?? null });
      if (this.history.length > 1500) {
        // decimate older half
        const keep = []; for (let k = 0; k < this.history.length; k++) if (k % 2 === 0 || k > 1000) keep.push(this.history[k]);
        this.history = keep;
      }
    }
  }

  // ------------------------------------------------------------------ queries
  coreIndex() {
    if (this.isRadial()) return 0;
    // the least-cooked interior point: lowest peak temperature (then lowest current temperature)
    let best = 1, bp = Infinity, bt = Infinity;
    for (let i = 1; i < this.N - 1; i++) {
      const p = this.Tpeak[i], t = this.T[i];
      if (p < bp - 0.05 || (Math.abs(p - bp) <= 0.05 && t < bt)) { bp = p; bt = t; best = i; }
    }
    return best;
  }
  coreTemp() { return this.T[this.coreIndex()]; }
  minTemp() { let m = Infinity; for (let i = 0; i < this.N; i++) m = Math.min(m, this.T[i]); return m; }
  maxTemp() { let m = -Infinity; for (let i = 0; i < this.N; i++) m = Math.max(m, this.T[i]); return m; }
  surfaceTemps() { return this.faces.map((f) => this.T[f.node]); }
  avg(arr, filter) {
    let s = 0, w = 0;
    for (let i = 0; i < this.N; i++) { if (filter && !filter(i)) continue; s += arr[i] * this.nodes[i].vol; w += this.nodes[i].vol; }
    return w ? s / w : 0;
  }
  // temperature at a fractional depth (0 = face A / surface, 0.5 = centre)
  tempAtDepth(x) {
    if (!this.isRadial()) {
      const p = clamp(x, 0, 1) * (this.N - 1); const a = Math.floor(p), b = Math.min(this.N - 1, a + 1);
      return this.T[a] + (this.T[b] - this.T[a]) * (p - a);
    }
    const r = clamp(1 - 2 * x, 0, 1) * (this.Nr - 1);
    const a = Math.floor(r);
    if (a >= this.Nr - 2) {
      const sAvg = this.faces.reduce((s, f) => s + this.T[f.node], 0) / this.nFaces;
      const t0 = this.T[this.Nr - 2];
      return t0 + (sAvg - t0) * clamp(r - (this.Nr - 2), 0, 1);
    }
    return this.T[a] + (this.T[a + 1] - this.T[a]) * (r - a);
  }

  safety() {
    const p = this.def.patho;
    if (!p) return null;
    let min = Infinity;
    if (p.mode === 'surface') { for (const f of this.faces) min = Math.min(min, this.LR[f.node]); }
    else for (let i = 0; i < this.N; i++) min = Math.min(min, this.LR[i]);
    return { logs: min, target: p.target, safe: min >= p.target, bug: p.bug };
  }
  waterRetained() { return this.sum(this.mw) / this.water0; }
  weightLoss() { return 1 - this.totalMass() / this.mass0; }
  fatRendered() { return this.fat0 > 0 ? 1 - this.sum(this.mf) / this.fat0 : 0; }
  gelatinised() { return this.avg(this.gel); }
  firmness() { return this.avg(this.firm); }
  crustDepth() {
    // mm of dried crust (avg over faces)
    let tot = 0;
    for (const f of this.faces) {
      const i0 = f.node;
      const x = this.mw[i0] / Math.max(this.mw0[i0], 1e-12);
      tot += (1 - clamp(x, 0, 1));
    }
    const cell = this.isRadial() ? this.def.dims.r / (this.Nr - 1) * 0.5 : this.thickness / (this.N - 1) * 0.5;
    return (tot / this.nFaces) * cell * 1000 * 1.6;
  }
  isOnHeat() { return this.location && this.location.isHot && this.location.isHot(); }
}
