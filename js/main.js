import * as THREE from 'three';
import { World } from './sim/world.js';
import { createScene, CAMERAS } from './render/scene.js';
import { Particles } from './render/particles.js';
import { VesselViz } from './render/vesselviz.js';
import { UI } from './ui.js';
import { KitchenAudio } from './audio.js';
import { scoreItem, scoreSoup } from './sim/assess.js';
import { clamp, fmtT } from './sim/physics.js';

class App {
  constructor() {
    this.world = new World();
    this.station = 'stove';
    this.speed = 1; this.lastSpeed = 1;
    this.selected = null;
    this.stoveVessel = this.world.burners[0].vessel;
    this.activeVessel = this.stoveVessel;
    this.grillZone = 'direct';
    this.acc = 0; this.perfNote = '';
    this.simRate = [];
  }

  init() {
    const view = document.getElementById('view');
    this.view = createScene(view);
    this.particles = new Particles(this.view.scene);
    this.vviz = new VesselViz(this.view.scene, this.view.refs, this.world, this.particles);
    this.ui = new UI(this); this.ui.init();
    this.audio = new KitchenAudio();
    this.world.on((type, data) => {
      if (type === 'add') this.vviz.addFood(data);
      else if (type === 'remove') this.vviz.removeFood(data);
      else if (type === 'notify') this.ui.toast(data.msg, data.level, data.time);
    });
    this.setupPicking();
    this.camTween = null;
    this.last = performance.now();
    this.ui.tick();
    requestAnimationFrame(() => this.frame());
    setTimeout(() => {
      document.getElementById('loading').classList.add('done');
      this.ui.toast('Welcome! Turn up the front-left burner, add some oil, let the pan heat, then add a steak from the pantry.', 'good', 0);
    }, 300);
  }

  // ------------------------------------------------------------------ state changes
  setStation(id) {
    this.station = id;
    const c = CAMERAS[id];
    this.camTween = { t: 0, fromP: this.view.camera.position.clone(), fromT: this.view.controls.target.clone(), toP: new THREE.Vector3(...c.pos), toT: new THREE.Vector3(...c.target) };
    this.activeVessel = this.stationVessel();
    if (this.selected && !this.stationHas(this.selected)) this.selected = null;
  }
  stationHas(it) {
    const v = it.location; if (!v) return false;
    if (this.station === 'stove') return !!this.world.burnerOf(v);
    return v === this.stationVessel();
  }
  stationVessel() {
    const W = this.world;
    switch (this.station) {
      case 'stove': return (this.stoveVessel && W.burnerOf(this.stoveVessel)) ? this.stoveVessel : (W.burners.find((b) => b.vessel)?.vessel || null);
      case 'oven': return W.oven;
      case 'grill': return W.grill;
      case 'bath': return W.bath;
      default: return W.board;
    }
  }
  setActiveVessel(v) { this.activeVessel = v; if (this.world.burnerOf(v)) this.stoveVessel = v; }
  setCookware(burner, kind) {
    const wasActive = this.activeVessel === burner.vessel;
    const v = this.world.setCookware(burner, kind === 'none' ? null : kind);
    if (wasActive || !this.activeVessel || !this.world.vessels().includes(this.activeVessel)) this.setActiveVessel(v || this.stationVessel());
    if (v && v.type === 'pot' && v.liquid === 'oil') this.ui.toast('🛢️ Deep-fry pot filled with 2.5 L of oil. Heat it to 160–190 °C before frying.', 'info');
  }
  setSpeed(s) { if (s > 0) this.lastSpeed = s; this.speed = s; }
  toggleSound() { if (this.audio.enabled) this.audio.stop(); else this.audio.start(); return this.audio.enabled; }

  cannotAdd(def) {
    const v = this.activeVessel;
    if (!v) return 'Pick cookware first';
    if (def.onlyLiquid && !(v.type === 'pot' && v.liquid === 'water')) return 'Needs a pot of boiling water';
    if (v.type === 'pot' && v.mL < 0.05) return 'The pot is empty';
    return null;
  }
  addFood(def, startTemp, salt) {
    const why = this.cannotAdd(def);
    if (why) { this.ui.toast(`Can't add ${def.name}: ${why}.`, 'warn'); return; }
    const v = this.activeVessel;
    const it = this.world.addFood(def, v, { startTemp, salted: salt && (def.kind === 'meat' || def.kind === 'veg') && def.id !== 'bones' });
    if (it.salted !== null) it.saltAge = 0;
    if (v.type === 'grill') it.zone = this.grillZone;
    it._cookedIn = v.type;
    this.select(it);
    if (this.ui.mobile) this.ui.nudgeTab('inspector');
    if (v.type === 'pan' && v.T < 120 && def.kind === 'meat') this.ui.toast(`The pan is only ${fmtT(v.T)} — meat will stick and steam rather than sear. Preheat longer next time.`, 'warn');
    if (v.type === 'pan' && v.crowding() > 1.05) this.ui.toast('The pan is overcrowded: pieces can\'t contact the metal and the trapped steam stops browning.', 'warn');
    if (v.type === 'grill' && v.coal < 0.2) this.ui.toast('There\'s no lit charcoal yet — add a chimney of coals.', 'warn');
    if (v.type === 'oven' && v.set === 0) this.ui.toast('The oven is off — set a temperature.', 'warn');
    if (v.type === 'bath' && v.set === 0) this.ui.toast('Set the sous-vide bath temperature.', 'warn');
  }
  select(it) { this.selected = it; }
  action(name) {
    const it = this.selected; if (!it) return;
    if (name === 'flip') it.flip();
    else if (name === 'baste') { it.basteTimer = 20; if (it.location.fatMass < 0.01) this.ui.toast('Not enough fat in the pan to baste — add butter.', 'warn'); }
    else if (name === 'salt') { it.salted = 0; it.saltAge = 0; this.ui.toast(`🧂 Salted the ${it.name.toLowerCase()}. Salt draws moisture out at first, then it is reabsorbed after ~40 min (dry-brining).`, 'info'); }
    else if (name === 'zone') { it.zone = it.zone === 'indirect' ? 'direct' : 'indirect'; }
    else if (name === 'wrap') { it.wrapped = !it.wrapped; }
  }
  moveTo(it, uid) {
    const v = this.world.vessels().find((x) => x.uid === +uid); if (!v) return;
    if (it.def.onlyLiquid && !(v.type === 'pot' && v.liquid === 'water')) { this.ui.toast('Pasta can only go into a pot of water.', 'warn'); return; }
    if (v.type === 'pot' && v.mL < 0.05) { this.ui.toast('That pot is empty.', 'warn'); return; }
    // food coming out of liquid carries a wet surface
    const from = it.location;
    if (from && (from.type === 'pot' && from.liquid === 'water')) it.faceState.forEach((f, k) => { f.film = Math.max(f.film, 0.02 * (it.faces[k].area)); });
    if (from && from.type === 'pot' && from.liquid === 'oil') it.faceState.forEach((f) => { f.fat += 0.0005; });
    v.add(it);
    if (v.type === 'grill') it.zone = this.grillZone;
    if (v.type !== 'grill' && v.type !== 'oven') it.wrapped = false;
    it._cookedIn = (it._cookedIn || '') + ' ' + v.type;
    if (from && from.type === 'pot') it._lastPot = from;
  }
  serve(it) {
    if (it.location && it.location.type === 'pot') it._lastPot = it.location;
    const res = scoreItem(it, this.world);
    this.ui.showScore(`${it.def.icon} ${it.name}`, res);
    this.world.removeFood(it);
    if (this.selected === it) this.selected = null;
  }
  serveSoup(pot) {
    const res = scoreSoup(pot, this.world);
    const names = pot.items.map((i) => i.name).join(', ');
    this.ui.showScore('🍲 Soup', res, document.createTextNode(names ? `With ${names}.` : 'Just broth.'));
    for (const it of [...pot.items]) this.world.removeFood(it);
    pot.soup = { flavor: 0, gelatin: 0, fat: 0, emulsified: 0, starch: 0, color: [0, 0, 0], colorW: 0, browned: 0 };
    pot.salt = 0; pot.mL = Math.min(pot.p.cap * 0.7, pot.kind === 'stockpot' ? 5 : 1.8); pot.T = 15; pot.scorch = 0;
    this.selected = null;
  }
  discard(it) { this.world.removeFood(it); if (this.selected === it) this.selected = null; }
  toast(m, l) { this.ui.toast(m, l); }

  // ------------------------------------------------------------------ picking
  setupPicking() {
    const el = this.view.renderer.domElement; const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
    let down = null;
    el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
    el.addEventListener('pointerup', (e) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, this.view.camera);
      const hits = ray.intersectObjects(this.vviz.pickables(), false);
      for (const h of hits) {
        let o = h.object; while (o && !o.userData.item) o = o.parent;
        if (o) { this.select(o.userData.item); if (this.ui.mobile && this.ui.sheet !== 'inspector') this.ui.setSheet('inspector'); return; }
      }
      // click on cookware selects it as the target
      const pans = this.vviz.burnerMeshes.filter(Boolean);
      const ph = ray.intersectObjects(pans, true);
      if (ph.length) {
        let o = ph[0].object; while (o && !pans.includes(o)) o = o.parent;
        const i = this.vviz.burnerMeshes.indexOf(o);
        if (i >= 0 && this.world.burners[i].vessel) { this.setActiveVessel(this.world.burners[i].vessel); if (this.station !== 'stove') this.setStation('stove'); }
      } else this.select(null);
    });
  }

  // ------------------------------------------------------------------ main loop
  frame() {
    requestAnimationFrame(() => this.frame());
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    // simulation
    const t0 = performance.now();
    const step = this.speed >= 60 ? 0.5 : 0.25;
    this.acc += dt * this.speed;
    let simmed = 0;
    while (this.acc >= step) {
      this.world.step(step); this.acc -= step; simmed += step;
      if (performance.now() - t0 > 18) { break; }
    }
    if (this.acc > step * 8) { this.acc = 0; }
    this.simRate.push([dt, simmed]); if (this.simRate.length > 60) this.simRate.shift();
    const rt = this.simRate.reduce((a, b) => a + b[0], 0), st = this.simRate.reduce((a, b) => a + b[1], 0);
    const eff = rt > 0 ? st / rt : 0;
    this.perfNote = this.speed > 1 && eff < this.speed * 0.8 ? `CPU-limited ≈${eff.toFixed(0)}×` : '';
    // camera tween
    const cam = this.view.camera, ctl = this.view.controls;
    if (this.camTween) {
      const tw = this.camTween; tw.t = Math.min(1, tw.t + dt / 1.0);
      const e = tw.t < 0.5 ? 2 * tw.t * tw.t : 1 - Math.pow(-2 * tw.t + 2, 2) / 2;
      cam.position.lerpVectors(tw.fromP, tw.toP, e); ctl.target.lerpVectors(tw.fromT, tw.toT, e);
      if (tw.t >= 1) this.camTween = null;
    }
    ctl.update();
    // visuals
    this.applyView(dt);
    this.vviz.update(dt, this.speed, this.selected, this.activeVessel, this.station);
    this.particles.update(dt);
    this.view.renderer.render(this.view.scene, cam);
    // audio
    if (this.audio.enabled) this.audio.update(dt, this.soundLevels());
    // ui at ~8 Hz
    this.uiTimer = (this.uiTimer || 0) + dt;
    if (this.uiTimer > 0.12) { this.uiTimer = 0; this.ui.tick(); }
  }
  // On phones the panels cover part of the canvas: shift the projection centre onto the
  // uncovered area and widen the lens so the station still fits in the narrow view.
  applyView(dt) {
    const cam = this.view.camera, el = this.view.renderer.domElement;
    const W = el.clientWidth, H = el.clientHeight, D = Math.PI / 180, ins = this.viewInsets;
    let fov = 42, dx = 0, dy = 0;
    if (ins && W > 0 && H > 0) {
      const vw = Math.max(80, W - ins.l - ins.r), vh = Math.max(80, H - ins.t - ins.b);
      const f = Math.min(vw / (2 * Math.tan(31 * D)), vh / (2 * Math.tan(20 * D)));
      fov = clamp(2 * Math.atan(H / (2 * f)) / D, 30, 115);
      dx = (ins.r - ins.l) / 2; dy = (ins.b - ins.t) / 2;
    }
    const v = this.viewState || (this.viewState = { fov, dx, dy, W: 0, H: 0 });
    const k = 1 - Math.exp(-dt * 9);
    v.fov += (fov - v.fov) * k; v.dx += (dx - v.dx) * k; v.dy += (dy - v.dy) * k;
    if (Math.abs(fov - v.fov) < 0.01) v.fov = fov;
    if (Math.abs(dx - v.dx) < 0.1) v.dx = dx;
    if (Math.abs(dy - v.dy) < 0.1) v.dy = dy;
    const key = `${v.fov.toFixed(3)}|${v.dx.toFixed(1)}|${v.dy.toFixed(1)}|${W}|${H}`;
    if (key !== v.key) {
      v.key = key;
      cam.fov = v.fov;
      if (Math.abs(v.dx) > 0.5 || Math.abs(v.dy) > 0.5) cam.setViewOffset(W, H, v.dx, v.dy, W, H);
      else { cam.clearViewOffset(); cam.aspect = W / H; }
      cam.updateProjectionMatrix();
    }
    this.particles.setScale(el.height * Math.tan(21 * D) / Math.tan(v.fov * D / 2));
  }
  soundLevels() {
    const W = this.world; const yard = this.station === 'grill';
    const kitchen = yard ? 0.12 : 1, outside = yard ? 1 : 0.06;
    const paused = this.speed === 0 ? 0 : 1;
    let sizzle = 0, boil = 0, hiss = 0;
    for (const b of W.burners) {
      hiss += b.flame / 3;
      const v = b.vessel; if (!v) continue;
      if (v.type === 'pan') sizzle += (v.sizzle || 0) * 2500 + (v.steam || 0) * 600;
      else if (v.liquid === 'oil') sizzle += v.items.reduce((s, it) => s + it.flux.steam / (it.lastDt || 1) * it.count, 0) * 2000;
      else boil += v.vigor / 2500 + (v.T > W.Tb - 8 ? 0.08 : 0);
    }
    let gs = 0; for (const it of W.grill.items) gs += (it.flux.sizzle / (it.lastDt || 1)) * it.count * 3000 + (it.flareTimer > 0 ? 0.6 : 0);
    let os = 0; for (const it of W.oven.items) os += (it.flux.evap / (it.lastDt || 1)) * it.count * 400;
    const fire = clamp((W.grill.Tc - 300) / 600, 0, 1) * (W.grill.lid ? 0.4 : 1);
    return {
      sizzle: paused * clamp(clamp(sizzle, 0, 1) * kitchen + clamp(gs, 0, 1) * outside + clamp(os, 0, 0.3) * kitchen * (this.station === 'oven' ? 1 : 0.3), 0, 1),
      boil: paused * clamp(boil, 0, 1) * kitchen,
      hiss: paused * clamp(hiss, 0, 1) * kitchen,
      fire: paused * fire * outside,
      fan: paused * (W.oven.mode === 'convect' && W.oven.set > 0 ? 1 : 0) * kitchen,
    };
  }
}

const app = new App();
window.hearth = app;
try { app.init(); } catch (e) {
  console.error(e);
  document.getElementById('loading').innerHTML = `<div style="max-width:420px;text-align:center">Sorry — this browser couldn't start the 3D view (WebGL required).<br><br><code style="font-size:12px">${e.message}</code></div>`;
}
