import { World } from '../js/sim/world.js';
import { FOOD_BY_ID } from '../js/sim/foods.js';
import { doneness } from '../js/sim/assess.js';
const w2 = new World(); const g2 = w2.grill; g2.addCoal(1.6); g2.lid = true; g2.vent = 0.12; g2.wood = 1;
for (let i = 0; i < 4*900; i++) w2.step(0.25);
const br = w2.addFood(FOOD_BY_ID.brisket, g2, { startTemp: 4 }); br.zone = 'indirect';
for (let q = 1; q <= 48; q++) { for (let i = 0; i < 4*900; i++) { w2.step(0.25); if (g2.coal < 1.2) g2.addCoal(0.05); }
  if (q % 2 === 0) console.log('t', (q/4).toFixed(1), 'h dome', g2.Td.toFixed(0), 'core', br.coreTemp().toFixed(1), 'surf', br.surfaceTemps().map(x=>x.toFixed(0)).join(','), 'film', br.faceState.map(f=>(f.film*1000).toFixed(1)).join(','), 'gel', br.gelatinised().toFixed(2), doneness(br), 'bark', br.faceState.map(f=>f.maillard.toFixed(1)).join(','), 'ring', br.smokeRing.toFixed(1), 'wl', (br.weightLoss()*100).toFixed(0)); }
