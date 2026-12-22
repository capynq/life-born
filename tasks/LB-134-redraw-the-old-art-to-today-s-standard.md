---
id: LB-134
title: Redraw the old art to today's standard
kind: idea
status: doing
priority: P2
size: M
area: []
depends: []
owner: claude
created: 2026-12-22
done:
---
## Why

Owner, 2026-12-22: "consider redesigning old sprites and generation ... find with few agents a places we can improve design in to match our higher standars". The bar is the hexagon-plate swarm they picked the same day (LB-133).

## Done when

- The owner has picked from the before and after sheets, and each picked redesign is in the game, with real screenshots sent.
- Nothing got slower on screen.

## Notes

- 2026-12-22 **Audit, space** (drawn, sent, not picked yet), in suggested order: inside a system (belts, orbits, comet tails); star deaths (a shell shaped by what is left, four nebula shapes); stars on the map (size and glow from mass; the civilisation square moves to the star's edge); star close-ups (too slow while zooming in the sketch, fix first). Later: the Singularity, a star torn apart by a hole, star birth, old remnants close up.
- 2026-12-22 **Audit, interface** (drawn, sent, not picked yet), in suggested order: shields of peoples (shape from the home world, a sign on it); bottom bar and small icons; pictures in the story; card portraits (build with the star close-ups, one look). Later: opening and welcome back, legend swatches.
- 2026-12-22 Owner: also redraw how galaxies look zoomed out, and black holes, with a few animated versions of black holes and neutron stars. Pictures first. This answers the audit's "keep the feeding hole as it is".

- 2026-12-22 **Audit, worlds** (drawn, sent, not picked yet): solid worlds lit from their star with real relief (the base for the rest); planets in the system view cut from their own surface and lit; giants and rings; living worlds, clouds and night towns. Then impact scars, moons, city marks. New detail must be page-only, seeded from the surface: the home-world model reads today's heights and biomes, so changing those would force a worlds re-pin. The bake (16 to 300 ms in the sketch) must be sliced.
- 2026-12-22 **Suggested build order over all areas** (sent to the owner): solid worlds; inside a system (planets, belts, orbits, comets as one job); shields; star deaths; giants, rings and living worlds; stars on the map, close up and on cards as one job; bottom bar, icons and story pictures. Galaxies, black holes and neutron stars join once picked. Sheets and sketch code: scratchpad `art-audit/` (space, ui, worlds).
- 2026-12-22 **Owner: "Build all seven"**, in the suggested order. Sheets and sketches are kept in `docs/design/2026-12-22-art-redesign/`. Step 1 starts once the LB-133 work in the tree (plates, slower wars, planet fixes) is tested and committed.
- 2026-12-22 **Owner: "Build them all"** on galaxies (A with C's points) and ten black hole and neutron star versions. Build order now: solid worlds; inside a system; shields; star deaths with holes and neutron stars; giants, rings, living worlds; stars at every size; galaxies; bottom bar, icons, story pictures.
  - Galaxy facts for the builder: today's tracker label reads 40-star galaxies as 66% elliptical, 24% irregular, 10% disc and never spiral, while about 70% are spinning discs after 3,000 game-s; use halo size (steady) and spin with enter 0.50 and leave 0.25; add the turn up step by step; open discs toward face-on as you zoom in; bake tails; A is at the 1.5 ms limit of `galaxy-form-budget` and must be trimmed; read the look every 2 s.
  - Hole facts: page data covers all ten; jets and torn star need a small page module that remembers a hole's last event; the quiet hole bends the real star field, not a painted sky; torn star, spun up, newborn and jets are too slow as sketched (2.3 to 3.6 ms close up).
- 2026-12-22 **Step 1, solid worlds, built** (page only, `src/render/relief/`, not committed yet): a relief layer baked in slices from each world's seed, lit from the star. Chrome: a repaint of a turning large globe 9 to 21% slower (R240 about 7 to 8.3 ms), still and zooming the same or faster; accepted by the integrator, because it fits a frame. Being polished: ice-shell cracks too busy. Clouds look flat on the new ground (step 5). Step 2 (inside a system) started.
- 2026-12-22 **Step 1, solid worlds, landed.** Ice-shell cracks redrawn (0.9 to 4.4% of the surface, was 8.5 to 12.6%; bake about 57 ms, was about 80, in slices under 1 ms). An independent review found five faults, all fixed: coarse ground at the start of a class change, new ground at step 0 of a change within a class, half-pixel offset of small globes, people's paint lost on cloud-covered home worlds, a giant's card redrawing forever. Gate on a clean copy: full suite 0 fail, build. Pins: 14 temperate digests in `close-globe`, `portrait-identity` a26111aa to 938ad721, 8 in `civ-paint`; the world goldens did not move. The two 96 px timing tests now warm up first (`tests/helpers/warmDraw.ts`), limit unchanged: bun's engine runs the shader uncompiled for hundreds of draws after a new kind of world; Safari shares that engine and is not tested.
  Owed: no true crescent, hot rock mostly one red, `[?]` guide pictures. Steps 2 (inside a system) and 3 (shields) are being built.
- 2026-12-22 **Step 3, shields of peoples, landed** (page, plus four frame-only epitaph columns; no golden, digest or save moved). 60 charges in two sizes, four home shapes, gem, torn banner, grey and cracked. A breakaway wears its own charge, not its parent's as drawn: after a reload the page can no longer know a dead parent. Two independent reviews: a gone people changed shield after a reload, its pattern faded, the gem vanished at death, old news showed a whole shield for a gone people, open cards kept an old shield; all fixed with tests. Gate on a clean copy: 3,931 pass, 0 fail, long goldens and build. Pins: LEGEND hash 3141159250 to 3232816722; the emblem hash `b141ea35` in `card-unit` replaced by `tests/shields.test.ts`; `CIV_EPITAPH_COLUMNS` 6 to 10.
  Owed: a living people whose home star is gone and whose world record was trimmed shows a plain land shield after a reload (needs a home-system column in `civRows`); the `[?]` guide pictures show the old shields.
- 2026-12-22 **Step 2, inside a system, built, not committed:** being polished (planets half again larger while small, slow single draws up to 22 ms while zooming in, crown in the capital banner). Step 4 (black holes, neutron stars, star deaths) is being built.
- 2026-12-22 Owner: some peoples get flags and names that nod to classic sci-fi peoples from films, as recognisable as copyright allows, not recreated. Being designed first (original names and drawings only, rare, matched to true facts).
- 2026-12-22 Owner approved 16 sci-fi peoples with bent classic names (docs/decisions.md); being built, rare (about 1 or 2 among 50 peoples). Before publishing: a lawyer checks the names. Portraits of peoples beside the shield on the card: being designed.
- 2026-12-22 **Step 4B, star deaths, built, not committed** (page only; drawing them is faster than before, no pin moved).  Owner wants the nebulae to linger in galaxies: being added.
- 2026-12-22 **Step 4A, black holes and neutron stars, built, not committed** (page only). Five holes (quiet, sipping, feeding, jets, tearing a star) and five neutron stars (newborn, pulsar, spun up, magnetar, cooling), one look on the map, close up and on the card. Some versions cost 0.3 to 0.7 ms more a frame close up; median frame gap unchanged at 16.7 ms. Only `HOLE_LADDER_PIN` moved.  Left: card words do not name the new versions (sipping, torn, newborn, magnetar).
- 2026-12-22 Portraits of peoples designed (docs/design/2026-12-22-art-redesign/peoples/), waiting for the owner's pick: layout A (portrait beside the shield) is recommended, and a breakaway gets its own face. No faces in the list or the news.
- 2026-12-22 Owner approved the portraits: layout A, a breakaway's own face. Being built. Step 4A's review found nothing serious; its small fixes and card words for the new kinds are being made.
- 2026-12-22 **The 16 sci-fi peoples are built, not committed**: rare, no doubles, one line on the card, names and spares in `src/ui/nodText.ts`. A frame-only `civRows` column (birth system) also fixes the shield of a living people whose home star is gone. No golden, digest or save change. 
- 2026-12-22 Sci-fi peoples: review found nothing serious (one inline-worker case fixed); full suite 3,946 pass, 4 skip, 0 fail, long goldens and build ok. Committed.
- 2026-12-22 **Step 2, inside a system, built, not committed**: small lit globes, solid orbit arcs, belts, giants' rings, comets with two tails, names and banners that never touch a planet or each other. World surfaces are made in slices of about 1 ms a frame: no draw over 8 ms on a slow zoom in (one of 10 to 12 ms on a cold flight straight in: a small task of its own). Two reviews running.
- 2026-12-22 **Lingering nebulae built**: a dead star's cloud settles and stays 1 to 2.5 minutes at 1x (some 4), at most 7 a galaxy and 40 in all, and comes back after a reload (not the clouds of white dwarfs in pairs or of stars that left no body). `LEGEND` pin 3232816722 to 2574713468.
- 2026-12-22 **Step 4 landed: black holes, neutron stars, star deaths and lingering nebulae** (page only). Reviewed three times; 4,016 tests pass, `LONG_GOLDEN` 6 pass. Pins moved: `HOLE_LADDER_PIN`, `LEGEND`.
- 2026-12-22 **Portraits of peoples landed** (page only): 60 bodies and the sixteen special peoples, a face of their own for breakaways, grey and cracked for ended peoples. Reviewed; 4,038 tests pass. The system's reduced-motion setting is now heard while the game is open (`src/ui/motion.ts`). Known: clothes can change colour after a reload, because the map hue does; a people that ended before the stars shows the earliest backdrop (the epitaph keeps only whether it reached the stars); the civ guide's pictures wait for the last re-shoot.
- 2026-12-22 **Step 2 landed: inside a system** (page only; `src/surface` generators now run in slices, same bytes). Reviewed four times; 4,093 tests pass (one timing test failed under load, passes alone), `LONG_GOLDEN` 6 pass. Pin moved: `swarm-unchanged` system view to `[2367821054, 2367821054, 3083049388]`. Left: one draw of 10 to 12 ms on a cold flight straight in; at the handover the focused planet's surface can turn a little (view turn, clouds, companion light); more moon paths pass half the gap to a neighbour than before.
