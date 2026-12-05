// DOM user interface: station controls, pantry, inspector, charts, toasts & modals.
import { FOODS, FATS } from './sim/foods.js';
import { PAN_TYPES, POT_TYPES } from './sim/vessels.js';
import { fmtT, fmtTime, fmtDur, clamp, getUnits, setUnits, boilingPoint } from './sim/physics.js';
import { doneness, crustLabel, faceBrown, targetOptions, scoreItem, scoreSoup } from './sim/assess.js';
import { TARGETS } from './sim/foods.js';

const $ = (s, r = document) => r.querySelector(s);
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}

export const STATIONS = [
  { id: 'stove', icon: '🍳', name: 'Stovetop', short: 'Stove', cam: 'stove' },
  { id: 'oven', icon: '♨️', name: 'Oven', short: 'Oven', cam: 'oven' },
  { id: 'grill', icon: '🔥', name: 'BBQ grill', short: 'Grill', cam: 'grill' },
  { id: 'bath', icon: '💧', name: 'Sous-vide', short: 'Bath', cam: 'bath' },
  { id: 'board', icon: '🔪', name: 'Resting', short: 'Rest', cam: 'board' },
];
export const SPEEDS = [0, 1, 2, 5, 10, 30, 60, 120, 300, 600];

const knobLabel = (k) => k <= 0 ? 'Off' : k < 2.5 ? 'Low' : k < 4.5 ? 'Med-low' : k < 6.5 ? 'Medium' : k < 8.5 ? 'Med-high' : 'High';

function lerp3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function rgb(c) { return `rgb(${Math.round(clamp(c[0], 0, 1) * 255)},${Math.round(clamp(c[1], 0, 1) * 255)},${Math.round(clamp(c[2], 0, 1) * 255)})`; }
function srgb(c) { return c; }

export class UI {
  constructor(app) {
    this.app = app; this.world = app.world;
    this.binds = []; this.ibinds = [];
    this.ctrlKey = ''; this.inspKey = '';
    this.startTemp = 4;
    this.probe = 0.5;
    this.toastQ = [];
    this.log = [];
  }

  init() {
    // stations
    const st = $('#stations');
    for (const s of STATIONS) {
      st.append(h('button', { 'data-st': s.id, title: s.name, onclick: () => this.app.setStation(s.id) }, h('span', { class: 'si' }, s.icon), h('span', { class: 'sl' }, ' ' + s.name), h('span', { class: 'ss' }, ' ' + s.short), h('span', { class: 'dot' })));
    }
    const sp = $('#speeds');
    for (const s of SPEEDS) sp.append(h('button', { 'data-s': s, title: s === 0 ? 'Pause' : `${s}× real time`, onclick: () => this.app.setSpeed(s) }, s === 0 ? '⏸' : `${s}×`));
    // pantry
    const list = $('#pantry-list');
    const cats = [...new Set(FOODS.map((f) => f.cat))];
    for (const c of cats) {
      const grid = h('div', { class: 'food-grid' });
      for (const f of FOODS.filter((x) => x.cat === c)) {
        grid.append(h('button', { class: 'food-btn', title: `${f.name} — ${f.desc || ''}`, 'data-id': f.id, onclick: () => this.app.addFood(f, this.startTemp, $('#salt-on-add').checked) }, h('span', { class: 'ic' }, f.icon), h('span', {}, f.name)));
      }
      list.append(h('div', { class: 'cat' }, h('h3', {}, c), grid));
    }
    $('#start-temp').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      this.startTemp = +b.dataset.t;
      [...$('#start-temp').children].forEach((x) => x.classList.toggle('on', x === b));
    });
    document.querySelectorAll('.collapse').forEach((b) => b.addEventListener('click', () => {
      if (this.mobile) this.setSheet(null); else $('#' + b.dataset.target).classList.toggle('collapsed');
    }));
    this.initMobile();
    $('#btn-units').onclick = () => { setUnits(getUnits() === 'C' ? 'F' : 'C'); $('#btn-units').textContent = '°' + getUnits(); this.ctrlKey = ''; this.inspKey = ''; };
    $('#btn-sound').onclick = () => { const on = this.app.toggleSound(); $('#btn-sound').textContent = on ? '🔊' : '🔇'; };
    $('#btn-help').onclick = () => this.showHelp();
    $('#btn-settings').onclick = () => this.showSettings();
    $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal' || e.target.closest('.modal-close')) this.closeModal(); });
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      if (e.key === ' ') { e.preventDefault(); this.app.setSpeed(this.app.speed === 0 ? (this.app.lastSpeed || 1) : 0); }
      if (e.key === 'f' && this.app.selected) this.app.action('flip');
      const n = parseInt(e.key, 10); if (n >= 1 && n <= 5) this.app.setStation(STATIONS[n - 1].id);
      if (e.key === 'Escape') { this.closeModal(); this.app.select(null); }
    });
  }

  // ------------------------------------------------------------------ periodic refresh
  tick() {
    const app = this.app; const W = this.world;
    $('#clock').textContent = fmtTime(W.time);
    document.querySelectorAll('#speeds button').forEach((b) => b.classList.toggle('on', +b.dataset.s === app.speed));
    document.querySelectorAll('#stations button').forEach((b) => {
      b.classList.toggle('on', b.dataset.st === app.station);
      const hot = { stove: W.burners.some((x) => x.knob > 0), oven: W.oven.set > 0, grill: W.grill.Tc > 150, bath: W.bath.set > 0, board: W.board.items.length > 0 }[b.dataset.st];
      b.querySelector('.dot').classList.toggle('hot', !!hot);
    });
    $('#perf').textContent = app.perfNote || '';
    $('#active-vessel').textContent = app.activeVessel ? W.vesselLabel(app.activeVessel) : 'no cookware';
    document.querySelectorAll('.food-btn').forEach((b) => {
      const def = FOODS.find((f) => f.id === b.dataset.id);
      b.classList.toggle('disabled', !!app.cannotAdd(def));
    });
    // controls
    const key = this.controlsKey();
    if (key !== this.ctrlKey) { this.ctrlKey = key; this.buildControls(); }
    for (const b of this.binds) b();
    // inspector
    const ik = this.inspectorKey();
    if (ik !== this.inspKey) { this.inspKey = ik; this.buildInspector(); }
    for (const b of this.ibinds) b();
    const ht = this.hintText();
    $('#hint').textContent = ht; $('#hint').classList.toggle('empty', !ht);
    if (this.mobile) {
      const it = app.selected;
      $('#mtab-insp').textContent = it ? fmtT(it.coreTemp()) : 'Inspect';
      this.measureView();
    }
  }

  // ------------------------------------------------------------------ phone / tablet layout
  initMobile() {
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.mq = matchMedia('(max-width: 760px), (max-height: 520px), (max-width: 1100px) and (orientation: portrait)');
    this.sheet = 'controls';
    const apply = () => {
      const was = this.mobile;
      this.mobile = this.mq.matches;
      document.body.classList.toggle('m', this.mobile);
      document.body.classList.toggle('land', this.mobile && innerWidth > innerHeight);
      if (this.mobile && !was) this.setSheet(this.sheet, true);
      if (!this.mobile) this.app.viewInsets = null;
      else requestAnimationFrame(() => this.measureView());
    };
    this.mq.addEventListener('change', apply);
    window.addEventListener('resize', apply);
    apply();
    document.querySelectorAll('#mtabs button').forEach((b) => b.addEventListener('click', () => this.setSheet(b.dataset.sheet)));
  }
  setSheet(name, force) {
    this.sheet = !force && this.sheet === name ? null : name;
    for (const id of ['pantry', 'controls', 'inspector']) $('#' + id).classList.toggle('sheet-on', this.sheet === id);
    document.querySelectorAll('#mtabs button').forEach((b) => b.classList.toggle('on', b.dataset.sheet === this.sheet));
    document.body.classList.toggle('sheet-open', !!this.sheet);
    requestAnimationFrame(() => this.measureView());
  }
  // pulse a tab to draw attention without stealing the screen
  nudgeTab(name) {
    const b = document.querySelector(`#mtabs button[data-sheet="${name}"]`); if (!b || this.sheet === name) return;
    b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge');
  }
  // free (uncovered) part of the 3-D view, so the camera can centre on it
  measureView() {
    if (!this.mobile) { this.app.viewInsets = null; return; }
    const W = innerWidth, H = innerHeight;
    const top = $('#topbar').getBoundingClientRect().bottom;
    const tabs = $('#mtabs').getBoundingClientRect();
    const land = document.body.classList.contains('land');
    let l = 0, r = 0, b = 0;
    if (land) l = tabs.right; else b = H - tabs.top;
    if (this.sheet) {
      const s = $('#' + this.sheet).getBoundingClientRect();
      if (land) r = W - s.left; else b = H - s.top;
    }
    this.app.viewInsets = { l, t: top, r, b };
    const st = $('#app').style;
    st.setProperty('--free-bottom', b + 'px'); st.setProperty('--top-bottom', top + 'px');
  }
  hintText() {
    const a = this.app;
    if (this.touch) {
      if (!a.activeVessel) return 'Pick cookware for a burner, then add food from the 🧺 pantry.';
      if (a.activeVessel.items.length === 0) return 'Add food from the 🧺 pantry · drag to orbit · pinch to zoom';
      if (!a.selected) return 'Tap a piece of food to inspect it';
      return '';
    }
    if (!a.activeVessel) return 'Choose cookware for a burner, then add food from the pantry.';
    if (a.activeVessel.items.length === 0) return `Click a pantry item to add it to the ${a.world.vesselLabel(a.activeVessel).toLowerCase()}. Drag to orbit · scroll to zoom.`;
    if (!a.selected) return 'Click a piece of food (or its chip) to inspect it. Space = pause, F = flip.';
    return 'Space = pause · F = flip/turn · 1–5 switch stations';
  }

  // ------------------------------------------------------------------ controls
  controlsKey() {
    const a = this.app; const W = this.world;
    let k = a.station + '|' + getUnits() + '|' + (a.activeVessel?.uid || 0);
    if (a.station === 'stove') k += W.burners.map((b) => (b.vessel ? b.vessel.kind + b.vessel.uid + ':' + b.vessel.items.map((i) => i.id).join('.') : 'none')).join('/');
    else { const v = a.stationVessel(); k += v.items.map((i) => i.id + (i.zone || '')).join('.'); }
    k += '|' + (a.selected?.id || 0);
    return k;
  }
  chipList(v, filter) {
    const box = h('div', { class: 'chips' });
    for (const it of v.items.filter(filter || (() => true))) {
      const t = h('span', { class: 't' });
      const c = h('span', { class: 'chip' + (this.app.selected === it ? ' sel' : ''), onclick: (e) => { e.stopPropagation(); this.app.select(it); } }, it.def.icon + ' ' + it.name.replace(/\s*\(.*\)/, ''), t);
      this.binds.push(() => { t.textContent = fmtT(it.coreTemp()); });
      box.append(c);
    }
    return box;
  }
  bindText(el, fn) { this.binds.push(() => { el.textContent = fn(); }); return el; }
  slider(min, max, step, get, set, opts = {}) {
    const inp = h('input', { type: 'range', min, max, step });
    inp.value = get();
    inp.addEventListener('input', () => set(+inp.value));
    inp.addEventListener('click', (e) => e.stopPropagation());
    this.binds.push(() => { if (document.activeElement !== inp) inp.value = get(); });
    return inp;
  }
  toggle(label, get, set) {
    const b = h('button', { class: 'btn', onclick: (e) => { e.stopPropagation(); set(!get()); } }, label);
    this.binds.push(() => b.classList.toggle('on', !!get()));
    return b;
  }
  btn(label, fn, cls = 'btn', title) { return h('button', { class: cls, title, onclick: (e) => { e.stopPropagation(); fn(); } }, label); }

  buildControls() {
    const box = $('#controls'); box.innerHTML = ''; this.binds = [];
    const a = this.app; const W = this.world;
    if (a.station === 'stove') {
      W.burners.forEach((b) => box.append(this.burnerCard(b)));
    } else if (a.station === 'oven') box.append(...this.ovenCards());
    else if (a.station === 'grill') box.append(...this.grillCards());
    else if (a.station === 'bath') box.append(...this.bathCards());
    else box.append(this.boardCard());
  }

  burnerCard(b) {
    const a = this.app; const W = this.world; const v = b.vessel;
    const card = h('div', { class: 'card' + (a.activeVessel && a.activeVessel === v ? ' active' : ''), onclick: () => { if (v) a.setActiveVessel(v); } });
    const sel = h('select', { onclick: (e) => e.stopPropagation(), onchange: (e) => { a.setCookware(b, e.target.value); } },
      h('option', { value: 'none' }, '— empty —'),
      ...Object.entries(PAN_TYPES).map(([k, p]) => h('option', { value: k }, p.name)),
      ...Object.entries(POT_TYPES).map(([k, p]) => h('option', { value: k }, p.name)));
    sel.value = v ? v.kind : 'none';
    const lamp = h('span', { class: 'lamp' });
    this.binds.push(() => lamp.classList.toggle('on', b.knob > 0));
    card.append(h('div', { class: 'row sp' }, h('h4', {}, lamp, b.name), sel));
    const kl = h('span', { class: 'sub', style: 'min-width:58px' });
    this.bindText(kl, () => `${knobLabel(b.knob)} ${b.knob > 0 ? b.knob.toFixed(1) : ''}`);
    card.append(h('div', { class: 'row' }, '🔥', this.slider(0, 10, 0.5, () => b.knob, (x) => { b.knob = x; }), kl));
    if (!v) { card.append(h('div', { class: 'sub' }, 'No cookware. Pick a pan or pot above.')); return card; }
    const big = h('span', { class: 'big' }); const sub = h('span', { class: 'sub' });
    if (v.type === 'pan') {
      this.bindText(big, () => fmtT(v.T));
      this.bindText(sub, () => {
        const f = FATS[v.fat];
        const fat = v.fatMass > 0.0005 ? `${f.name} ${(v.fatMass * 1000).toFixed(0)} g` : 'dry';
        const extras = [];
        if (v.fat === 'butter' && v.fatMass > 0.001) extras.push(v.butterWater > 0.0003 ? 'foaming' : v.butterBrown > 2.5 ? 'burnt' : v.butterBrown > 0.6 ? 'browned' : 'melted');
        if (v.poolWater > 0.001) extras.push(`juices ${(v.poolWater * 1000).toFixed(0)} g`);
        const c = v.crowding(); if (c > 0.85) extras.push(`crowded ${(c * 100).toFixed(0)}%`);
        if (v.T > (FATS[v.fat]?.smoke || 999) && v.fatMass > 0.002) extras.push('smoking!');
        return [fat, ...extras].join(' · ');
      });
      card.append(h('div', { class: 'row sp' }, big, sub));
      const fatSel = h('select', { onclick: (e) => e.stopPropagation() }, ...['canola', 'olive', 'butter', 'ghee'].map((k) => h('option', { value: k }, FATS[k].name)));
      card.append(h('div', { class: 'row' }, fatSel, this.btn('+10 g', () => { v.addFat(fatSel.value, 10); }), this.toggle('Lid', () => v.lid, (x) => { v.lid = x; }),
        this.btn('Flip all', () => v.items.forEach((i) => i.flip()), 'btn', 'Flip / turn every item in the pan')));
    } else {
      this.bindText(big, () => fmtT(v.T));
      this.bindText(sub, () => {
        if (v.liquid === 'oil') return `${(v.mL / 0.92).toFixed(2)} L oil${v.T > 225 ? ' · smoking!' : ''}`;
        const Tb = v.boilPoint(W);
        const state = v.mL < 0.04 ? 'DRY!' : v.vigor > 1300 ? 'rolling boil' : v.vigor > 250 ? 'boiling' : v.T > Tb - 6 ? 'simmering' : v.T > 70 ? 'steaming' : 'cold';
        return `${v.mL.toFixed(2)} L · ${state} · salt ${(v.salt * 1000).toFixed(0)} g`;
      });
      card.append(h('div', { class: 'row sp' }, big, sub));
      const row = h('div', { class: 'row' });
      if (v.liquid === 'oil') row.append(this.btn('+0.5 L oil', () => { v.mL += 0.46; v.T = (v.T * (v.mL - 0.46) + 21 * 0.46) / v.mL; }));
      else row.append(this.btn('+0.5 L water', () => v.addWater(0.5)), this.btn('+5 g salt', () => { v.salt += 0.005; }));
      row.append(this.toggle('Lid', () => v.lid, (x) => { v.lid = x; }));
      if (v.liquid === 'water' && v.items.length) row.append(this.btn('🍲 Serve soup', () => a.serveSoup(v), 'btn primary'));
      card.append(row);
    }
    card.append(this.chipList(v));
    return card;
  }

  ovenCards() {
    const a = this.app; const ov = this.world.oven;
    const c1 = h('div', { class: 'card active', onclick: () => a.setActiveVessel(ov) });
    const big = h('span', { class: 'big' }); this.bindText(big, () => fmtT(ov.T));
    const lamp = h('span', { class: 'lamp' }); this.binds.push(() => lamp.classList.toggle('on', ov.heating));
    const setl = h('span', { class: 'sub', style: 'min-width:64px' }); this.bindText(setl, () => ov.set > 0 ? fmtT(ov.set) : 'Off');
    const mode = h('select', { onclick: (e) => e.stopPropagation(), onchange: (e) => { ov.mode = e.target.value; } }, h('option', { value: 'bake' }, 'Bake (still air)'), h('option', { value: 'convect' }, 'Convection (fan)'), h('option', { value: 'broil' }, 'Broil (top element)'));
    mode.value = ov.mode;
    c1.append(h('div', { class: 'row sp' }, h('h4', {}, lamp, 'Oven'), mode));
    c1.append(h('div', { class: 'row' }, '🌡️', this.slider(0, 290, 5, () => ov.set, (x) => { ov.set = x < 50 ? 0 : x; }), setl));
    const sub = h('span', { class: 'sub' }); this.bindText(sub, () => `${ov.heating ? 'element ON' : 'element off'} · tray ${fmtT(ov.trayT)}${ov.trayFat > 0.003 ? ` · drippings ${(ov.trayFat * 1000).toFixed(0)} g` : ''}`);
    c1.append(h('div', { class: 'row sp' }, big, sub));
    c1.append(h('div', { class: 'row' }, this.toggle('Door open', () => ov.door, (x) => { ov.door = x; }), this.toggle('Sheet tray', () => ov.useTray, (x) => { ov.useTray = x; })));
    const c2 = h('div', { class: 'card' }, h('h4', {}, 'In the oven'), this.chipList(ov), h('div', { class: 'sub' }, 'Real ovens cycle their element: watch the temperature swing around the set point. Opening the door dumps heat.'));
    return [c1, c2];
  }

  grillCards() {
    const a = this.app; const g = this.world.grill;
    const c1 = h('div', { class: 'card active', onclick: () => a.setActiveVessel(g) });
    c1.append(h('div', { class: 'row sp' }, h('h4', {}, '🔥 Charcoal kettle'), this.toggle('Lid closed', () => g.lid, (x) => { g.lid = x; })));
    const fuel = h('span', { class: 'sub' }); this.bindText(fuel, () => `${g.coal.toFixed(2)} kg lit charcoal · ${(g.burnPower / 1000).toFixed(1)} kW`);
    c1.append(h('div', { class: 'row' }, this.btn('+ Chimney of coals (2 kg)', () => { g.addCoal(2); a.toast('🔥 Lit a chimney of charcoal and dumped it on the left side (direct zone).', 'info'); }), this.btn('+0.5 kg', () => g.addCoal(0.5)), this.btn('🪵 Wood chunk', () => { g.wood = Math.min(1, g.wood + 1); })));
    c1.append(fuel);
    const vl = h('span', { class: 'sub', style: 'min-width:40px' }); this.bindText(vl, () => `${Math.round(g.vent * 100)}%`);
    c1.append(h('div', { class: 'row' }, 'Vents', this.slider(0, 1, 0.05, () => g.vent, (x) => { g.vent = x; }), vl));
    const c2 = h('div', { class: 'card' });
    const r1 = h('div', { class: 'big' }); this.bindText(r1, () => `${fmtT(g.lid ? g.Td : g.Tg)}`);
    const r2 = h('div', { class: 'sub' }); this.bindText(r2, () => `coals ${fmtT(g.Tc)} · dome ${fmtT(g.Td)} · grate ${fmtT(g.Tg)}${g.smokeLevel > 0.05 ? ' · 💨 smoking' : ''}`);
    c2.append(h('h4', {}, g.lid ? 'Dome thermometer' : 'Grate (direct)'), r1, r2);
    const zone = h('div', { class: 'seg' },
      h('button', { class: a.grillZone === 'direct' ? 'on' : '', onclick: (e) => { e.stopPropagation(); a.grillZone = 'direct'; this.ctrlKey = ''; } }, '🔥 Add to direct'),
      h('button', { class: a.grillZone === 'indirect' ? 'on' : '', onclick: (e) => { e.stopPropagation(); a.grillZone = 'indirect'; this.ctrlKey = ''; } }, '♨️ Add to indirect'));
    c2.append(zone);
    const c3 = h('div', { class: 'card' }, h('h4', {}, 'Direct (over coals)'), this.chipList(g, (i) => i.zone !== 'indirect'), h('h4', {}, 'Indirect (cool side)'), this.chipList(g, (i) => i.zone === 'indirect'));
    return [c1, c2, c3];
  }

  bathCards() {
    const a = this.app; const b = this.world.bath;
    const c1 = h('div', { class: 'card active', onclick: () => a.setActiveVessel(b) });
    const big = h('span', { class: 'big' }); this.bindText(big, () => fmtT(b.T, 1));
    const setl = h('span', { class: 'sub', style: 'min-width:64px' }); this.bindText(setl, () => b.set > 0 ? fmtT(b.set, 1) : 'Off');
    c1.append(h('div', { class: 'row sp' }, h('h4', {}, 'Immersion circulator'), this.toggle('Cover', () => b.cover, (x) => { b.cover = x; })));
    c1.append(h('div', { class: 'row' }, '🎯', this.slider(39, 90, 0.5, () => b.set || 39, (x) => { b.set = x <= 39 ? 0 : x; }), setl));
    const sub = h('span', { class: 'sub' }); this.bindText(sub, () => `heater ${(b.heater * 100).toFixed(0)}% · ${b.mL} L water`);
    c1.append(h('div', { class: 'row sp' }, big, sub));
    const c2 = h('div', { class: 'card' }, h('h4', {}, 'Bagged & submerged'), this.chipList(b),
      h('div', { class: 'sub' }, 'Sous-vide: food can never exceed the bath temperature, so it cooks edge-to-edge evenly. Pasteurisation is time × temperature — hold long enough. Finish with a hard sear.'));
    return [c1, c2];
  }

  boardCard() {
    const a = this.app; const bd = this.world.board;
    const c = h('div', { class: 'card active', onclick: () => a.setActiveVessel(bd) }, h('h4', {}, '🔪 Cutting board'), this.chipList(bd),
      h('div', { class: 'sub' }, 'Resting: heat keeps flowing from the hot exterior to the cooler centre (carry-over cooking — often +2–6 °C), and juices thicken so less runs out when you slice.'));
    return c;
  }

  // ------------------------------------------------------------------ inspector
  inspectorKey() {
    const a = this.app; const it = a.selected;
    if (!it) return 'none|' + (a.activeVessel?.uid || 0) + (a.activeVessel?.type === 'pot' ? a.activeVessel.items.length : '');
    return `${it.id}|${it.location?.uid}|${it.zone}|${it.wrapped}|${it.salted !== null}|${getUnits()}|${it.target}`;
  }
  ibind(fn) { this.ibinds.push(fn); }

  buildInspector() {
    const body = $('#insp-body'); body.innerHTML = ''; this.ibinds = [];
    const a = this.app; const W = this.world; const it = a.selected;
    const wrap = h('div', { class: 'insp' }); body.append(wrap);
    if (!it) {
      $('#insp-title').textContent = 'Inspector';
      const v = a.activeVessel;
      if (v && v.type === 'pot' && v.liquid === 'water') { this.soupInspector(wrap, v); return; }
      wrap.append(h('div', { class: 'empty', html: `Select a piece of food to see its <b>core & surface temperatures</b>, a live <b>cross-section</b>, the <b>temperature profile</b> through it, and its chemistry: Maillard crust, protein denaturation, moisture loss, collagen breakdown and pathogen kill.<br><br>Tip: open <b>❔</b> for a guide to the physics and some classic experiments (reverse sear, the brisket stall, 6-minute eggs, altitude boiling…).` }));
      return;
    }
    const d = it.def;
    $('#insp-title').textContent = `${d.icon} ${it.name}`;
    const loc = h('div', { class: 'loc' }); wrap.append(loc);
    this.ibind(() => { loc.textContent = `${W.vesselLabel(it.location)}${it.zone === 'indirect' && it.location?.type === 'grill' ? ' · indirect' : it.location?.type === 'grill' ? ' · direct' : ''} · on heat ${fmtDur(it.cookTime)}${it.restTime > 5 && it.location?.type === 'board' ? ` · resting ${fmtDur(it.restTime)}` : ''}${it.wrapped ? ' · foil-wrapped' : ''}`; });
    // hero
    const core = h('div', { class: 'core' }, h('small', {}, it.isRadial() ? 'Centre' : 'Core'), h('span'));
    const done = h('div', { class: 'done' });
    const hero = h('div', { class: 'hero' }, core, done); wrap.append(hero);
    this.ibind(() => { core.lastChild.textContent = fmtT(it.coreTemp(), 1); done.textContent = doneness(it); });
    const opts = targetOptions(it);
    if (opts) {
      const sel = h('select', { onchange: (e) => { it.target = e.target.value; } }, ...opts.map((o) => h('option', { value: o }, o)));
      sel.value = it.target;
      const rng = (it.kind === 'egg' ? '' : (() => { const t = (TARGETS[d.species === 'fish' ? 'fish' : d.species] || {})[it.target]; return t ? ` (${fmtT(t[0])}–${fmtT(t[1])})` : ''; })());
      wrap.append(h('div', { class: 'row', style: 'display:flex;gap:6px;align-items:center;font-size:12px' }, 'Target:', sel, h('span', { class: 'muted' }, rng)));
    }
    // safety
    const safe = h('div', { class: 'safe' }); wrap.append(safe);
    this.ibind(() => {
      const s = it.safety();
      if (!s) { safe.style.display = 'none'; return; }
      safe.style.display = '';
      safe.className = 'safe ' + (s.safe ? 'ok' : 'no');
      safe.textContent = s.safe ? `✅ Safe: ${Math.min(s.logs, 12).toFixed(1)}-log ${s.bug} reduction ${d.patho.mode === 'surface' ? '(surface — intact whole muscle is sterile inside)' : ''}` : `⚠️ ${s.logs.toFixed(1)} / ${s.target}-log ${s.bug} reduction ${d.patho.mode === 'surface' ? 'on the surface' : 'at the coldest point'}`;
    });
    // surfaces
    const faces = h('div', { class: 'faces' }); wrap.append(faces);
    this.ibind(() => {
      faces.innerHTML = '';
      it.faces.forEach((f, k) => {
        const role = it.faceRole(k); const arrow = role === 'down' ? '⬇' : role === 'up' ? '⬆' : '↔';
        const nm = it.isRadial() ? `S${k + 1}` : (k === 0 ? 'A' : 'B');
        faces.append(h('span', { title: `Surface ${nm} (${role}) · crust ${crustLabel(faceBrown(it, k), it.faceState[k].char)}` }, `${arrow}${nm} ${fmtT(it.T[f.node])}`));
      });
    });
    // actions
    const acts = h('div', { class: 'actions' });
    const L = it.location?.type;
    acts.append(this.ibtn(it.isRadial() ? '🔄 Turn' : '🔃 Flip', () => a.action('flip')));
    if (L === 'pan') acts.append(this.ibtn('🥄 Baste', () => a.action('baste'), 'btn', 'Spoon hot fat over the top'));
    if (L === 'grill') acts.append(this.ibtn(it.zone === 'indirect' ? '→ Direct' : '→ Indirect', () => a.action('zone')));
    if (L === 'grill' || L === 'oven') acts.append(this.ibtn(it.wrapped ? 'Unwrap foil' : '🥡 Wrap in foil', () => a.action('wrap')));
    if (it.salted === null) acts.append(this.ibtn('🧂 Salt', () => a.action('salt')));
    const mv = h('select', { onchange: (e) => { if (e.target.value) a.moveTo(it, e.target.value); e.target.value = ''; } }, h('option', { value: '' }, 'Move to…'));
    for (const v of W.vessels()) if (v !== it.location) mv.append(h('option', { value: v.uid }, W.vesselLabel(v)));
    acts.append(mv);
    if (L !== 'board') acts.append(this.ibtn('🔪 Rest', () => a.moveTo(it, W.board.uid)));
    acts.append(this.ibtn('🍽️ Serve', () => a.serve(it), 'btn primary'));
    acts.append(this.ibtn('🗑', () => a.discard(it), 'btn danger', 'Discard'));
    wrap.append(acts);
    // probe
    const pv = h('b'); const probe = h('input', { type: 'range', min: 0, max: 1, step: 0.01 }); probe.value = this.probe;
    probe.oninput = () => { this.probe = +probe.value; };
    wrap.append(h('div', { class: 'probe' }, '🌡️ Probe', probe, pv));
    this.ibind(() => { pv.textContent = fmtT(it.tempAtDepth(this.probe), 1); });
    // cross-section
    wrap.append(h('div', { class: 'sec' }, 'Cross-section'));
    const cs = h('canvas', { width: 600, height: it.isRadial() ? 260 : 200 }); wrap.append(cs);
    // profile
    wrap.append(h('div', { class: 'sec' }, it.isRadial() ? 'Temperature: centre → surface' : 'Temperature through thickness'));
    const pr = h('canvas', { width: 600, height: 220 }); wrap.append(pr);
    wrap.append(h('div', { class: 'legend', html: '<span><i style="background:#ff9a3c"></i>now</span><span><i style="background:#ff4d6a"></i>peak</span><span><i style="background:#5fd4ff"></i>boiling pt</span><span><i style="background:rgba(86,214,138,.6)"></i>target</span>' }));
    wrap.append(h('div', { class: 'sec' }, 'History'));
    const hi = h('canvas', { width: 600, height: 220 }); wrap.append(hi);
    wrap.append(h('div', { class: 'legend', html: '<span><i style="background:#ff9a3c"></i>core</span><span><i style="background:#ff4d4d"></i>surface A/S1</span><span><i style="background:#ffd166"></i>surface B</span><span><i style="background:#8a8f99"></i>cooking medium</span>' }));
    // stats
    wrap.append(h('div', { class: 'sec' }, 'Chemistry & physics'));
    const stats = h('div'); wrap.append(stats);
    let tick = 0;
    this.ibind(() => {
      if ((tick++ % 3) !== 0) return;
      this.drawSection(cs, it); this.drawProfile(pr, it); this.drawHistory(hi, it);
      stats.innerHTML = '';
      for (const s of this.statsFor(it)) {
        stats.append(h('div', { class: 'stat', title: s.tip || '' }, h('span', {}, s.name), h('div', { class: 'bar' }, h('div', { style: `width:${clamp(s.frac, 0, 1) * 100}%;background:${s.color || '#ff9a3c'}` })), h('span', { class: 'v' }, s.val)));
      }
    });
  }
  ibtn(label, fn, cls = 'btn', title) { return h('button', { class: cls, title, onclick: fn }, label); }

  statsFor(it) {
    const d = it.def; const S = [];
    const brown = it.faceState.map((f, k) => faceBrown(it, k));
    const names = it.isRadial() ? brown.map((_, k) => `S${k + 1}`) : ['A', 'B'];
    brown.forEach((b, k) => S.push({ name: `Crust ${names[k]}`, frac: b / 6, val: crustLabel(b, it.faceState[k].char), color: '#c8742a', tip: 'Maillard reaction + caramelisation progress (Arrhenius kinetics, needs a dry surface above ~140 °C)' }));
    const ch = Math.max(...it.faceState.map((f) => f.char));
    if (ch > 0.02) S.push({ name: 'Char (pyrolysis)', frac: ch, val: ch.toFixed(2), color: '#333' });
    const mk = Math.max(...it.faceState.map((f) => f.mark));
    if (mk > 0.05) S.push({ name: 'Grill marks', frac: mk / 3, val: mk.toFixed(1), color: '#7a3d12' });
    if (it.kind !== 'pasta') S.push({ name: 'Water retained', frac: it.waterRetained(), val: `${(it.waterRetained() * 100).toFixed(0)}%`, color: '#5fd4ff', tip: 'Proteins contract as they denature and squeeze water out; surfaces evaporate it.' });
    S.push({ name: 'Weight change', frac: Math.abs(it.weightLoss()) * 2, val: `${it.weightLoss() > 0 ? '−' : '+'}${Math.abs(it.weightLoss() * 100).toFixed(1)}%`, color: '#8aa0b8' });
    const film = it.faceState.reduce((s, f) => s + f.film, 0) * 1000;
    S.push({ name: 'Surface moisture', frac: film / 4, val: `${film.toFixed(2)} g`, color: '#7fc6e6', tip: 'A wet surface cannot rise above the boiling point — no browning until it evaporates.' });
    if (it.kind === 'meat') {
      S.push({ name: 'Myosin denatured', frac: it.avg(it.myos), val: `${(it.avg(it.myos) * 100).toFixed(0)}%`, color: '#e2a3a3', tip: 'Myosin denatures ~50 °C (40 °C in fish): meat firms up.' });
      S.push({ name: 'Myoglobin (colour)', frac: it.avg(it.myo), val: `${(it.avg(it.myo) * 100).toFixed(0)}%`, color: '#b06a5a', tip: 'Myoglobin denaturation turns red → pink → grey-brown (55–75 °C).' });
      S.push({ name: 'Actin denatured', frac: it.avg(it.act), val: `${(it.avg(it.act) * 100).toFixed(0)}%`, color: '#a88', tip: 'Actin denatures ~66–73 °C: meat turns tough and dry.' });
      if (d.collagen > 0.2) S.push({ name: 'Collagen → gelatin', frac: it.gelatinised(), val: `${(it.gelatinised() * 100).toFixed(0)}%`, color: '#e8c56a', tip: 'Slow hydrolysis above ~60 °C, fast near 90 °C: tough cuts turn silky.' });
      if (it.fat0 > 0.002) S.push({ name: 'Fat rendered', frac: it.fatRendered(), val: `${(it.fatRendered() * 100).toFixed(0)}%`, color: '#f2d27a' });
      if (it.smokeRing > 0.1) S.push({ name: 'Smoke ring', frac: it.smokeRing / 10, val: `${it.smokeRing.toFixed(1)} mm`, color: '#d24a5a', tip: 'NO₂ in smoke binds myoglobin while the surface is below ~60 °C.' });
    }
    if (it.kind === 'egg') {
      const y = it.avg(it.yolk, (i) => it.yolkPart[i]); const w = it.avg(it.white, (i) => !it.yolkPart[i]);
      S.push({ name: 'White set', frac: w, val: `${(w * 100).toFixed(0)}%`, color: '#eee', tip: 'Ovotransferrin sets ~62 °C, ovalbumin ~80 °C.' });
      S.push({ name: 'Yolk set', frac: y, val: `${(y * 100).toFixed(0)}%`, color: '#ffb020', tip: 'Yolk thickens from ~65 °C and sets by ~70 °C.' });
    }
    if (it.kind === 'veg' || it.kind === 'pasta') {
      S.push({ name: 'Firmness', frac: it.firmness(), val: `${(it.firmness() * 100).toFixed(0)}%`, color: '#9bd37a', tip: 'Pectin in cell walls breaks down (β-elimination) above ~80 °C.' });
      if (d.chloro) S.push({ name: 'Chlorophyll', frac: it.avg(it.chl), val: `${(it.avg(it.chl) * 100).toFixed(0)}%`, color: '#3fa34d', tip: 'Converts to olive pheophytin with time and heat.' });
      if (d.starch) S.push({ name: 'Starch gelatinised', frac: it.avg(it.starch), val: `${(it.avg(it.starch) * 100).toFixed(0)}%`, color: '#efe0b0' });
      if (it.kind === 'pasta') { const hh = it.avg(it.mw) / it.avg(it.mwSat); S.push({ name: 'Hydration', frac: hh, val: `${(hh * 100).toFixed(0)}%`, color: '#5fd4ff' }); }
      if (d.id === 'fries') S.push({ name: 'Oil absorbed', frac: it.oilAbsorbed / it.mass0 * 5, val: `${(it.oilAbsorbed / it.mass0 * 100).toFixed(1)}%`, color: '#e3c25a' });
    }
    S.push({ name: 'Crust depth', frac: it.crustDepth() / 2, val: `${it.crustDepth().toFixed(2)} mm`, color: '#9a5a2a', tip: 'Dehydrated surface layer (evaporation front).' });
    if (it.bagJuice) S.push({ name: 'Juice in bag', frac: it.bagJuice / it.mass0 * 5, val: `${(it.bagJuice * 1000 * it.count).toFixed(0)} g`, color: '#c45' });
    return S;
  }

  // colour of a node for the cross-section
  nodeColor(it, i) {
    const c = it.def.colors;
    if (it.kind === 'meat') {
      const m = it.myo[i];
      let col = m < 0.5 ? lerp3(c.raw, c.mid, m / 0.5) : lerp3(c.mid, c.done, (m - 0.5) / 0.5);
      if (it.mf[i] / Math.max(1e-9, it.mw[i] + it.mp[i] + it.mf[i]) > 0.25) col = lerp3(col, c.fatDone, 0.6);
      const dry = 1 - it.mw[i] / Math.max(1e-12, it.mw0[i]);
      return lerp3(col, [0.45, 0.28, 0.15], clamp(dry * 1.3, 0, 0.8));
    }
    if (it.kind === 'egg') {
      if (it.yolkPart[i]) return lerp3([1.0, 0.6, 0.08], [1.0, 0.86, 0.45], clamp(it.yolk[i] * 1.1, 0, 1));
      return lerp3([0.78, 0.8, 0.7], [0.99, 0.98, 0.95], clamp(it.white[i] * 1.2, 0, 1));
    }
    if (it.kind === 'pasta') return lerp3([0.95, 0.82, 0.55], [0.99, 0.95, 0.8], clamp(it.mw[i] / it.mwSat[i], 0, 1));
    const cook = clamp((1 - it.firm[i]) * 1.6, 0, 1);
    let col = lerp3(c.raw, c.done, cook);
    if (it.def.chloro) col = lerp3(col, c.olive || [0.45, 0.48, 0.2], (1 - it.chl[i]) * 0.9);
    if (it.def.starch) col = lerp3(col, [0.98, 0.95, 0.85], it.starch[i] * 0.25);
    return col;
  }
  brownColor(b, ch) {
    let c = b < 1 ? lerp3([0.85, 0.62, 0.3], [0.5, 0.27, 0.1], b) : lerp3([0.5, 0.27, 0.1], [0.22, 0.11, 0.05], clamp((b - 1) / 2.5, 0, 1));
    return lerp3(c, [0.04, 0.03, 0.02], clamp(ch, 0, 1));
  }

  drawSection(cv, it) {
    const ctx = cv.getContext('2d'); const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    const img = ctx.createImageData(W, H); const D = img.data;
    const pad = 16;
    if (!it.isRadial()) {
      const N = it.N; const t = it.thickness; const w = it.def.dims.w;
      const hPix = clamp((t / w) * (W - 2 * pad) * 1.6, 40, H - 2 * pad);
      const x0 = pad, x1 = W - pad, y0 = (H - hPix) / 2, y1 = y0 + hPix;
      const down = it.orient; // face index at the bottom
      const cols = [];
      for (let i = 0; i < N; i++) cols.push(this.nodeColor(it, i));
      const bA = this.brownColor(faceBrown(it, 0), it.faceState[0].char), bB = this.brownColor(faceBrown(it, 1), it.faceState[1].char);
      const crustPx = clamp(it.crustDepth() / (t * 1000) * hPix, 1.5, hPix * 0.2);
      for (let y = Math.floor(y0); y < y1; y++) {
        let fy = (y - y0) / hPix; // 0 top → 1 bottom
        // node index: bottom of image = face 'down'
        let pos = down === 0 ? (1 - fy) : fy; // 0 at face 0
        for (let x = x0; x < x1; x++) {
          const fx = (x - x0) / (x1 - x0);
          // rounded corners
          const cr = Math.min(hPix * 0.35, 30);
          const dxc = Math.max(0, Math.max(x0 + cr - x, x - (x1 - cr))), dyc = Math.max(0, Math.max(y0 + cr - y, y - (y1 - cr)));
          if (dxc * dxc + dyc * dyc > cr * cr) continue;
          // edges cook like surfaces: effective depth = min(distance to face, distance to side edge scaled)
          const edgeDist = Math.min(fx, 1 - fx) * (w / t);
          let p = pos;
          const toFace = Math.min(pos, 1 - pos);
          if (edgeDist < toFace) p = pos < 0.5 ? edgeDist : 1 - edgeDist;
          const fi = clamp(p, 0, 1) * (N - 1); const a = Math.floor(fi), b = Math.min(N - 1, a + 1), f = fi - a;
          let c = lerp3(cols[a], cols[b], f);
          const dTop = y - y0, dBot = y1 - y;
          const topFace = down === 0 ? 1 : 0;
          if (dTop < crustPx) c = lerp3(c, topFace === 0 ? bA : bB, clamp(faceBrown(it, topFace) * 0.8, 0, 1) * (1 - dTop / crustPx * 0.5));
          if (dBot < crustPx) c = lerp3(c, down === 0 ? bA : bB, clamp(faceBrown(it, down) * 0.8, 0, 1) * (1 - dBot / crustPx * 0.5));
          const n = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
          const k = (y * W + x) * 4;
          D[k] = clamp(c[0] * (0.96 + 0.06 * n), 0, 1) * 255; D[k + 1] = clamp(c[1] * (0.96 + 0.06 * n), 0, 1) * 255; D[k + 2] = clamp(c[2] * (0.96 + 0.06 * n), 0, 1) * 255; D[k + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '20px sans-serif';
      ctx.fillText(down === 0 ? 'B ⬆' : 'A ⬆', W - 70, y0 - 2 > 20 ? y0 - 4 : 22);
      ctx.fillText(down === 0 ? 'A ⬇' : 'B ⬇', W - 70, Math.min(H - 4, y1 + 22));
      ctx.fillText(`${(t * 1000).toFixed(0)} mm`, 8, 22);
      // probe marker
      const py = down === 0 ? y1 - this.probe * hPix : y0 + this.probe * hPix;
      ctx.strokeStyle = '#5fd4ff'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(x0, py); ctx.lineTo(x0 + (x1 - x0) * 0.5, py); ctx.stroke(); ctx.setLineDash([]);
    } else {
      const cx = W / 2, cy = H / 2, R = H / 2 - 12;
      const Nr = it.Nr; const K = it.K;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const dx = x - cx, dy = y - cy; const r = Math.hypot(dx, dy) / R;
        if (r > 1) continue;
        const ri = r * (Nr - 1);
        let c;
        // sector angle (screen: down = sector 'orient')
        let ang = Math.atan2(dx, dy); if (ang < 0) ang += Math.PI * 2;
        const sec = ((Math.round(ang / (Math.PI * 2 / K)) % K) + it.orient) % K;
        const sNode = it.faces[sec].node;
        if (ri >= Nr - 2) { const f = clamp(ri - (Nr - 2), 0, 1); c = lerp3(this.nodeColor(it, Nr - 2), this.nodeColor(it, sNode), f); }
        else { const a = Math.floor(ri), f = ri - a; c = lerp3(this.nodeColor(it, a), this.nodeColor(it, a + 1), f); }
        const crust = 1 - r;
        if (crust < 0.06) c = lerp3(c, this.brownColor(faceBrown(it, sec), it.faceState[sec].char), clamp(faceBrown(it, sec) * 0.8, 0, 1));
        const k = (y * W + x) * 4; D[k] = c[0] * 255; D[k + 1] = c[1] * 255; D[k + 2] = c[2] * 255; D[k + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '20px sans-serif'; ctx.fillText(`⌀ ${(it.def.dims.r * 2000).toFixed(0)} mm`, 8, 22);
      ctx.fillText('⬇ down', cx - 34, H - 2);
      ctx.strokeStyle = '#5fd4ff'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.arc(cx, cy, Math.max(2, (1 - this.probe * 2) * R), 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
  }

  axes(ctx, W, H, padL, padB, ymin, ymax, xlab) {
    ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = '18px sans-serif'; ctx.lineWidth = 1;
    const steps = 5;
    for (let i = 0; i <= steps; i++) {
      const v = ymin + (ymax - ymin) * i / steps; const y = H - padB - (H - padB - 10) * i / steps;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - 6, y); ctx.stroke();
      ctx.fillText(fmtT(v), 4, y + 6);
    }
    if (xlab) ctx.fillText(xlab, W / 2 - 40, H - 4);
  }
  drawProfile(cv, it) {
    const ctx = cv.getContext('2d'); const W = cv.width, H = cv.height; ctx.clearRect(0, 0, W, H);
    const padL = 74, padB = 26;
    const pts = []; const pk = [];
    const M = 40;
    const peakAt = (x) => {
      if (!it.isRadial()) { const p = x * (it.N - 1); const a = Math.floor(p), b = Math.min(it.N - 1, a + 1); return it.Tpeak[a] + (it.Tpeak[b] - it.Tpeak[a]) * (p - a); }
      const r = clamp(1 - 2 * x, 0, 1) * (it.Nr - 1); const a = Math.min(Math.floor(r), it.Nr - 2); const b = Math.min(a + 1, it.Nr - 2);
      return it.Tpeak[a] + (it.Tpeak[b] - it.Tpeak[a]) * (r - a);
    };
    for (let k = 0; k <= M; k++) {
      const x = it.isRadial() ? 0.5 - (k / M) * 0.5 : k / M;
      pts.push(it.tempAtDepth(x)); pk.push(peakAt(x));
    }
    const ymax = Math.max(80, ...pts, ...pk) + 5; const ymin = Math.min(0, ...pts) - 2;
    this.axes(ctx, W, H, padL, padB, ymin, ymax, it.isRadial() ? 'centre → surface' : 'side A → side B');
    const X = (k) => padL + (W - padL - 8) * k / M; const Y = (v) => H - padB - (H - padB - 10) * (v - ymin) / (ymax - ymin);
    // target band
    const sp = it.def.species;
    const tg = sp && TARGETS[sp === 'fish' ? 'fish' : sp]?.[it.target];
    if (tg) { ctx.fillStyle = 'rgba(86,214,138,.16)'; ctx.fillRect(padL, Y(tg[1]), W - padL - 8, Y(tg[0]) - Y(tg[1])); }
    const Tb = this.world.Tb;
    ctx.strokeStyle = '#5fd4ff'; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(padL, Y(Tb)); ctx.lineTo(W - 8, Y(Tb)); ctx.stroke(); ctx.setLineDash([]);
    const line = (arr, col, w, dash) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.beginPath(); arr.forEach((v, k) => (k ? ctx.lineTo(X(k), Y(v)) : ctx.moveTo(X(k), Y(v)))); ctx.stroke(); ctx.setLineDash([]); };
    line(pk, '#ff4d6a', 2, [5, 5]); line(pts, '#ff9a3c', 3.5);
  }
  drawHistory(cv, it) {
    const ctx = cv.getContext('2d'); const W = cv.width, H = cv.height; ctx.clearRect(0, 0, W, H);
    const hs = it.history; if (hs.length < 2) return;
    const padL = 74, padB = 26;
    const t0 = hs[0].t, t1 = hs[hs.length - 1].t;
    let ymax = 60, ymin = 0;
    for (const p of hs) { ymax = Math.max(ymax, p.core, p.s0, p.s1, Math.min(p.env ?? 0, 320)); ymin = Math.min(ymin, p.core, p.s0, p.s1); }
    ymax += 5;
    this.axes(ctx, W, H, padL, padB, ymin, ymax, `${fmtDur(t1 - t0)}`);
    const X = (t) => padL + (W - padL - 8) * (t - t0) / Math.max(1, t1 - t0); const Y = (v) => H - padB - (H - padB - 10) * (clamp(v, ymin, ymax) - ymin) / (ymax - ymin);
    const line = (key, col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); let started = false; for (const p of hs) { if (p[key] === null || p[key] === undefined) { started = false; continue; } const x = X(p.t), y = Y(p[key]); if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y); } ctx.stroke(); };
    line('env', '#8a8f99', 2); line('s1', '#ffd166', 2); line('s0', '#ff4d4d', 2); line('core', '#ff9a3c', 3.5);
  }

  soupInspector(wrap, v) {
    $('#insp-title').textContent = '🍲 Pot contents';
    const W = this.world;
    const stats = h('div'); wrap.append(stats);
    this.ibind(() => {
      const s = v.soup; const L = Math.max(0.05, v.mL);
      const rows = [
        ['Liquid', `${v.mL.toFixed(2)} L`, v.mL / v.p.cap],
        ['Temperature', fmtT(v.T, 1), v.T / 100],
        ['Boiling point', fmtT(v.boilPoint(W), 1), 0],
        ['Flavour', (s.flavor / L * 10).toFixed(2), s.flavor / L * 10 / 3],
        ['Salt', `${(v.salt / L * 100).toFixed(2)}%`, v.salt / L * 100 / 1.5],
        ['Body (gelatin)', (s.gelatin / L * 100).toFixed(2), s.gelatin / L * 100 / 3],
        ['Cloudiness', (s.emulsified * 40 / L).toFixed(2), s.emulsified * 40 / L],
        ['Starch (thickness)', (s.starch / L * 100).toFixed(2), s.starch / L * 10],
      ];
      stats.innerHTML = '';
      for (const [n, val, f] of rows) stats.append(h('div', { class: 'stat' }, h('span', {}, n), h('div', { class: 'bar' }, h('div', { style: `width:${clamp(f, 0, 1) * 100}%;background:#ff9a3c` })), h('span', { class: 'v' }, val)));
    });
    wrap.append(h('div', { class: 'sec' }, 'Notes'));
    wrap.append(h('div', { class: 'empty', html: 'Flavour compounds diffuse out of ingredients faster when hot. Bones and collagen-rich meat need hours to release gelatin (body). A <b>rolling boil</b> emulsifies fat → cloudy stock; a lid traps steam and slows reduction. Salt concentrates as water evaporates.' }));
    wrap.append(h('div', { class: 'actions' }, this.ibtn('🍲 Serve soup', () => this.app.serveSoup(v), 'btn primary')));
  }

  // ------------------------------------------------------------------ toasts & modals
  toast(msg, level = 'info', time) {
    const t = h('div', { class: `toast ${level}` }, h('span', { class: 'tm' }, fmtTime(time ?? this.world.time)), msg);
    const box = $('#toasts'); box.prepend(t);
    while (box.children.length > 4) box.lastChild.remove();
    setTimeout(() => { t.style.transition = 'opacity .5s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 600); }, level === 'warn' || level === 'danger' ? 7000 : 4500);
    this.log.push({ msg, level, time });
  }
  modal(node) {
    const c = $('#modal-content'); c.innerHTML = ''; c.append(node); $('#modal').classList.remove('hidden');
  }
  closeModal() { $('#modal').classList.add('hidden'); }

  showScore(title, res, extra) {
    const stars = Math.round(res.score / 20);
    const col = (s) => (s >= 80 ? '#56d68a' : s >= 55 ? '#ffc04d' : '#ff5c5c');
    const parts = h('div', { class: 'score-parts' });
    for (const p of res.parts) parts.append(h('span', {}, p.name), h('div', { class: 'bar' }, h('div', { style: `width:${p.score}%;background:${col(p.score)}` })), h('span', {}, p.score));
    this.modal(h('div', {},
      h('h2', {}, title),
      h('div', { style: 'display:flex;align-items:center;gap:18px' }, h('div', { class: 'score', style: `color:${col(res.score)}` }, res.score), h('div', {}, h('div', { class: 'stars' }, '★'.repeat(stars) + '☆'.repeat(5 - stars)), h('div', { class: 'muted' }, res.doneness || ''))),
      extra || '',
      parts,
      res.notes.length ? h('div', {}, h('h3', {}, 'Critique'), h('ul', {}, ...res.notes.map((n) => h('li', {}, n)))) : h('p', {}, 'Nothing to criticise — beautifully cooked!'),
    ));
  }

  showSettings() {
    const W = this.world;
    const row = (label, min, max, step, get, set, fmt) => {
      const v = h('span'); const inp = h('input', { type: 'range', min, max, step }); inp.value = get();
      const upd = () => { v.textContent = fmt(get()); };
      inp.oninput = () => { set(+inp.value); upd(); }; upd();
      return [h('span', {}, label), inp, v];
    };
    const bp = h('p', { class: 'muted' });
    const updBp = () => { bp.textContent = `Water boils at ${fmtT(W.Tb, 1)} here. At altitude, lower air pressure lowers the boiling point — pasta and boiled eggs take longer, and braises cook cooler.`; };
    updBp();
    this.modal(h('div', {}, h('h2', {}, '⚙️ Environment'),
      h('div', { class: 'settings-grid' },
        ...row('Altitude', 0, 4500, 50, () => W.altitude, (x) => { W.altitude = x; W.recompute(); updBp(); }, (x) => `${x} m`),
        ...row('Room temperature', 5, 40, 1, () => W.ambient, (x) => { W.ambient = x; W.recompute(); }, (x) => fmtT(x)),
        ...row('Humidity', 0.1, 0.95, 0.05, () => W.humidity, (x) => { W.humidity = x; W.recompute(); }, (x) => `${Math.round(x * 100)}%`),
      ), bp,
      h('p', { class: 'muted' }, 'Humidity changes how fast surfaces dry (evaporative cooling) — dry air means faster crust formation and a stronger wet-bulb effect.')));
  }

  showHelp() {
    this.modal(h('div', { html: `
<h2>🔥 Hearth — how it works</h2>
<p>Every piece of food is a little <b>finite-volume heat & mass-transfer model</b>: it's divided into layers (slabs) or shells (cylinders &amp; spheres, with the outer shell split into 4 sectors so a sausage browns where it touches the pan). Each layer tracks temperature plus the mass of water, fat, protein, carbohydrate and minerals; heat capacity and conductivity are recomputed from that composition every step (dry crust insulates, frozen food conducts better and needs latent heat to thaw).</p>
<h3>Heat in</h3>
<ul>
<li><b>Contact conduction</b> from pans, sheet trays and grill bars (fat in the pan improves contact).</li>
<li><b>Convection</b> from air (still oven vs. convection fan vs. closed grill lid) and liquids (simmer vs. rolling boil vs. deep-fry oil).</li>
<li><b>Radiation</b> (Stefan–Boltzmann) from glowing coals, broiler elements and hot oven walls.</li>
<li>Pans, pots, ovens and grills are lumped thermal masses: cold food cools a thin pan more than cast iron, a thermostat cycles the oven element, charcoal burns down depending on vents and lid.</li>
</ul>
<h3>Water</h3>
<p>As proteins denature they squeeze water to the surface. A wet surface <b>can't exceed the boiling point</b> (it evaporates instead), so no browning happens until it dries — that's why you pat steaks dry and don't crowd the pan. Evaporative cooling also causes <b>the stall</b> when smoking brisket. The boiling point follows your altitude (⚙️).</p>
<h3>Chemistry</h3>
<ul>
<li><b>Maillard reaction &amp; caramelisation</b> — Arrhenius kinetics on dry surfaces; <b>pyrolysis</b> (burning) above ~200 °C.</li>
<li><b>Protein denaturation</b> — myosin (~50 °C), myoglobin colour (red → pink → grey), actin (~70 °C, toughening). Egg white &amp; yolk proteins set at their own temperatures.</li>
<li><b>Collagen → gelatin</b> — slow hydrolysis that makes brisket, bones &amp; drumsticks silky after hours near 90 °C.</li>
<li><b>Fat rendering</b> — drips into the pan, or onto coals causing <b>flare-ups</b>.</li>
<li><b>Pectin breakdown</b> softens vegetables; <b>chlorophyll</b> turns olive; <b>starch gelatinises</b>; pasta <b>hydrates by diffusion</b>.</li>
<li><b>Food safety</b> — pathogen log-reductions by D/z-values (USDA style): chicken is safe at 74 °C instantly or at 60 °C after ~35 min. Whole-muscle steak only needs a sterile surface; burgers must be cooked through.</li>
<li><b>Smoke</b> sticks to cool, moist surfaces; a smoke ring forms until the surface passes ~60 °C.</li>
</ul>
<h3>Experiments to try</h3>
<ul>
<li><b>Reverse sear</b> vs. hot sear: thick ribeye in a 120 °C oven then a ripping-hot cast-iron pan. Compare the grey band in the cross-section.</li>
<li><b>Flip often</b>: flipping every 30 s cooks faster and more evenly than once.</li>
<li><b>6½-minute egg</b> from the fridge into boiling water → jammy yolk. Try it at 3,000 m altitude.</li>
<li><b>Crowded pan</b>: add lots of mushrooms to a small pan and watch the juices pool and the browning stall.</li>
<li><b>Brisket</b>: smoke it at 110–130 °C dome temperature, watch for the stall, then wrap in foil.</li>
<li><b>Double-fried fries</b>: 160 °C blanch, rest, then 190 °C for crunch. Notice the oil temperature crash when you add them.</li>
<li><b>Sous-vide chicken</b> at 62 °C: safe after the hold time, yet juicier than 74 °C.</li>
<li><b>Carry-over</b>: pull a steak and watch the core keep rising on the board.</li>
</ul>
<h3>Controls</h3>
<p>Drag to orbit, scroll/pinch to zoom. Click food to inspect. <b>Space</b> pause, <b>F</b> flip, <b>1–5</b> stations. Use the speed buttons to fast-forward time (up to 600×).</p>
<p class="muted">Models are simplified and calibrated to be plausible, not lab-exact. Always use a real thermometer and official food-safety guidance in a real kitchen.</p>` }));
  }
}
