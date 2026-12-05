// Human-readable descriptors of cooking state, and the serving score / critique.
import { clamp, fmtDur } from './physics.js';
import { TARGETS } from './foods.js';

export function crustLabel(b, ch) {
  if (ch > 1.0) return 'burnt';
  if (ch > 0.45) return 'charred';
  if (b < 0.15) return 'none';
  if (b < 0.5) return 'pale';
  if (b < 1.2) return 'golden';
  if (b < 2.8) return 'brown';
  if (b < 5) return 'deep brown';
  return 'very dark';
}

export function faceBrown(it, f) { const fs = it.faceState[f]; return fs.maillard + fs.caramel * 1.2; }
export function bestFaces(it) {
  const v = it.faceState.map((fs, f) => faceBrown(it, f));
  return v;
}

function coreOf(it) { return it.Tpeak[it.coreIndex()]; }

export function doneness(it) {
  const d = it.def; const sp = d.species;
  if (it.kind === 'meat') {
    if (d.id === 'bacon') {
      const c = Math.max(...it.faceState.map((f) => f.crisp));
      const ch = Math.max(...it.faceState.map((f) => f.char));
      if (ch > 0.8) return 'burnt';
      return c < 0.25 ? 'floppy' : c < 0.55 ? 'chewy' : c < 0.85 ? 'crisp' : 'shatter-crisp';
    }
    if (d.id === 'brisket' || d.id === 'bones') {
      const g = it.gelatinised();
      return g < 0.15 ? 'tough' : g < 0.4 ? 'firm' : g < 0.7 ? 'tender' : g < 0.9 ? 'probe-tender' : 'falling apart';
    }
    const T = coreOf(it);
    if (sp === 'beef' && d.mesh !== 'patty') {
      return T < 46 ? 'blue / raw' : T < 52 ? 'rare' : T < 57 ? 'medium-rare' : T < 63 ? 'medium' : T < 68 ? 'medium-well' : 'well-done';
    }
    if (sp === 'beef') return T < 55 ? 'raw / pink' : T < 63 ? 'pink centre' : T < 70 ? 'slightly pink' : T < 76 ? 'well-done' : 'dry';
    if (sp === 'pork') return T < 52 ? 'raw' : T < 58 ? 'rosy / underdone' : T < 66 ? 'juicy, blush pink' : T < 72 ? 'done' : 'dry';
    if (sp === 'poultry') return T < 55 ? 'raw' : T < 63 ? 'underdone' : T < 70 ? 'just cooked' : T < 77 ? 'cooked' : T < 85 ? 'overcooked' : 'dry';
    if (sp === 'fish') return T < 42 ? 'raw / translucent' : T < 48 ? 'rare' : T < 55 ? 'medium, flaky' : T < 62 ? 'well-done' : 'dry & chalky';
    if (sp === 'shellfish') return T < 50 ? 'raw / grey' : T < 58 ? 'barely cooked' : T < 66 ? 'perfect, snappy' : 'rubbery';
  }
  if (it.kind === 'egg') {
    const y = it.avg(it.yolk, (i) => it.yolkPart[i]);
    const w = it.avg(it.white, (i) => !it.yolkPart[i]);
    const yl = y < 0.25 ? 'runny yolk' : y < 0.55 ? 'jammy yolk' : y < 0.85 ? 'soft-set yolk' : 'hard yolk';
    const wl = w < 0.4 ? 'raw white' : w < 0.75 ? 'soft white' : 'set white';
    return `${wl}, ${yl}${it.hot85 > 300 ? ', green ring' : ''}`;
  }
  if (it.kind === 'pasta') {
    const h = it.mw[0] / it.mwSat[0];
    return h < 0.3 ? 'raw / brittle' : h < 0.55 ? 'chalky centre' : h < 0.8 ? 'al dente' : h < 0.92 ? 'tender' : 'mushy';
  }
  if (it.kind === 'veg') {
    if (d.id === 'fries') {
      const c = Math.min(...it.faceState.map((f) => f.crisp));
      const s = it.avg(it.starch);
      if (s < 0.6) return 'raw inside';
      return c < 0.3 ? 'limp' : c < 0.6 ? 'soft' : 'crisp';
    }
    const f = it.firmness();
    if (d.id === 'potato') return f > 0.6 ? 'raw & hard' : f > 0.25 ? 'firm' : f > 0.06 ? 'tender' : 'soft & fluffy';
    return f > 0.85 ? 'raw' : f > 0.5 ? 'crisp' : f > 0.25 ? 'crisp-tender' : f > 0.08 ? 'tender' : f > 0.02 ? 'soft' : 'mushy';
  }
  return '';
}

export function targetOptions(it) {
  const d = it.def; const sp = d.species;
  if (it.kind === 'meat') {
    if (sp === 'beef' && !['patty', 'bones'].includes(d.mesh) && d.id !== 'brisket') return Object.keys(TARGETS.beef);
    if (sp === 'pork' && d.id === 'porkchop') return Object.keys(TARGETS.pork);
    if (sp === 'fish') return Object.keys(TARGETS.fish);
  }
  if (it.kind === 'egg') return Object.keys(TARGETS.egg);
  return null;
}

// ---------------------------------------------------------------- scoring
export function scoreItem(it, world) {
  const d = it.def; const notes = []; const parts = [];
  let total = 0, wsum = 0;
  const add = (name, score, weight, note) => { parts.push({ name, score: Math.round(clamp(score, 0, 100)), weight }); total += clamp(score, 0, 100) * weight; wsum += weight; if (note) notes.push(note); };
  const brownByFace = bestFaces(it);
  const charMax = Math.max(...it.faceState.map((f) => f.char));
  const core = it.coreTemp();
  const peak = coreOf(it);
  const safety = it.safety();
  const sp = d.species;

  if (it.kind === 'meat' && d.id !== 'bones') {
    // doneness
    let tgt = null;
    if (sp === 'beef' && TARGETS.beef[it.target]) tgt = TARGETS.beef[it.target];
    else if (sp === 'pork' && TARGETS.pork[it.target]) tgt = TARGETS.pork[it.target];
    else if (sp === 'fish' && TARGETS.fish[it.target]) tgt = TARGETS.fish[it.target];
    else if (sp === 'poultry') tgt = [65, 74];
    else if (d.mesh === 'patty') tgt = [63, 71];
    else if (sp === 'shellfish') tgt = [57, 64];
    else if (d.id === 'sausage') tgt = [66, 74];
    if (d.id === 'brisket') {
      const g = it.gelatinised();
      add('Tenderness', g < 0.3 ? g * 150 : g < 0.85 ? 45 + (g - 0.3) * 100 : 100 - (g - 0.95) * 300, 3, g < 0.6 ? 'Brisket needs collagen → gelatin conversion: hold the core at 90–96 °C for hours.' : null);
      add('Bark & smoke', clamp((Math.max(...brownByFace) / 2) * 60 + it.smokeRing * 4, 0, 100), 1.5, it.smokeRing < 3 ? 'Add a smoke-wood chunk early while the surface is cold and moist for a deeper smoke ring.' : null);
    } else if (d.id === 'bacon') {
      const c = Math.max(...it.faceState.map((f) => f.crisp));
      add('Crispness', c < 0.55 ? c * 120 : 100 - Math.max(0, c - 0.95) * 200, 3, c < 0.55 ? 'Render the bacon longer over medium heat until the fat is translucent and crisp.' : null);
    } else if (tgt) {
      const [lo, hi] = tgt;
      let s = 100;
      if (peak < lo) s = 100 - (lo - peak) * 9; else if (peak > hi) s = 100 - (peak - hi) * 7;
      add('Doneness', s, 3, peak < lo ? `Undercooked: core peaked at ${peak.toFixed(0)} °C (target ${lo}–${hi} °C).` : peak > hi ? `Overcooked: core peaked at ${peak.toFixed(0)} °C (target ${lo}–${hi} °C).` : null);
      // grey band (how evenly cooked edge-to-edge)
      if (it.geom === 'slab' && it.thickness > 0.015 && sp !== 'poultry') {
        let over = 0; for (let i = 0; i < it.N; i++) if (it.Tpeak[i] > hi + 6) over++;
        const frac = over / it.N;
        add('Edge-to-edge evenness', 100 - frac * 160, 1.2, frac > 0.35 ? `A thick grey band: ${(frac * 100).toFixed(0)}% of the thickness overcooked. Try reverse-searing or sous-vide, flip more often, or use lower heat.` : null);
      }
    }
    // crust
    if (it.location && it.location.type !== 'bath' || it.cookTime > 0) {
      const crustFaces = it.isRadial() ? brownByFace : brownByFace.slice(0, 2);
      const avg = crustFaces.reduce((a, b) => a + b, 0) / crustFaces.length;
      const best = Math.max(...crustFaces);
      const wantCrust = !['breast'].includes(d.id) || best > 0.5;
      if (wantCrust) {
        const s = best < 1.2 ? best * 60 : best < 5 ? 70 + Math.min(30, (avg / best) * 30) : 100 - (best - 5) * 20;
        add('Crust (Maillard)', s, 2, best < 0.8 ? 'Pale surface — pat dry, use a hotter pan, and don\'t crowd it so moisture can escape.' : (it.isRadial() && avg / best < 0.6 ? 'Uneven browning — turn round items more often.' : null));
      }
    }
    if (d.skin !== undefined && d.skin !== null) {
      const sk = d.skin === 'all' ? it.faceState : [it.faceState[d.skin]];
      const c = sk.reduce((a, f) => a + f.crisp, 0) / sk.length;
      add('Crispy skin', c * 110, 1.2, c < 0.5 ? 'Flabby skin: render it skin-side down longer, or roast hotter so the skin dries out.' : null);
    }
    // juiciness
    const wr = it.waterRetained();
    if (d.id !== 'bacon') add('Juiciness', clamp((wr - 0.6) / 0.3, 0, 1) * 100, 2, wr < 0.78 ? `Lost ${(100 - wr * 100).toFixed(0)}% of its water — that's dry.` : null);
    // resting
    if (it.thickness > 0.02 && it.kind === 'meat' && d.id !== 'bacon') {
      const rest = it.restTime;
      add('Resting', rest > 240 ? 100 : rest > 60 ? 50 + (rest - 60) / 180 * 50 : rest / 60 * 40, 0.7, rest < 180 ? `Rested only ${fmtDur(rest)} — juices run out when cut immediately. Rest 3–10 min.` : null);
    }
  }
  if (it.kind === 'egg') {
    const y = it.avg(it.yolk, (i) => it.yolkPart[i]);
    const w = it.avg(it.white, (i) => !it.yolkPart[i]);
    const tg = TARGETS.egg[it.target] || TARGETS.egg.jammy;
    const s = y < tg[0] ? 100 - (tg[0] - y) * 250 : y > tg[1] ? 100 - (y - tg[1]) * 250 : 100;
    add('Yolk', s, 3, s < 70 ? `Yolk is ${doneness(it).split(', ')[1]}; you wanted ${it.target}.` : null);
    add('White set', w > 0.75 ? 100 : w * 120, 2, w < 0.75 ? 'The white is still runny/translucent.' : null);
    if (d.fried) { const b = brownByFace[0]; add('Lacy edges', b > 0.4 ? Math.min(100, 60 + b * 30) : 50 + b * 50, 0.8); }
    if (it.hot85 > 300) add('Colour', 40, 1, 'Grey-green ring around the yolk: iron sulfide from overcooking. Cool eggs in ice water right after cooking.');
  }
  if (it.kind === 'pasta') {
    const h = it.mw[0] / it.mwSat[0];
    add('Texture', h < 0.6 ? h / 0.6 * 70 : h <= 0.85 ? 100 : 100 - (h - 0.85) * 500, 3, h < 0.55 ? 'Chalky centre — needs another minute or two.' : h > 0.9 ? 'Overcooked & mushy.' : null);
    const pot = it._lastPot;
    if (pot) { const gpl = pot.salt * 1000 / Math.max(0.1, pot.mL); add('Seasoning', gpl < 4 ? gpl * 15 : gpl <= 14 ? 100 : 100 - (gpl - 14) * 8, 1, gpl < 6 ? 'Under-salted pasta water: aim for ~10 g salt per litre.' : null); }
  }
  if (it.kind === 'veg') {
    const f = it.firmness();
    if (d.id === 'fries') {
      const c = Math.min(...it.faceState.map((fs) => fs.crisp));
      const s = it.avg(it.starch);
      const b = brownByFace.reduce((a, x) => a + x, 0) / brownByFace.length;
      add('Crunch', c * 110, 2.5, c < 0.6 ? 'Not crisp — fry hotter (175–190 °C) for the second fry so the surface dehydrates.' : null);
      add('Fluffy inside', s * 100, 1.5, s < 0.9 ? 'Interior starch not fully gelatinised — blanch first at ~160 °C.' : null);
      add('Colour', b < 0.5 ? b * 120 : b < 2.5 ? 100 : 100 - (b - 2.5) * 40, 1.5);
      const oil = it.oilAbsorbed / it.mass0;
      add('Not greasy', 100 - oil * 600, 1, oil > 0.1 ? 'Greasy: oil too cool lets fries soak up fat.' : null);
    } else {
      const want = d.id === 'potato' || d.id === 'potatodice' ? [0.0, 0.12] : [0.12, 0.45];
      let s = 100; if (f > want[1]) s = 100 - (f - want[1]) * 160; else if (f < want[0]) s = 100 - (want[0] - f) * 400;
      if (f < 0.04 && want[0] > 0) s = Math.min(s, 30);
      add('Texture', s, 3, f > want[1] ? 'Still too firm/raw.' : f < want[0] ? 'Overcooked to mush — cell walls (pectin) broke down.' : null);
      if (d.chloro) { const c = it.avg(it.chl); add('Bright colour', c * 120, 1.2, c < 0.6 ? 'Turned olive-drab: chlorophyll converts to pheophytin with long cooking. Cook shorter, then shock in ice water.' : null); }
      const b = Math.max(...brownByFace);
      const loc = it._cookedIn || '';
      if (/pan|oven|grill/.test(loc)) add('Caramelisation', b < 1 ? b * 80 : Math.min(100, 80 + b * 6), 1.2, b < 0.5 ? 'No browning — roast/sear hotter and give vegetables space.' : null);
    }
  }
  if (charMax > 0.5) add('Not burnt', 100 - charMax * 70, 1.5, 'Burnt spots — pyrolysis above ~200 °C turns crust bitter and acrid.');
  if (safety) {
    if (!safety.safe) { notes.unshift(`⚠️ NOT SAFE: only ${safety.logs.toFixed(1)}-log ${safety.bug} reduction (need ${safety.target}). ${d.patho.mode === 'throughout' ? 'The centre must reach a safe time × temperature.' : 'The surface needs more heat.'}`); }
    add('Food safety', safety.safe ? 100 : (safety.logs / safety.target) * 40, safety.safe ? 1 : 5);
  }
  if (it.salted !== null) add('Seasoned', 100, 0.5); else if (it.kind === 'meat') { add('Seasoned', 40, 0.5, 'Season with salt — ideally 40+ min ahead (dry brine) or right before cooking.'); }
  const servT = it.avg(it.T);
  if (servT < 35 && !['bath'].includes(it.location?.type) && it.kind !== 'veg') add('Served hot', 40 + servT, 0.6, `Served lukewarm (${servT.toFixed(0)} °C).`);
  let score = wsum ? total / wsum : 50;
  if (safety && !safety.safe) score = Math.min(score, 25);
  return { score: Math.round(score), parts, notes: notes.filter(Boolean), doneness: doneness(it) };
}

export function scoreSoup(pot, world) {
  const s = pot.soup; const notes = []; const parts = [];
  let total = 0, w = 0;
  const add = (name, sc, wt, note) => { parts.push({ name, score: Math.round(clamp(sc, 0, 100)), weight: wt }); total += clamp(sc, 0, 100) * wt; w += wt; if (note) notes.push(note); };
  const L = Math.max(0.05, pot.mL);
  const flavor = s.flavor / L * 10; // arbitrary units
  add('Flavour', flavor < 1 ? flavor * 70 : Math.min(100, 70 + (flavor - 1) * 15), 3, flavor < 0.8 ? 'Thin, watery flavour — simmer longer, reduce, brown the aromatics first, or use more ingredients.' : null);
  const salt = pot.salt / L * 100; // %
  add('Salt', salt < 0.5 ? salt * 120 : salt <= 1.3 ? 100 : 100 - (salt - 1.3) * 120, 2, salt < 0.6 ? `Under-seasoned (${salt.toFixed(2)}% salt). Aim for ~0.8–1.2%.` : salt > 1.4 ? `Too salty (${salt.toFixed(2)}%) — reduction concentrates salt; season at the end.` : null);
  const body = s.gelatin / L * 100;
  if (pot.items.some((i) => i.def.collagen)) add('Body (gelatin)', Math.min(100, 40 + body * 30), 1.2, body < 0.5 ? 'Little body: bones/collagen need hours at a simmer to release gelatin.' : null);
  const cloud = s.emulsified * 40 / L;
  add('Clarity', 100 - cloud * 100, 0.8, cloud > 0.4 ? 'Cloudy: a hard boil emulsifies fat into the liquid. Keep stock at a bare simmer.' : null);
  const items = pot.items.filter((i) => i.kind === 'veg' || i.kind === 'pasta');
  if (items.length) {
    let sc = 0; for (const it of items) { const f = it.firmness(); sc += f > 0.45 ? 100 - (f - 0.45) * 160 : f < 0.04 ? 45 : 100; }
    add('Vegetable texture', sc / items.length, 1.5);
  }
  for (const it of pot.items) { const sf = it.safety(); if (sf && !sf.safe) { notes.unshift(`⚠️ ${it.name} not yet food-safe.`); add('Food safety', 10, 5); } }
  if (pot.scorch > 0.05) add('Not scorched', 100 - pot.scorch * 150, 2, 'Scorched bottom — it boiled dry. Burnt flavour spreads through the whole pot.');
  const servT = pot.T;
  if (servT < 60) add('Served hot', servT, 0.7, 'Soup should be served hot (> 65 °C).');
  return { score: Math.round(w ? total / w : 0), parts, notes };
}
