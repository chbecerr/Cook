// Cookware and appliances. Each vessel is a lumped thermal model that supplies boundary
// conditions to the food items it holds and absorbs the heat / moisture they exchange.

import { FATS } from './foods.js';
import { clamp, rhoVapSat, radFlux, L_VAP, logistic } from './physics.js';

const AIR = (world, extra = {}) => ({ Tair: world.ambient, hAir: 8, radView: 0, bgView: 0.8, Tbg: world.ambient, ...extra });

export function footprint(item) {
  const d = item.def.dims;
  if (item.geom === 'slab') return d.w * d.d;
  if (item.geom === 'cyl') return 2 * d.r * d.len;
  return Math.PI * d.r * d.r * 1.2;
}

class Vessel {
  constructor(type, name) {
    this.type = type; this.name = name; this.items = []; this.uid = Vessel.nextId++;
  }
  add(item) {
    if (item.location) item.location.remove(item);
    this.items.push(item); item.location = this;
    item.restTime = 0;
  }
  remove(item) {
    const i = this.items.indexOf(item);
    if (i >= 0) this.items.splice(i, 1);
    if (item.location === this) item.location = null;
  }
  accepts() { return true; }
  isHot() { return false; }
  stepItems(dt, world, bcFn) {
    for (const it of this.items) {
      const bcs = [];
      for (let f = 0; f < it.nFaces; f++) {
        const bc = bcFn(it, f, it.faceRole(f));
        if (it.wrapped && !bc.liquid) {
          // foil wrap ("Texas crutch"): traps steam, reflects radiant heat
          bc.noEvap = true; bc.radView = (bc.radView || 0) * 0.15; bc.radView2 = (bc.radView2 || 0) * 0.15;
          bc.bgView = 0.12; bc.hAir = (bc.hAir || 8) * 0.8; bc.markFrac = 0; bc.contactFrac = (bc.contactFrac || 0) * 0.6;
        }
        bcs.push(bc);
      }
      it.envTemp = this.envTemp();
      it.step(dt, bcs, world.Tb);
      if (this.isHot()) { it.cookTime += dt; it.restTime = 0; } else it.restTime += dt;
    }
  }
  envTemp() { return null; }
}
Vessel.nextId = 1;

// ----------------------------------------------------------------------------- Burner
export class Burner {
  constructor(index, name) {
    this.index = index; this.name = name;
    this.knob = 0;             // 0..10
    this.maxW = index === 0 ? 4500 : index === 3 ? 1600 : 3200;
    this.eff = 0.48;           // fraction of gas energy that reaches the pot
    this.vessel = null;
    this.flame = 0;            // visual 0..1
  }
  power() {
    if (this.knob <= 0) return 0;
    const eff = this.vessel && this.vessel.type === 'pot' ? this.eff : this.eff * 0.85;
    return this.maxW * (0.08 + 0.92 * (this.knob / 10) ** 1.6) * eff;
  }
  step(dt, world) {
    this.flame += ((this.knob / 10) - this.flame) * Math.min(1, dt * 4);
    if (this.vessel) this.vessel.step(dt, world, this.power());
  }
}

// ----------------------------------------------------------------------------- Skillet
export const PAN_TYPES = {
  castiron:  { name: 'Cast-iron skillet', mass: 2.6, c: 460, emis: 0.85, dia: 0.26, h: 380, maxSafe: 400, color: 0x232323 },
  stainless: { name: 'Stainless tri-ply skillet', mass: 1.3, c: 520, emis: 0.22, dia: 0.26, h: 360, maxSafe: 500, color: 0xb9bcc0 },
  nonstick:  { name: 'Non-stick skillet', mass: 0.9, c: 900, emis: 0.5, dia: 0.25, h: 340, maxSafe: 260, color: 0x2b2b2e },
  carbon:    { name: 'Carbon-steel wok', mass: 1.6, c: 470, emis: 0.8, dia: 0.30, h: 360, maxSafe: 450, color: 0x2a2622 },
};

export class Pan extends Vessel {
  constructor(kind = 'castiron', world) {
    const p = PAN_TYPES[kind];
    super('pan', p.name);
    this.kind = kind; this.p = p;
    this.T = world ? world.ambient : 21;
    this.area = Math.PI * (p.dia / 2 - 0.025) ** 2;
    this.fat = 'none'; this.fatMass = 0;     // kg
    this.poolWater = 0; this.poolFat = 0;
    this.butterBrown = 0; this.butterWater = 0;
    this.oilDegrade = 0; this.smoke = 0; this.steam = 0; this.sizzle = 0;
    this.lid = false; this.fond = 0;
  }
  isHot() { return this.T > 55; }
  envTemp() { return this.T; }
  addFat(kind, grams) {
    if (this.fat !== kind && this.fatMass > 0.002) this.fat = kind === 'butter' || this.fat === 'butter' ? kind : this.fat;
    else this.fat = kind;
    this.fatMass += grams / 1000;
    if (kind === 'butter') this.butterWater += (grams / 1000) * 0.16;
    this.T -= (grams / 1000) * 2000 * (this.T - 20) / (this.p.mass * this.p.c);
  }
  crowding() {
    let fp = 0; for (const it of this.items) fp += footprint(it) * it.count;
    return fp / this.area;
  }
  step(dt, world, Qin) {
    const p = this.p;
    const crowd = this.crowding();
    const crowdFactor = crowd > 1 ? 1 / crowd : 1;
    const fat = FATS[this.fat] || FATS.none;
    const oiled = this.fatMass + this.poolFat > 0.003;
    const hc = p.h * (oiled ? fat.hBoost : 1);
    const Tair = world.ambient + (this.lid ? 0.55 : 0.18) * Math.max(0, this.T - world.ambient);
    const rhoV = this.lid ? 0.35 : (crowd > 0.8 ? 0.02 + 0.05 * (crowd - 0.8) : world.rhoV);
    this.stepItems(dt, world, (it, f, role) => {
      const bc = { Tair, hAir: this.lid ? 14 : 9, bgView: 0.8, Tbg: Tair, rhoV };
      if (role === 'down') {
        let cf = it.geom === 'slab' ? (oiled ? 0.93 : 0.78) : it.geom === 'cyl' ? 0.45 : 0.25;
        if (it.def.mesh === 'chop') cf *= 0.85;
        if (it.count > 6) {
          // a pile: only the pieces touching the metal get contact; stirring spreads it around
          cf *= crowdFactor;
        }
        bc.contactFrac = cf; bc.contactT = this.T; bc.hContact = hc;
      } else if (role === 'side') {
        bc.radView = 0.2 * p.emis; bc.Trad = this.T;
        bc.contactFrac = it.geom === 'cyl' ? 0.04 : 0; bc.contactT = this.T; bc.hContact = hc;
      } else {
        if (it.basteTimer > 0 && this.fatMass > 0.01) { bc.basteH = 220; bc.basteT = this.T - 15; }
        if (this.lid) { bc.radView = 0.15; bc.Trad = Tair + 20; }
      }
      return bc;
    });
    // energy exchanged with food
    let qFood = 0, evap = 0, steam = 0, sizzle = 0, smoke = 0;
    for (const it of this.items) {
      const fl = it.flux;
      qFood += fl.contact * it.count;
      evap += fl.evap * it.count; steam += fl.steam * it.count; sizzle += fl.sizzle * it.count;
      this.poolWater += fl.dripWater * it.count;
      this.poolFat += fl.dripFat * it.count;
      smoke += fl.smoke * it.count;
      // fond: browned proteins sticking to the pan
      if (it.kind === 'meat' && this.T > 140) this.fond += dt * 1e-4 * it.count;
    }
    // losses: natural convection + radiation from exposed metal
    const Aexp = this.area * 3.0;
    const loss = 11 * Aexp * (this.T - world.ambient) + radFlux(this.T, world.ambient, p.emis) * Aexp;
    let dE = (Qin - loss) * dt - qFood;
    const C = p.mass * p.c + this.fatMass * 2000 + this.poolWater * 4180;
    this.T += dE / C;
    // puddles of juice boil off (keeps a crowded pan from browning)
    const water = this.poolWater + this.butterWater;
    if (water > 0 && this.T > world.Tb) {
      const Apool = Math.min(this.area, water / 0.0008 * 0.001 + 0.002);
      const qb = 2800 * Apool * (this.T - world.Tb);
      let m = Math.min(water, (qb * dt) / L_VAP);
      m = Math.min(m, ((this.T - world.Tb) * C) / L_VAP);
      this.T -= (m * L_VAP) / C;
      const fromPool = Math.min(this.poolWater, m); this.poolWater -= fromPool;
      this.butterWater = Math.max(0, this.butterWater - (m - fromPool));
      steam += m; sizzle += m * 0.6;
    } else if (water > 0 && this.T > 40) {
      const m = Math.min(this.poolWater, 0.0004 * this.area * (rhoVapSat(this.T) - world.rhoV) * dt * 30);
      this.poolWater -= Math.max(0, m);
    }
    // rendered fat joins the cooking fat
    if (this.poolFat > 0) { this.fatMass += this.poolFat; if (this.fat === 'none') this.fat = 'canola'; this.poolFat = 0; }
    // fats: butter browning, smoke point, degradation
    if (this.fatMass > 0.001) {
      if (this.fat === 'butter' && this.T > 120 && this.butterWater < 0.0005) {
        this.butterBrown += Math.exp((this.T - 150) / 15) * dt / 90;
      }
      if (this.T > fat.smoke) {
        const r = (this.T - fat.smoke) / 20;
        smoke += r * 2 * Math.min(1, this.fatMass / 0.01);
        this.oilDegrade += r * dt / 300;
        this.fatMass -= Math.min(this.fatMass, r * 2e-6 * dt);
      }
    }
    if (this.T > 300 && this.fond > 0) smoke += (this.T - 300) / 30;
    if (this.kind === 'nonstick' && this.T > 260) {
      world.notify(`pan-ptfe-${this.uid}`, '⚠️ Non-stick pan above 260 °C — the PTFE coating starts to degrade and give off fumes.', 'warn');
    }
    this.steam = steam / dt; this.sizzle = sizzle / dt; this.smoke = smoke; this.evap = evap / dt;
    if (this.fat === 'butter' && this.butterBrown > 0.6 && this.butterBrown < 2) world.notify(`brownbutter-${this.uid}`, '🧈 The butter is browning — nutty beurre noisette.', 'info');
    if (this.fat === 'butter' && this.butterBrown > 2.5) world.notify(`burntbutter-${this.uid}`, '🔥 The butter solids are burning (beurre noir → acrid).', 'warn');
    if (this.T > fat.smoke + 10 && this.fatMass > 0.003) world.notify(`smoke-${this.uid}-${this.fat}`, `💨 ${fat.name} is past its smoke point (${fat.smoke} °C) and smoking.`, 'warn');
  }
  info() {
    return { T: this.T, fat: this.fat, fatMass: this.fatMass, pool: this.poolWater, crowd: this.crowding(), butterBrown: this.butterBrown };
  }
}

// ----------------------------------------------------------------------------- Pot
export const POT_TYPES = {
  saucepan: { name: 'Saucepan (2.5 L)', mass: 1.3, c: 500, dia: 0.18, cap: 2.5, height: 0.1 },
  stockpot: { name: 'Stockpot (8 L)', mass: 2.8, c: 500, dia: 0.26, cap: 8, height: 0.18 },
  fryer:    { name: 'Deep-fry pot (oil)', mass: 3.0, c: 460, dia: 0.22, cap: 4, height: 0.14, oil: true },
};

export class Pot extends Vessel {
  constructor(kind = 'saucepan', world) {
    const p = POT_TYPES[kind];
    super('pot', p.name);
    this.kind = kind; this.p = p;
    this.liquid = p.oil ? 'oil' : 'water';
    this.mL = p.oil ? 2.5 * 0.92 : Math.min(p.cap * 0.7, kind === 'stockpot' ? 5 : 1.8); // kg
    this.T = p.oil ? 21 : 15;
    this.salt = 0; this.lid = false;
    this.area = Math.PI * (p.dia / 2) ** 2;
    this.vigor = 0; this.steam = 0; this.smoke = 0; this.scorch = 0;
    this.soup = { flavor: 0, gelatin: 0, fat: 0, emulsified: 0, starch: 0, color: [0, 0, 0], colorW: 0, browned: 0 };
    this.oilDegrade = 0;
  }
  isHot() { return this.T > 60; }
  envTemp() { return this.T; }
  boilPoint(world) {
    if (this.liquid === 'oil') return 999;
    const molal = this.mL > 0.01 ? (this.salt / 0.05844) / this.mL : 0;
    return world.Tb + 0.512 * 2 * molal;
  }
  addWater(kg, T = 15) {
    if (this.liquid === 'oil') return;
    const C1 = this.mL * 4180, C2 = kg * 4180;
    this.T = (this.T * (C1 + this.p.mass * this.p.c) + T * C2) / (C1 + C2 + this.p.mass * this.p.c);
    this.mL += kg;
  }
  step(dt, world, Qin) {
    const p = this.p; const Tb = this.boilPoint(world);
    const isOil = this.liquid === 'oil';
    const dry = this.mL < 0.04;
    const cpL = isOil ? 2000 : 4180;
    const vigorN = clamp(this.vigor / 1500, 0, 1);
    this.stepItems(dt, world, (it, f, role) => {
      if (dry) {
        if (role === 'down') return { Tair: this.T, hAir: 10, contactFrac: 0.7, contactT: this.T, hContact: 300, bgView: 0.8, Tbg: world.ambient };
        return AIR(world, { Tair: (this.T + world.ambient) / 2 });
      }
      // pieces float/submerge — fully in liquid
      if (isOil) return { liquid: { T: this.T, h: 280 + 260 * clamp(it.flux.sizzle * 4000 / Math.max(it.pieceMass(), 1e-6), 0, 1), type: 'oil' } };
      return { liquid: { T: this.T, h: 350 + 1400 * vigorN, type: 'water' } };
    });
    let qFood = 0, steamFood = 0;
    for (const it of this.items) {
      qFood += (it.flux.liquid + it.flux.contact) * it.count;
      steamFood += it.flux.steam * it.count;
      if (!isOil) {
        // water lost by food or absorbed by pasta
        this.mL += (it.flux.dripWater + it.flux.evap * 0) * it.count;
        if (it.flux.waterUptake) { this.mL -= it.flux.waterUptake * it.count; it.flux.waterUptake = 0; }
        this.soup.fat += it.flux.dripFat * it.count;
        this.extract(it, dt);
      } else {
        // steam from frying leaves, fried food takes oil
        if (it.oilAbsorbed > (it._oilBooked || 0)) { this.mL -= (it.oilAbsorbed - (it._oilBooked || 0)) * it.count; it._oilBooked = it.oilAbsorbed; }
        it.faceState.forEach((fs) => { fs.film = 0; });
      }
    }
    this.mL = Math.max(0, this.mL);
    const C = this.mL * cpL + p.mass * p.c;
    // losses
    const Awall = Math.PI * p.dia * p.height;
    let loss = 10 * Awall * (this.T - world.ambient) + radFlux(this.T, world.ambient, 0.3) * Awall;
    loss += (this.lid ? 3 : 9) * this.area * (this.T - world.ambient);
    let evapMass = 0;
    if (!isOil && !dry && this.T < Tb) {
      const m = 0.0062 * this.area * Math.max(0, rhoVapSat(this.T) - world.rhoV) * (this.lid ? 0.08 : 1);
      evapMass += m * dt; loss += m * L_VAP;
    }
    this.T += ((Qin - loss) * dt - qFood) / C;
    // boiling
    this.vigor *= Math.exp(-dt / 3);
    if (!isOil && !dry && this.T > Tb) {
      const excess = (this.T - Tb) * C;
      this.T = Tb;
      this.vigor = 0.7 * this.vigor + 0.3 * (excess / dt);
      const m = excess / L_VAP * (this.lid ? 0.18 : 1);
      evapMass += m;
    }
    this.mL = Math.max(0, this.mL - evapMass);
    if (!isOil && this.mL < 0.04 && Qin > 0) {
      this.scorch += dt * Math.max(0, this.T - 120) / 600;
      if (this.T > 170) this.smoke = (this.T - 170) / 10;
      world.notify(`dry-${this.uid}`, '🔥 The pot has boiled dry! Food is scorching on the bottom.', 'warn');
    }
    if (isOil) {
      if (this.T > 200) { this.oilDegrade += (this.T - 200) * dt / 5000; }
      this.smoke = this.T > 225 ? (this.T - 225) / 8 : 0;
      if (this.T > 225) world.notify(`fryer-smoke-${this.uid}`, '💨 Frying oil is smoking — it is breaking down. Turn it down!', 'warn');
      if (this.T > 300) world.notify(`fryer-fire-${this.uid}`, '🚨 Oil is approaching its flash point (~315 °C). Danger of a grease fire!', 'danger');
    } else this.smoke = this.scorch > 0.1 && this.mL < 0.04 ? 2 : 0;
    this.steam = (evapMass / dt) + steamFood / dt;
    // vigorous boiling emulsifies fat into the liquid → cloudy stock
    if (!isOil && this.soup.fat > 0) {
      const e = this.soup.fat * vigorN * dt / 1200;
      this.soup.fat -= e; this.soup.emulsified += e;
    }
    if (!isOil) {
      if (this.vigor > 1200) world.notify(`boil-${this.uid}`, `💧 ${this.p.name} is at a rolling boil (${Tb.toFixed(1)} °C).`, 'info');
    } else if (this.T > 170) world.notify(`fryhot-${this.uid}`, `🛢️ Frying oil is at ${Math.round(this.T)} °C.`, 'info');
  }
  extract(it, dt) {
    const d = it.def; if (!d.flavor && !d.soupColor && !d.collagen && !d.soupStarch) return;
    const T = it.avg(it.T);
    if (T < 50) return;
    const k = Math.exp((T - 100) / 18) / 2400;
    it.extracted = it.extracted || 0;
    const dE = (1 - it.extracted) * (1 - Math.exp(-k * dt));
    it.extracted += dE;
    const mass = it.mass0 * it.count;
    const potential = (d.flavor || 0.3) * mass;
    this.soup.flavor += dE * potential;
    if (d.soupColor) {
      const w = dE * mass * (d.flavor || 0.5);
      for (let c = 0; c < 3; c++) this.soup.color[c] += d.soupColor[c] * w;
      this.soup.colorW += w;
    }
    const br = it.faceState.reduce((s, f) => s + Math.min(f.maillard + f.caramel, 3), 0) / it.nFaces;
    if (br > 0.4) { this.soup.browned += dE * mass * br; this.soup.flavor += dE * mass * br * 0.4; }
    if (d.collagen) {
      const g = it.gelatinised();
      const prev = it._gelBooked || 0;
      if (g > prev) { this.soup.gelatin += (g - prev) * d.collagen * mass * 0.03; it._gelBooked = g; }
    }
    if (d.starch) {
      const s = (1 - it.firmness()) * it.avg(it.starch);
      const prev = it._starchBooked || 0;
      if (s > prev) { this.soup.starch += (s - prev) * mass * (d.kind === 'pasta' ? 0.04 : 0.05) * (d.soupStarch || 1); it._starchBooked = s; }
    }
  }
  info() { return { T: this.T, mL: this.mL, salt: this.salt, vigor: this.vigor, Tb: null }; }
}

// ----------------------------------------------------------------------------- Oven
export class Oven extends Vessel {
  constructor(world) {
    super('oven', 'Oven');
    this.T = world.ambient; this.set = 0; this.mode = 'bake'; this.door = false;
    this.elemBake = world.ambient; this.elemBroil = world.ambient;
    this.heating = false; this.useTray = true; this.trayT = world.ambient; this.trayFat = 0; this.trayWater = 0;
    this.C = 10000; this.UA = 4.6;
    this.steam = 0; this.smoke = 0; this.preheated = false;
  }
  isHot() { return this.T > 70; }
  envTemp() { return this.T; }
  step(dt, world) {
    const on = this.set > 0;
    // thermostat with hysteresis (real ovens swing ±5–10 °C)
    const target = this.mode === 'broil' ? 285 : this.set;
    if (!on) this.heating = false;
    else if (this.heating && this.T > target + 4) this.heating = false;
    else if (!this.heating && this.T < target - 7) this.heating = true;
    if (this.mode === 'broil' && on) this.heating = true;
    let P = 0;
    const bakeOn = this.heating && this.mode !== 'broil';
    const broilOn = this.heating && this.mode === 'broil';
    if (bakeOn) P += this.mode === 'convect' ? 2600 : 2400;
    if (broilOn) P += 3000;
    // element filament temperature (visual + radiant)
    this.elemBake += ((bakeOn ? 780 : this.T) - this.elemBake) * Math.min(1, dt / 35);
    this.elemBroil += ((broilOn ? 930 : this.T) - this.elemBroil) * Math.min(1, dt / 35);
    const UA = this.UA + (this.door ? 65 : 0) + (this.mode === 'convect' && on ? 0.8 : 0);
    const fan = this.mode === 'convect' && on;
    const hAir = fan ? 30 : 12;
    // tray
    const trayA = 0.13;
    const qTray = (hAir + 10) * trayA * 2 * (this.T - this.trayT) + radFlux(this.elemBake, this.trayT, 0.05) * trayA + radFlux(this.T, this.trayT, 0.6) * trayA;
    this.stepItems(dt, world, (it, f, role) => {
      const bc = { Tair: this.T, hAir, bgView: 0.75, Tbg: this.T, rhoV: 0.03 };
      if (role === 'down' && this.useTray) {
        bc.contactFrac = it.geom === 'slab' ? 0.8 : it.geom === 'cyl' ? 0.35 : 0.2;
        bc.contactT = this.trayT; bc.hContact = this.trayFat > 0.005 ? 420 : 200;
      }
      if (role === 'down' && !this.useTray) { bc.radView = 0.12; bc.Trad = this.elemBake; }
      if (role !== 'down' && broilOn) { bc.radView2 = role === 'up' ? 0.16 : 0.05; bc.Trad2 = this.elemBroil; }
      return bc;
    });
    let qFood = 0, qTrayFood = 0, steam = 0, smoke = 0;
    for (const it of this.items) {
      qFood += it.flux.air * it.count;
      qTrayFood += it.flux.contact * it.count;
      steam += it.flux.evap * it.count;
      this.trayWater += it.flux.dripWater * it.count;
      this.trayFat += it.flux.dripFat * it.count;
      smoke += it.flux.smoke * it.count;
    }
    const Ctray = 1.1 * 900 + this.trayWater * 4180;
    this.trayT += (qTray * dt - qTrayFood) / Ctray;
    if (this.trayWater > 0 && this.trayT > world.Tb) {
      const m = Math.min(this.trayWater, (this.trayT - world.Tb) * Ctray / L_VAP);
      this.trayWater -= m; this.trayT -= m * L_VAP / Ctray; steam += m;
    }
    if (this.trayFat > 0.01 && this.trayT > 210) smoke += (this.trayT - 210) / 20;
    this.T += ((P - UA * (this.T - world.ambient)) * dt - qFood - qTray * dt) / this.C;
    this.steam = steam / dt; this.smoke = smoke;
    if (on && !this.preheated && this.T >= target - 3 && this.mode !== 'broil') { this.preheated = true; world.notify(`preheat-${this.set}`, `🔔 Oven preheated to ${Math.round(target)} °C.`, 'info'); }
    if (!on) this.preheated = false;
  }
}

// ----------------------------------------------------------------------------- Charcoal grill
export class Grill extends Vessel {
  constructor(world) {
    super('grill', 'Charcoal kettle grill');
    this.coal = 0;            // kg burning
    this.vent = 0.8;          // 0..1
    this.lid = false;
    this.Tc = world.ambient;  // coal bed temperature
    this.Td = world.ambient;  // dome / air temperature
    this.Tg = world.ambient;  // grate over coals
    this.Tgi = world.ambient; // grate over indirect side
    this.wood = 0;            // smoke-wood remaining (0..1 per chunk)
    this.smokeLevel = 0;
    this.burnPower = 0;
    this.flare = 0; this.smoke = 0; this.steam = 0;
    this.ash = 0;
  }
  isHot() { return this.Tc > 150 || this.Td > 80; }
  envTemp() { return this.lid ? this.Td : this.Tg; }
  addCoal(kg) { this.coal += kg; }
  step(dt, world) {
    const airflow = this.lid ? 0.1 + 0.9 * this.vent : 1;
    const burn = this.coal > 0.01 ? this.coal * airflow / 3600 * 0.9 : 0;  // kg/s
    this.coal = Math.max(0, this.coal - burn * dt);
    this.ash += burn * dt * 0.05;
    this.burnPower = burn * 29e6;
    const lit = clamp(this.coal / 0.6, 0, 1);
    const TcTarget = world.ambient + (lit > 0 ? (360 + 420 * Math.sqrt(airflow)) * Math.sqrt(lit) : 0);
    this.Tc += (TcTarget - this.Tc) * Math.min(1, dt / 60);
    // dome air
    const UA = this.lid ? 8.5 : 180;
    const Cd = 16000;
    let qFood = 0;
    const tdTarget = world.ambient + (0.4 * this.burnPower) / UA;
    this.Td += (tdTarget - this.Td) * Math.min(1, dt * UA / Cd);
    const view = 0.23 * Math.sqrt(lit);
    const TgT = this.Td + 0.36 * (this.Tc - this.Td) * Math.sqrt(lit);
    this.Tg += (TgT - this.Tg) * Math.min(1, dt / 80);
    this.Tgi += (this.Td + 20 * lit - this.Tgi) * Math.min(1, dt / 80);
    // smoke wood
    if (this.wood > 0) {
      this.wood = Math.max(0, this.wood - dt / (40 * 60) * (0.5 + airflow));
    }
    this.smokeLevel = clamp(this.wood > 0 ? (this.lid ? 1 : 0.25) * Math.min(1, this.wood * 2 + 0.3) : 0, 0, 1);
    const TairOpen = world.ambient + 30 * lit;
    const Tair = this.lid ? this.Td : TairOpen;
    this.stepItems(dt, world, (it, f, role) => {
      const direct = it.zone !== 'indirect';
      const bc = { Tair, hAir: this.lid ? 16 : 11, bgView: this.lid ? 0.8 : 0.5, Tbg: this.lid ? this.Td : world.ambient, smoke: this.smokeLevel, rhoV: this.lid ? 0.03 : world.rhoV };
      if (role === 'down') {
        bc.radView = direct ? view * 0.82 : view * 0.05; bc.Trad = this.Tc;
        bc.markFrac = it.geom === 'slab' ? 0.16 : 0.08; bc.markT = direct ? this.Tg : this.Tgi; bc.hMark = 450;
        if (it.flareTimer > 0 && direct) { bc.radView2 = 0.25; bc.Trad2 = 850; }
      } else if (role === 'side') {
        bc.radView = direct ? view * 0.3 : view * 0.02; bc.Trad = this.Tc;
      } else if (this.lid) {
        bc.radView = 0.0; bc.radView2 = 0.06 * lit; bc.Trad2 = this.Td + 40;
      }
      return bc;
    });
    let drip = 0, smoke = 0, steam = 0;
    for (const it of this.items) {
      steam += it.flux.evap * it.count;
      smoke += it.flux.smoke * it.count;
      if (it.zone !== 'indirect' && lit > 0.2) {
        const fat = it.flux.dripFat * it.count;
        drip += fat;
        // fat hitting hot coals vaporises and ignites
        const pFlare = fat * 700 * (this.lid ? 0.3 : 1);
        if (Math.random() < pFlare && it.flareTimer <= 0) {
          it.flareTimer = 2 + Math.random() * (this.lid ? 2 : 6);
          world.notify(`flare-${it.id}-${Math.floor(world.time / 60)}`, `🔥 Flare-up under the ${it.name.toLowerCase()}! Move it to the indirect side or close the lid.`, 'warn');
        }
      }
      if (it.flareTimer > 0) smoke += 3;
    }
    this.flare = this.items.reduce((m, it) => Math.max(m, it.flareTimer > 0 ? 1 : 0), 0);
    this.smoke = smoke + this.smokeLevel * 4; this.steam = steam / dt;
    if (this.Tc > 600 && this.coal > 0.5) world.notify(`coals-ready-${Math.floor(this.coal * 2)}`, '🔥 Coals are glowing and ready (ashed over).', 'info');
    if (this.coal < 0.15 && this.items.length && this.Tc > 100) world.notify('coals-low', '🪵 The charcoal is nearly spent — add more to keep cooking.', 'warn');
  }
}

// ----------------------------------------------------------------------------- Sous-vide bath
export class Bath extends Vessel {
  constructor(world) {
    super('bath', 'Sous-vide water bath');
    this.T = 18; this.set = 0; this.mL = 8; this.heater = 0; this.cover = true;
  }
  isHot() { return this.T > 45; }
  envTemp() { return this.T; }
  step(dt, world) {
    const err = this.set - this.T;
    this.heater = this.set > 0 ? clamp(err * 0.6, 0, 1) : 0;
    const P = this.heater * 1100;
    const loss = (this.cover ? 4 : 14) * (this.T - world.ambient);
    this.stepItems(dt, world, () => ({ liquid: { T: this.T, h: 220, type: 'bag' }, noEvap: true }));
    let q = 0; for (const it of this.items) q += it.flux.liquid * it.count;
    this.T += ((P - loss) * dt - q) / (this.mL * 4180 + 1500);
    if (this.set > 0 && Math.abs(err) < 0.3) world.notify(`bath-${this.set}`, `🌡️ Water bath stable at ${this.set.toFixed(1)} °C.`, 'info');
  }
}

// ----------------------------------------------------------------------------- Cutting board (resting)
export class Board extends Vessel {
  constructor(world) { super('board', 'Cutting board (resting)'); this.T = world.ambient; }
  envTemp() { return null; }
  step(dt, world) {
    this.stepItems(dt, world, (it, f, role) => {
      const bc = AIR(world, { hAir: 7 });
      if (role === 'down') { bc.contactFrac = 0.8; bc.contactT = world.ambient + 3; bc.hContact = 35; }
      return bc;
    });
    for (const it of this.items) it.faceState.forEach((fs) => { if (fs.film > 0) fs.film *= Math.exp(-dt / 400); });
  }
}
