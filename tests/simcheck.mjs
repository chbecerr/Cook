import { World } from '../js/sim/world.js';
import { FOOD_BY_ID } from '../js/sim/foods.js';
const run = (w, secs, cb, every = 60) => { for (let t = 0; t < secs; t += 0.5) { w.step(0.5); if (cb && Math.round(w.time*2) % (every*2) === 0) cb(w); } };
const f1 = (x) => x.toFixed(1);
// 1. Steak in cast iron
{
  const w = new World(); const b = w.burners[0]; b.knob = 6; const pan = b.vessel; pan.addFat('canola', 15);
  run(w, 300); console.log('pan preheat 5 min:', f1(pan.T));
  const st = w.addFood(FOOD_BY_ID.ribeye, pan, { startTemp: 4 });
  const t0 = performance.now();
  let flips = 0;
  for (let t = 0; t < 900; t += 0.5) {
    w.step(0.5);
    if (Math.round(w.time) % 60 === 0 && Math.abs(w.time - Math.round(w.time)) < 0.01) console.log(`t=${f1(w.time-300)} pan=${f1(pan.T)} core=${f1(st.coreTemp())} s=${st.surfaceTemps().map(f1)} M=${st.faceState.map(f=>f.maillard.toFixed(2))} char=${st.faceState.map(f=>f.char.toFixed(2))} wl=${(st.weightLoss()*100).toFixed(1)}% film=${st.faceState.map(f=>(f.film*1000).toFixed(2))}`);
    if (Math.round(w.time*2) % 240 === 0) st.flip();
    if (st.coreTemp() > 52) break;
  }
  console.log('steak done at', f1(w.time - 300), 's  core', f1(st.coreTemp()), 'ms', performance.now() - t0);
  w.board.add(st);
  let peak = 0; for (let t = 0; t < 600; t += 0.5) { w.step(0.5); peak = Math.max(peak, st.coreTemp()); }
  console.log('carryover peak', f1(peak));
}
// 2. Boiled egg
{
  const w = new World(); const b = w.burners[1]; b.knob = 10; const pot = b.vessel;
  run(w, 900); console.log('pot after 15 min', f1(pot.T), 'vigor', f1(pot.vigor), 'mL', f1(pot.mL));
  const e = w.addFood(FOOD_BY_ID.egg, pot, { startTemp: 4 }); b.knob = 7;
  for (let m = 1; m <= 12; m++) { run(w, 60); console.log(`egg ${m} min: core ${f1(e.coreTemp())} yolk ${e.avg(e.yolk, i => e.yolkPart[i]).toFixed(2)} white ${e.avg(e.white, i => !e.yolkPart[i]).toFixed(2)} pot ${f1(pot.T)}`); }
}
// 3. Chicken breast oven 200
{
  const w = new World(); w.oven.set = 200; run(w, 1200); console.log('oven 20 min', f1(w.oven.T));
  const c = w.addFood(FOOD_BY_ID.breast, w.oven, { startTemp: 4 });
  for (let m = 1; m <= 40; m++) { run(w, 60); if (m % 5 === 0) console.log(`chicken ${m}: core ${f1(c.coreTemp())} safe ${c.safety().logs.toFixed(1)} wl ${(c.weightLoss()*100).toFixed(1)} M ${c.faceState.map(f=>f.maillard.toFixed(2))} oven ${f1(w.oven.T)}`); if (c.safety().safe) { console.log('safe at', m); break; } }
}
// 4. Pasta
{
  const w = new World(); const b = w.burners[2]; b.knob = 10; const pot = b.vessel; pot.salt = 0.05;
  run(w, 1500); console.log('stockpot 25 min', f1(pot.T), f1(pot.mL));
  const p = w.addFood(FOOD_BY_ID.spaghetti, pot, { startTemp: 21 });
  for (let m = 1; m <= 12; m++) { run(w, 60); console.log(`pasta ${m}: hyd core ${(p.mw[0]/p.mwSat[0]).toFixed(2)} surf ${(p.mw[p.faces[0].node]/p.mwSat[p.faces[0].node]).toFixed(2)} starch ${p.avg(p.starch).toFixed(2)} pot ${f1(pot.T)}`); }
}
