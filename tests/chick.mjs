import { World } from '../js/sim/world.js';
import { FOOD_BY_ID } from '../js/sim/foods.js';
import { doneness } from '../js/sim/assess.js';
const w = new World(); w.oven.set = 200; for (let i = 0; i < 4*1200; i++) w.step(0.25);
const c = w.addFood(FOOD_BY_ID.wholechicken, w.oven, { startTemp: 4 });
const p = w.addFood(FOOD_BY_ID.potato, w.oven, { startTemp: 21 });
const b = w.addFood(FOOD_BY_ID.broccoli, w.oven, { startTemp: 4 });
for (let m = 1; m <= 100; m++) { for (let i = 0; i < 240; i++) w.step(0.25); if (m % 10 === 0) console.log(m, 'chicken', c.coreTemp().toFixed(1), c.safety().logs.toFixed(1), c.faceState.map(f=>f.maillard.toFixed(2)+'/'+f.crisp.toFixed(2)).join(' '), 'wl', (c.weightLoss()*100).toFixed(0), '| potato', p.coreTemp().toFixed(0), doneness(p), p.faceState.map(f=>f.maillard.toFixed(1)).join(','), '| broc', doneness(b), b.faceState.map(f=>(f.maillard+f.caramel).toFixed(1)+'c'+f.char.toFixed(2)).join(',')); }
