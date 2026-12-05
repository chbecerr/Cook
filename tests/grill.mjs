import { World } from '../js/sim/world.js';
import { FOOD_BY_ID } from '../js/sim/foods.js';
import { doneness } from '../js/sim/assess.js';
const w = new World(); const g = w.grill; g.addCoal(2.5);
for (let i = 0; i < 4*600; i++) w.step(0.25);
console.log('coals', g.Tc.toFixed(0), 'grate', g.Tg.toFixed(0), 'dome', g.Td.toFixed(0));
const b = w.addFood(FOOD_BY_ID.burger, g, { startTemp: 4 }); b.zone = 'direct';
const s = w.addFood(FOOD_BY_ID.ribeye, g, { startTemp: 4 }); s.zone = 'direct';
for (let m = 1; m <= 12; m++) { for (let i = 0; i < 240; i++) w.step(0.25); if (m % 2 === 0) { b.flip(); s.flip(); }
  console.log(m, 'burger', b.coreTemp().toFixed(0), b.surfaceTemps().map(x=>x.toFixed(0)), b.faceState.map(f=>f.maillard.toFixed(1)+'/'+f.mark.toFixed(1)+'/'+f.char.toFixed(2)), doneness(b), '| steak', s.coreTemp().toFixed(0), s.faceState.map(f=>f.maillard.toFixed(1)+'/'+f.mark.toFixed(1)), doneness(s)); }
// smoker
const w2 = new World(); const g2 = w2.grill; g2.addCoal(1.6); g2.lid = true; g2.vent = 0.15; g2.wood = 1;
for (let i = 0; i < 4*900; i++) w2.step(0.25);
const br = w2.addFood(FOOD_BY_ID.brisket, g2, { startTemp: 4 }); br.zone = 'indirect';
for (let h = 1; h <= 14; h++) { for (let i = 0; i < 4*3600; i++) { w2.step(0.25); if (g2.coal < 0.6) g2.addCoal(0.8); }
  console.log('h', h, 'dome', g2.Td.toFixed(0), 'core', br.coreTemp().toFixed(1), 'gel', br.gelatinised().toFixed(2), doneness(br), 'bark', br.faceState.map(f=>f.maillard.toFixed(1)).join(','), 'ring', br.smokeRing.toFixed(1), 'wl', (br.weightLoss()*100).toFixed(0)); if (h === 6) br.wrapped = true; }
