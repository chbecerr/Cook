// Ingredient database. Compositions are approximate USDA mass fractions.
// Geometry: slab {t thickness, w, d} | cyl {r, len} | sphere {r}   (metres)
// count = number of identical pieces simulated by one item.

const MEAT_COLORS = {
  beef:    { raw: [0.62, 0.11, 0.13], mid: [0.83, 0.42, 0.44], done: [0.55, 0.42, 0.36], fatRaw: [0.96, 0.90, 0.86], fatDone: [0.93, 0.80, 0.55] },
  pork:    { raw: [0.89, 0.58, 0.56], mid: [0.92, 0.75, 0.68], done: [0.90, 0.82, 0.72], fatRaw: [0.98, 0.95, 0.92], fatDone: [0.95, 0.86, 0.66] },
  poultry: { raw: [0.93, 0.70, 0.66], mid: [0.95, 0.83, 0.77], done: [0.95, 0.90, 0.82], fatRaw: [0.98, 0.92, 0.82], fatDone: [0.96, 0.84, 0.58] },
  dark:    { raw: [0.78, 0.40, 0.38], mid: [0.82, 0.58, 0.52], done: [0.76, 0.62, 0.52], fatRaw: [0.98, 0.92, 0.82], fatDone: [0.96, 0.84, 0.58] },
  salmon:  { raw: [0.96, 0.42, 0.26], mid: [0.98, 0.58, 0.42], done: [0.97, 0.71, 0.58], fatRaw: [0.98, 0.86, 0.78], fatDone: [0.99, 0.93, 0.86] },
  shrimp:  { raw: [0.70, 0.68, 0.64], mid: [0.92, 0.66, 0.56], done: [0.98, 0.56, 0.42], fatRaw: [0.95, 0.93, 0.9], fatDone: [0.99, 0.95, 0.92] },
  sausage: { raw: [0.86, 0.56, 0.52], mid: [0.86, 0.66, 0.58], done: [0.80, 0.66, 0.56], fatRaw: [0.97, 0.92, 0.88], fatDone: [0.94, 0.85, 0.66] },
  bacon:   { raw: [0.86, 0.38, 0.36], mid: [0.80, 0.38, 0.32], done: [0.62, 0.30, 0.22], fatRaw: [0.98, 0.94, 0.90], fatDone: [0.96, 0.82, 0.55] },
  bone:    { raw: [0.86, 0.36, 0.34], mid: [0.80, 0.55, 0.48], done: [0.72, 0.58, 0.48], fatRaw: [0.97, 0.92, 0.80], fatDone: [0.94, 0.85, 0.62] },
};

const PATHO = {
  beefSurface: { mode: 'surface', D60: 120, z: 5.5, target: 5, bug: 'E. coli' },
  beefGround:  { mode: 'throughout', D60: 120, z: 5.5, target: 5, bug: 'E. coli O157:H7' },
  pork:        { mode: 'throughout', D60: 150, z: 5.5, target: 5, bug: 'Salmonella / Trichinella' },
  poultry:     { mode: 'throughout', D60: 300, z: 5.2, target: 7, bug: 'Salmonella' },
  fish:        { mode: 'surface', D60: 60, z: 6, target: 3, bug: 'Listeria' },
  shellfish:   { mode: 'throughout', D60: 60, z: 6, target: 4, bug: 'Vibrio' },
  egg:         { mode: 'throughout', D60: 190, z: 4.5, target: 5, bug: 'Salmonella' },
};

const meat = (o) => ({ cat: 'Meat', kind: 'meat', maillard: 1, caramel: 0.2, sugar: 0, ...o });

export const FOODS = [
  // ---------------- Beef & pork ----------------
  meat({ id: 'ribeye', name: 'Ribeye steak', icon: '🥩', desc: '3 cm thick, well marbled', mesh: 'steak', tex: 'marbled',
    geom: 'slab', dims: { t: 0.03, w: 0.18, d: 0.12 }, density: 1040,
    comp: { water: 0.65, protein: 0.19, fat: 0.15, carb: 0, ash: 0.01 }, colors: MEAT_COLORS.beef, species: 'beef',
    collagen: 0.25, patho: PATHO.beefSurface, target: 'medium-rare', marbling: 0.55 }),
  meat({ id: 'filet', name: 'Filet mignon', icon: '🥩', desc: '5 cm thick tenderloin medallion', mesh: 'filet', tex: 'lean',
    geom: 'slab', dims: { t: 0.05, w: 0.075, d: 0.075 }, density: 1050,
    comp: { water: 0.70, protein: 0.21, fat: 0.08, carb: 0, ash: 0.01 }, colors: MEAT_COLORS.beef, species: 'beef',
    collagen: 0.05, patho: PATHO.beefSurface, target: 'medium-rare', marbling: 0.15 }),
  meat({ id: 'strip', name: 'Thin strip steak', icon: '🥩', desc: '1.8 cm New York strip', mesh: 'steak', tex: 'marbled',
    geom: 'slab', dims: { t: 0.018, w: 0.2, d: 0.11 }, density: 1045,
    comp: { water: 0.68, protein: 0.21, fat: 0.10, carb: 0, ash: 0.01 }, colors: MEAT_COLORS.beef, species: 'beef',
    collagen: 0.2, patho: PATHO.beefSurface, target: 'medium-rare', marbling: 0.35 }),
  meat({ id: 'burger', name: 'Burger patty', icon: '🍔', desc: '170 g, 80/20 ground beef — pathogens throughout', mesh: 'patty', tex: 'ground',
    geom: 'slab', dims: { t: 0.02, w: 0.105, d: 0.105 }, density: 1020,
    comp: { water: 0.60, protein: 0.18, fat: 0.20, carb: 0, ash: 0.02 }, colors: MEAT_COLORS.beef, species: 'beef',
    collagen: 0.15, patho: PATHO.beefGround, target: 'medium-well', marbling: 0.8 }),
  meat({ id: 'porkchop', name: 'Pork chop', icon: '🍖', desc: '2.5 cm bone-in loin chop', mesh: 'chop', tex: 'pork',
    geom: 'slab', dims: { t: 0.025, w: 0.16, d: 0.11 }, density: 1050,
    comp: { water: 0.70, protein: 0.21, fat: 0.08, carb: 0, ash: 0.01 }, colors: MEAT_COLORS.pork, species: 'pork',
    collagen: 0.15, patho: PATHO.pork, target: 'medium', marbling: 0.2 }),
  meat({ id: 'bacon', name: 'Bacon (4 strips)', icon: '🥓', desc: '3 mm cured pork belly', mesh: 'bacon', tex: 'bacon', count: 4,
    geom: 'slab', dims: { t: 0.003, w: 0.25, d: 0.035 }, density: 990,
    comp: { water: 0.45, protein: 0.12, fat: 0.39, carb: 0.01, ash: 0.03 }, colors: MEAT_COLORS.bacon, species: 'pork',
    collagen: 0.3, patho: null, target: 'crisp', maillard: 1.6, sugar: 0.5, caramel: 0.6, marbling: 0.9 }),
  meat({ id: 'sausage', name: 'Pork sausages (3)', icon: '🌭', desc: 'Fresh bratwurst in natural casing', mesh: 'sausage', tex: 'sausage', count: 3,
    geom: 'cyl', dims: { r: 0.0135, len: 0.13 }, density: 1000,
    comp: { water: 0.55, protein: 0.14, fat: 0.27, carb: 0.02, ash: 0.02 }, colors: MEAT_COLORS.sausage, species: 'pork',
    collagen: 0.2, patho: PATHO.pork, target: 'done', marbling: 0.4 }),
  meat({ id: 'brisket', name: 'Brisket flat', icon: '🥩', desc: '6 cm, 2.3 kg — collagen-rich, needs low & slow', mesh: 'brisket', tex: 'brisket',
    geom: 'slab', dims: { t: 0.06, w: 0.28, d: 0.14 }, density: 1040,
    comp: { water: 0.62, protein: 0.18, fat: 0.19, carb: 0, ash: 0.01 }, colors: MEAT_COLORS.beef, species: 'beef',
    collagen: 1.0, patho: PATHO.beefSurface, target: 'tender', marbling: 0.4 }),
  // ---------------- Poultry ----------------
  meat({ id: 'breast', cat: 'Poultry', name: 'Chicken breast', icon: '🍗', desc: 'Boneless, skinless, 2.5 cm', mesh: 'breast', tex: 'chicken',
    geom: 'slab', dims: { t: 0.025, w: 0.17, d: 0.09 }, density: 1060,
    comp: { water: 0.74, protein: 0.23, fat: 0.02, carb: 0, ash: 0.01 }, colors: MEAT_COLORS.poultry, species: 'poultry',
    collagen: 0.1, patho: PATHO.poultry, target: 'safe', marbling: 0 }),
  meat({ id: 'thigh', cat: 'Poultry', name: 'Chicken thighs (2)', icon: '🍗', desc: 'Boneless, skin-on — skin on side B', mesh: 'thigh', tex: 'chickenskin', count: 2,
    geom: 'slab', dims: { t: 0.02, w: 0.12, d: 0.09 }, density: 1040,
    comp: { water: 0.70, protein: 0.18, fat: 0.11, carb: 0, ash: 0.01 }, colors: MEAT_COLORS.dark, species: 'poultry',
    collagen: 0.35, patho: PATHO.poultry, target: 'safe', skin: 1, maillard: 2.2, sugar: 0.1, caramel: 0.5, marbling: 0.1 }),
  meat({ id: 'drumstick', cat: 'Poultry', name: 'Drumsticks (4)', icon: '🍗', desc: 'Skin-on, roll them to brown evenly', mesh: 'drumstick', tex: 'chickenskin', count: 4,
    geom: 'cyl', dims: { r: 0.02, len: 0.1 }, density: 1050,
    comp: { water: 0.72, protein: 0.19, fat: 0.08, carb: 0, ash: 0.01 }, colors: MEAT_COLORS.dark, species: 'poultry',
    collagen: 0.45, patho: PATHO.poultry, target: 'safe', skin: 'all', maillard: 2.2, sugar: 0.1, caramel: 0.5, marbling: 0 }),
  meat({ id: 'wholechicken', cat: 'Poultry', name: 'Whole chicken', icon: '🐔', desc: '1.7 kg roaster — oven or grill', mesh: 'wholechicken', tex: 'chickenskin',
    geom: 'sphere', dims: { r: 0.046 }, visR: 0.072, density: 1050,
    comp: { water: 0.68, protein: 0.18, fat: 0.13, carb: 0, ash: 0.01 }, colors: MEAT_COLORS.poultry, species: 'poultry',
    collagen: 0.3, patho: PATHO.poultry, target: 'safe', skin: 'all', maillard: 2.4, sugar: 0.1, caramel: 0.5, marbling: 0, nodes: 13 }),
  // ---------------- Seafood ----------------
  meat({ id: 'salmon', cat: 'Seafood', name: 'Salmon fillet', icon: '🐟', desc: '2.5 cm skin-on (skin side A)', mesh: 'salmon', tex: 'salmon',
    geom: 'slab', dims: { t: 0.025, w: 0.15, d: 0.08 }, density: 1050,
    comp: { water: 0.68, protein: 0.20, fat: 0.11, carb: 0, ash: 0.01 }, colors: MEAT_COLORS.salmon, species: 'fish',
    collagen: 0.05, patho: PATHO.fish, target: 'medium', skin: 0, marbling: 0.5 }),
  meat({ id: 'shrimp', cat: 'Seafood', name: 'Shrimp (10)', icon: '🦐', desc: 'Large, peeled', mesh: 'shrimp', tex: 'shrimp', count: 10,
    geom: 'cyl', dims: { r: 0.008, len: 0.055 }, density: 1060,
    comp: { water: 0.78, protein: 0.20, fat: 0.01, carb: 0, ash: 0.01 }, colors: MEAT_COLORS.shrimp, species: 'shellfish',
    collagen: 0.05, patho: PATHO.shellfish, target: 'done', marbling: 0, nodes: 6 }),
  // ---------------- Eggs ----------------
  { id: 'egg', cat: 'Eggs & Pasta', kind: 'egg', name: 'Egg (in shell)', icon: '🥚', desc: 'Large egg — boil, poach or sous-vide', mesh: 'egg', tex: 'egg',
    geom: 'sphere', dims: { r: 0.0195 }, density: 1035, count: 1,
    comp: { water: 0.75, protein: 0.13, fat: 0.10, carb: 0.01, ash: 0.01 }, yolkFrac: 0.42, maillard: 0.4, caramel: 0, sugar: 0,
    patho: PATHO.egg, target: 'jammy', colors: { raw: [0.97, 0.95, 0.9], mid: [0.97, 0.95, 0.9], done: [0.97, 0.95, 0.9] } },
  { id: 'friedegg', cat: 'Eggs & Pasta', kind: 'egg', name: 'Fried egg', icon: '🍳', desc: 'Cracked into the pan', mesh: 'friedegg', tex: 'egg', fried: true,
    geom: 'slab', dims: { t: 0.009, w: 0.05, d: 0.05 }, density: 1035, count: 1,
    comp: { water: 0.75, protein: 0.13, fat: 0.10, carb: 0.01, ash: 0.01 }, yolkFrac: 0.55, maillard: 0.8, caramel: 0, sugar: 0,
    patho: PATHO.egg, target: 'runny', colors: { raw: [0.97, 0.95, 0.9], mid: [0.97, 0.95, 0.9], done: [0.97, 0.95, 0.9] } },
  { id: 'spaghetti', cat: 'Eggs & Pasta', kind: 'pasta', name: 'Spaghetti (100 g)', icon: '🍝', desc: 'Dry pasta — boil in salted water', mesh: 'pasta', tex: 'pasta',
    geom: 'cyl', dims: { r: 0.00085, len: 0.25 }, density: 1450, count: 160, nodes: 5, sectors: 2,
    comp: { water: 0.10, protein: 0.13, fat: 0.015, carb: 0.745, ash: 0.01 }, maillard: 0.6, caramel: 0.2, sugar: 0.03, starch: true,
    colors: { raw: [0.93, 0.80, 0.50], mid: [0.96, 0.88, 0.62], done: [0.97, 0.92, 0.72] }, target: 'al dente', onlyLiquid: true },
  { id: 'noodles', cat: 'Eggs & Pasta', kind: 'pasta', name: 'Egg noodles (soup)', icon: '🍜', desc: 'Thin dried egg noodles', mesh: 'pasta', tex: 'pasta',
    geom: 'slab', dims: { t: 0.0012, w: 0.08, d: 0.006 }, density: 1400, count: 150, nodes: 5,
    comp: { water: 0.10, protein: 0.14, fat: 0.04, carb: 0.71, ash: 0.01 }, maillard: 0.6, caramel: 0.2, sugar: 0.03, starch: true,
    colors: { raw: [0.95, 0.80, 0.42], mid: [0.97, 0.86, 0.55], done: [0.98, 0.90, 0.62] }, target: 'al dente', onlyLiquid: true },
  // ---------------- Vegetables ----------------
  veg({ id: 'potato', name: 'Potatoes (2 whole)', icon: '🥔', desc: 'Russet, 7 cm — bake, boil or grill', mesh: 'potato', tex: 'potato', count: 2,
    geom: 'sphere', dims: { r: 0.035 }, density: 1080, comp: { water: 0.79, protein: 0.02, fat: 0.001, carb: 0.18, ash: 0.01 }, sugar: 0.03,
    tau100: 420, z: 22, starch: true, release: 0.12, colors: vc([0.93, 0.86, 0.62], [0.96, 0.92, 0.72]), skinColor: [0.62, 0.45, 0.28], nodes: 12 }),
  veg({ id: 'fries', name: 'Fries (1 cm, 200 g)', icon: '🍟', desc: 'Russet batons — fry twice for crunch', mesh: 'fries', tex: 'potatoflesh', count: 28,
    geom: 'slab', dims: { t: 0.01, w: 0.075, d: 0.01 }, density: 1080, comp: { water: 0.79, protein: 0.02, fat: 0.001, carb: 0.18, ash: 0.01 }, sugar: 0.04,
    tau100: 300, z: 22, starch: true, release: 0.12, maillard: 1.4, colors: vc([0.95, 0.90, 0.70], [0.98, 0.93, 0.74]), nodes: 9 }),
  veg({ id: 'potatodice', name: 'Diced potato', icon: '🥔', desc: '1.5 cm cubes, 300 g', mesh: 'dice', tex: 'potatoflesh', count: 85,
    geom: 'sphere', dims: { r: 0.0075 }, density: 1080, comp: { water: 0.79, protein: 0.02, fat: 0.001, carb: 0.18, ash: 0.01 }, sugar: 0.03,
    tau100: 360, z: 22, starch: true, release: 0.1, colors: vc([0.95, 0.90, 0.70], [0.97, 0.93, 0.76]), nodes: 7, soupStarch: 1 }),
  veg({ id: 'carrot', name: 'Carrots (3 whole)', icon: '🥕', desc: 'Roast or grill whole', mesh: 'carrot', tex: 'carrot', count: 3,
    geom: 'cyl', dims: { r: 0.012, len: 0.15 }, density: 1040, comp: { water: 0.88, protein: 0.01, fat: 0.002, carb: 0.10, ash: 0.008 }, sugar: 0.47,
    tau100: 420, z: 25, release: 0.15, colors: vc([0.95, 0.48, 0.12], [0.98, 0.52, 0.15]), flavor: 0.6, soupColor: [0.95, 0.55, 0.2] }),
  veg({ id: 'carrotdice', name: 'Diced carrot', icon: '🥕', desc: '1 cm dice, 150 g (soup)', mesh: 'dice', tex: 'carrot', count: 140,
    geom: 'sphere', dims: { r: 0.005 }, density: 1040, comp: { water: 0.88, protein: 0.01, fat: 0.002, carb: 0.10, ash: 0.008 }, sugar: 0.47,
    tau100: 330, z: 25, release: 0.15, colors: vc([0.95, 0.48, 0.12], [0.98, 0.52, 0.15]), nodes: 6, flavor: 1.0, soupColor: [0.95, 0.55, 0.2] }),
  veg({ id: 'onion', name: 'Sliced onion', icon: '🧅', desc: '1 large onion, 4 mm slices — caramelise low & slow', mesh: 'onion', tex: 'onion', count: 40,
    geom: 'slab', dims: { t: 0.004, w: 0.05, d: 0.012 }, density: 960, comp: { water: 0.89, protein: 0.011, fat: 0.001, carb: 0.093, ash: 0.005 }, sugar: 0.45,
    tau100: 260, z: 25, release: 0.35, caramel: 1.4, colors: vc([0.95, 0.93, 0.85], [0.93, 0.88, 0.70]), translucent: true, nodes: 7, flavor: 1.4, soupColor: [0.85, 0.7, 0.4] }),
  veg({ id: 'oniondice', name: 'Diced onion', icon: '🧅', desc: '1 onion, diced (soup base)', mesh: 'dice', tex: 'onion', count: 160,
    geom: 'slab', dims: { t: 0.004, w: 0.012, d: 0.012 }, density: 960, comp: { water: 0.89, protein: 0.011, fat: 0.001, carb: 0.093, ash: 0.005 }, sugar: 0.45,
    tau100: 240, z: 25, release: 0.35, caramel: 1.4, colors: vc([0.95, 0.93, 0.85], [0.93, 0.88, 0.70]), translucent: true, nodes: 7, flavor: 1.6, soupColor: [0.85, 0.7, 0.4] }),
  veg({ id: 'celery', name: 'Diced celery', icon: '🥬', desc: '2 stalks', mesh: 'dice', tex: 'celery', count: 70,
    geom: 'slab', dims: { t: 0.006, w: 0.012, d: 0.012 }, density: 950, comp: { water: 0.95, protein: 0.007, fat: 0.002, carb: 0.03, ash: 0.008 }, sugar: 0.4,
    tau100: 300, z: 25, release: 0.15, chloro: 600, colors: vc([0.55, 0.78, 0.38], [0.45, 0.72, 0.30]), nodes: 7, flavor: 0.9, soupColor: [0.6, 0.7, 0.35] }),
  veg({ id: 'broccoli', name: 'Broccoli florets', icon: '🥦', desc: '250 g — steam, boil or roast', mesh: 'broccoli', tex: 'broccoli', count: 10,
    geom: 'sphere', dims: { r: 0.018 }, density: 700, comp: { water: 0.89, protein: 0.028, fat: 0.004, carb: 0.066, ash: 0.009 }, sugar: 0.25,
    tau100: 260, z: 25, chloro: 480, release: 0.1, maillard: 1.3, colors: vc([0.30, 0.52, 0.22], [0.18, 0.62, 0.20]), nodes: 8 }),
  veg({ id: 'asparagus', name: 'Asparagus (8)', icon: '🌱', desc: 'Medium spears', mesh: 'asparagus', tex: 'asparagus', count: 8,
    geom: 'cyl', dims: { r: 0.0065, len: 0.18 }, density: 980, comp: { water: 0.93, protein: 0.022, fat: 0.001, carb: 0.039, ash: 0.006 }, sugar: 0.5,
    tau100: 200, z: 25, chloro: 420, release: 0.1, colors: vc([0.42, 0.60, 0.30], [0.25, 0.66, 0.25]), nodes: 6 }),
  veg({ id: 'pepper', name: 'Bell pepper halves', icon: '🫑', desc: 'Red pepper, 2 halves', mesh: 'pepper', tex: 'pepper', count: 2,
    geom: 'slab', dims: { t: 0.006, w: 0.09, d: 0.07 }, density: 950, comp: { water: 0.92, protein: 0.01, fat: 0.003, carb: 0.06, ash: 0.005 }, sugar: 0.7,
    tau100: 260, z: 25, release: 0.15, caramel: 1.2, colors: vc([0.80, 0.08, 0.06], [0.85, 0.12, 0.08]), nodes: 7, skinColor: [0.8, 0.08, 0.06] }),
  veg({ id: 'zucchini', name: 'Zucchini planks', icon: '🥒', desc: '2 × 1 cm planks', mesh: 'zucchini', tex: 'zucchini', count: 2,
    geom: 'slab', dims: { t: 0.01, w: 0.18, d: 0.04 }, density: 950, comp: { water: 0.95, protein: 0.012, fat: 0.003, carb: 0.031, ash: 0.004 }, sugar: 0.6,
    tau100: 160, z: 25, release: 0.3, colors: vc([0.90, 0.92, 0.70], [0.88, 0.90, 0.62]), nodes: 9 }),
  veg({ id: 'corn', name: 'Corn on the cob (2)', icon: '🌽', desc: 'Sweet corn, husked', mesh: 'corn', tex: 'corn', count: 2,
    geom: 'cyl', dims: { r: 0.024, len: 0.18 }, density: 900, comp: { water: 0.76, protein: 0.033, fat: 0.013, carb: 0.19, ash: 0.006 }, sugar: 0.32,
    tau100: 360, z: 25, starch: true, release: 0.05, caramel: 1.2, colors: vc([0.98, 0.82, 0.35], [1.0, 0.86, 0.38]), nodes: 9 }),
  veg({ id: 'mushroom', name: 'Mushrooms (8)', icon: '🍄', desc: 'Cremini — release lots of water', mesh: 'mushroom', tex: 'mushroom', count: 8,
    geom: 'sphere', dims: { r: 0.018 }, density: 600, comp: { water: 0.92, protein: 0.031, fat: 0.003, carb: 0.033, ash: 0.01 }, sugar: 0.3,
    tau100: 150, z: 25, release: 0.5, maillard: 1.5, colors: vc([0.72, 0.58, 0.45], [0.62, 0.48, 0.36]), nodes: 7, flavor: 1.2, soupColor: [0.5, 0.38, 0.28] }),
  veg({ id: 'tomato', name: 'Tomatoes (2)', icon: '🍅', desc: 'Ripe vine tomatoes', mesh: 'tomato', tex: 'tomato', count: 2,
    geom: 'sphere', dims: { r: 0.032 }, density: 1000, comp: { water: 0.945, protein: 0.009, fat: 0.002, carb: 0.039, ash: 0.005 }, sugar: 0.65,
    tau100: 120, z: 25, release: 0.4, caramel: 1.0, colors: vc([0.86, 0.16, 0.10], [0.88, 0.22, 0.12]), nodes: 9, flavor: 1.4, soupColor: [0.85, 0.25, 0.12] }),
  // ---------------- Soup builders ----------------
  meat({ id: 'chickenpieces', cat: 'Soup & Stock', name: 'Chicken pieces (soup)', icon: '🍗', desc: '300 g, 2.5 cm chunks', mesh: 'dice', tex: 'chicken', count: 20,
    geom: 'sphere', dims: { r: 0.0125 }, density: 1060, nodes: 7,
    comp: { water: 0.73, protein: 0.21, fat: 0.05, carb: 0, ash: 0.01 }, colors: MEAT_COLORS.poultry, species: 'poultry',
    collagen: 0.3, patho: PATHO.poultry, target: 'safe', flavor: 2.0, soupColor: [0.9, 0.8, 0.5] }),
  meat({ id: 'bones', cat: 'Soup & Stock', name: 'Beef marrow bones', icon: '🦴', desc: '1 kg — simmer for hours for gelatin-rich stock', mesh: 'bones', tex: 'bone', count: 4,
    geom: 'cyl', dims: { r: 0.03, len: 0.06 }, density: 1350, nodes: 9,
    comp: { water: 0.40, protein: 0.25, fat: 0.20, carb: 0, ash: 0.15 }, colors: MEAT_COLORS.bone, species: 'beef',
    collagen: 2.0, patho: null, target: 'stock', flavor: 3.0, soupColor: [0.7, 0.5, 0.3] }),
];

function veg(o) {
  return { cat: 'Vegetables', kind: 'veg', maillard: 1, caramel: 1, patho: null, target: 'tender', ...o };
}
function vc(raw, cooked) {
  return { raw, mid: cooked, done: cooked, olive: [0.45, 0.48, 0.20] };
}

export const FOOD_BY_ID = Object.fromEntries(FOODS.map((f) => [f.id, f]));

// Cooking fats. smoke = smoke point °C
export const FATS = {
  none:   { name: 'Dry pan', smoke: 999, hBoost: 1.0 },
  butter: { name: 'Butter', smoke: 150, hBoost: 2.2, water: 0.16, solids: 0.01, color: [0.98, 0.86, 0.45] },
  olive:  { name: 'Olive oil', smoke: 195, hBoost: 2.4, color: [0.75, 0.70, 0.25] },
  canola: { name: 'Canola oil', smoke: 230, hBoost: 2.4, color: [0.92, 0.85, 0.45] },
  ghee:   { name: 'Ghee', smoke: 250, hBoost: 2.4, color: [0.98, 0.82, 0.40] },
};

export const DONENESS = {
  beef: [
    { name: 'blue', max: 46 }, { name: 'rare', max: 52 }, { name: 'medium-rare', max: 57 },
    { name: 'medium', max: 63 }, { name: 'medium-well', max: 68 }, { name: 'well-done', max: 999 },
  ],
};
export const TARGETS = {
  beef: { 'rare': [49, 53], 'medium-rare': [54, 58], 'medium': [59, 63], 'medium-well': [64, 68], 'well-done': [69, 75] },
  pork: { 'medium-rare': [57, 60], 'medium': [61, 65], 'well-done': [68, 74] },
  fish: { 'rare': [40, 46], 'medium': [48, 54], 'well-done': [58, 64] },
  egg: { 'runny': [0, 0.25], 'jammy': [0.25, 0.7], 'hard': [0.85, 1.0] },
};
