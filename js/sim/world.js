import { boilingPoint, psat, R_GAS, K0 } from './physics.js';
import { Burner, Pan, Pot, Oven, Grill, Bath, Board } from './vessels.js';
import { FoodItem } from './food.js';

export class World {
  constructor() {
    this.time = 0;
    this.ambient = 21;
    this.humidity = 0.5;
    this.altitude = 0;
    this.listeners = [];
    this.seen = new Set();
    this.recompute();
    this.burners = [new Burner(0, 'Front-left (power)'), new Burner(1, 'Front-right'), new Burner(2, 'Back-left'), new Burner(3, 'Back-right (simmer)')];
    this.burners[0].vessel = new Pan('castiron', this);
    this.burners[1].vessel = new Pot('saucepan', this);
    this.burners[2].vessel = new Pot('stockpot', this);
    this.burners[3].vessel = new Pan('nonstick', this);
    this.oven = new Oven(this);
    this.grill = new Grill(this);
    this.bath = new Bath(this);
    this.board = new Board(this);
    this.items = [];
  }
  recompute() {
    this.Tb = boilingPoint(this.altitude);
    this.rhoV = this.humidity * psat(this.ambient) * 0.018015 / (R_GAS * (this.ambient + K0));
  }
  vessels() {
    const v = [];
    for (const b of this.burners) if (b.vessel) v.push(b.vessel);
    v.push(this.oven, this.grill, this.bath, this.board);
    return v;
  }
  burnerOf(vessel) { return this.burners.find((b) => b.vessel === vessel) || null; }
  vesselLabel(v) {
    if (!v) return '—';
    const b = this.burnerOf(v);
    if (b) return `${v.p.name} · ${b.name.split(' (')[0].toLowerCase()} burner`;
    return v.name;
  }
  setCookware(burner, kind) {
    const old = burner.vessel;
    const items = old ? [...old.items] : [];
    let v = null;
    if (['castiron', 'stainless', 'nonstick', 'carbon'].includes(kind)) v = new Pan(kind, this);
    else if (['saucepan', 'stockpot', 'fryer'].includes(kind)) v = new Pot(kind, this);
    burner.vessel = v;
    for (const it of items) { if (v) v.add(it); else this.board.add(it); }
    return v;
  }
  addFood(def, vessel, opts) {
    const it = new FoodItem(def, opts);
    vessel.add(it);
    this.items.push(it);
    this.emit('add', it);
    return it;
  }
  removeFood(it) {
    if (it.location) it.location.remove(it);
    const i = this.items.indexOf(it); if (i >= 0) this.items.splice(i, 1);
    this.emit('remove', it);
  }
  on(fn) { this.listeners.push(fn); }
  emit(type, data) { for (const l of this.listeners) l(type, data); }
  notify(key, msg, level = 'info') {
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.emit('notify', { msg, level, time: this.time });
  }
  step(dt) {
    this.time += dt;
    for (const b of this.burners) b.step(dt, this);
    this.oven.step(dt, this);
    this.grill.step(dt, this);
    this.bath.step(dt, this);
    this.board.step(dt, this);
    for (const it of this.items) this.watch(it);
  }
  watch(it) {
    const s = it.safety();
    if (s && s.safe && !it.events.has('safe')) {
      it.events.add('safe');
      this.notify(`safe-${it.id}`, `✅ ${it.name}: ${s.target}-log ${s.bug} reduction reached — food-safe.`, 'good');
    }
    const core = it.coreTemp();
    if (it.def.species === 'beef' && it.def.mesh !== 'patty' && it.def.mesh !== 'bones' && it.def.id !== 'brisket') {
      for (const [name, T] of [['rare', 50], ['medium-rare', 54], ['medium', 59], ['medium-well', 64], ['well-done', 69]]) {
        if (core >= T && !it.events.has(name)) {
          it.events.add(name);
          if (it.isOnHeat() || it.location?.type === 'board') this.notify(`d-${it.id}-${name}`, `🌡️ ${it.name} core ${Math.round(core)} °C — ${name}.`, name === it.target ? 'good' : 'info');
        }
      }
    }
    const maxChar = Math.max(...it.faceState.map((f) => f.char));
    if (maxChar > 0.6 && !it.events.has('char')) { it.events.add('char'); this.notify(`char-${it.id}`, `⚫ ${it.name} is starting to burn!`, 'warn'); }
    if (it.kind === 'egg' && !it.def.fried) {
      if (it.hot85 > 300 && !it.events.has('green')) { it.events.add('green'); this.notify(`green-${it.id}`, '🥚 Overcooked egg: a grey-green iron-sulfide ring is forming around the yolk.', 'warn'); }
    }
    if (it.def.id === 'brisket' && it.events.has('stall') === false && core > 62 && core < 75 && it.cookTime > 3600) {
      const h = it.history; const n = h.length;
      if (n > 40 && Math.abs(h[n - 1].core - h[n - 40].core) < 0.6) { it.events.add('stall'); this.notify(`stall-${it.id}`, '⏸️ The brisket has hit "the stall": evaporative cooling is balancing the heat input. Wrap it in foil (or wait it out).', 'info'); }
    }
  }
}
