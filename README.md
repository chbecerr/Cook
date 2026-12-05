# Hearth — a cooking physics & chemistry sim

A fully front-end cooking simulator: a 3D kitchen and backyard BBQ where food is
cooked by a real heat-transfer and food-chemistry model. Everything runs in the
browser, with no build step and no server code, so it can be hosted on GitHub Pages as-is.

## Play

Serve the folder with any static server, for example:

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

To host it on **GitHub Pages**: open the repo's *Settings → Pages*, pick
*Deploy from a branch*, choose the branch, and set the folder to `/ (root)`. Three.js is vendored
in `lib/three/` and `.nojekyll` is included, so there is nothing else to configure.

## Stations

- **Stovetop:** four gas burners with cast iron, stainless, non-stick, carbon-steel
  wok, saucepan, stockpot or deep-fryer. You choose the cooking fat (butter browns
  and burns, each oil has its own smoke point), pans can have lids, and you can
  baste, flip and season. Soup takes up flavour, gelatin, emulsified fat and starch.
- **Oven:** a thermostat that cycles, plus bake, convection or broil modes, a
  door you can open (heat loss) and a sheet tray.
- **Charcoal kettle grill:** coals that burn down, vents, a lid and dome
  temperature, direct and indirect zones, grill-bar marks, fat flare-ups, wood
  smoke and foil wrapping (Texas crutch).
- **Sous-vide** circulator bath.
- **Resting board:** carry-over cooking, and juices settling.

Time runs from paused up to 600× speed.

It works on **phones and tablets** too:
- In portrait, a bottom tab bar switches between the Pantry, the Cook controls and
  the Inspector.
- In landscape, the panel sits on the right.
- The camera re-centres on whatever part of the screen is left uncovered.
- Drag to orbit, pinch to zoom, and tap a piece of food to inspect it.

## What is simulated

- **Heat conduction** through each food item:
  - slabs are a 1-D chain of nodes through the thickness;
  - round foods are radial shells, with a surface split into sectors so turning matters.
  - Heat capacity and conductivity change with water, fat and protein content as
    the food cooks, and with freezing (latent heat).
- **Surface heat transfer:**
  - contact conduction;
  - convection;
  - radiation from flames, coals, elements and the oven cavity;
  - boiling water, frying oil and sous-vide bags.
- **Water:**
  - evaporative cooling of a wet surface, which explains why a crust won't brown until the surface dries;
  - juice pushed out by protein contraction;
  - moisture migrating inward, which produces the brisket stall;
  - drips and steam;
  - pasta absorbing water.
- **Chemistry** as Arrhenius or logistic kinetics:
  - Maillard browning, caramelisation and charring;
  - myosin, actin and myoglobin denaturation, which set doneness and colour;
  - collagen shrinking, then dissolving into gelatin;
  - fat rendering;
  - starch gelatinisation and pectin softening;
  - chlorophyll loss;
  - egg white and yolk setting, and the green ring on overcooked eggs;
  - dry-brine salting.
- **Food safety:** pathogen log-reduction from D and z values. Bacteria sit on the surface of
  whole muscle but throughout ground or poultry meat.
- **Environment:** altitude changes the boiling point; salt raises it. Ambient
  temperature and humidity can be set.
- **Scoring:** when you serve a dish it is scored on doneness, evenness, crust,
  juiciness, resting, safety, seasoning and serving temperature.

## Code layout

```
js/sim/      physics helpers, food database, FoodItem (FV model + kinetics),
             appliances (vessels.js), World, scoring (assess.js)
js/render/   Three.js scene, procedural textures and food geometry, food shader,
             appliance visuals, particles
js/ui.js     DOM panels, inspector, charts
js/audio.js  procedural WebAudio sizzle, boil and fire sounds
tests/       headless Node sanity checks (node tests/simcheck.mjs)
```
