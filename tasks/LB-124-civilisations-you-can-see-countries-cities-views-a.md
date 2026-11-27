---
id: LB-124
title: Civilisations you can see: countries, cities, views, a roster and graphic cards
kind: task
status: doing
priority: P1
size: M
area: []
depends: []
owner: claude
created: 2026-11-26
done:
---
## Why

## Done when

## Notes
- 2026-11-26 Capture of today's screens (job tmp `view1/`, seed 2): with 7 live civs the universe shows two or three 9 px rings; territory tint in a galaxy has contrast about 1.1 to 1.3:1 (alpha at most 0.3 on a tint of lightness .34), so it is invisible next to stars; at system zoom the home ring fades to alpha 0.17 and nothing marks a home or colony. No civ list, no jump key, no filter; the HUD civ count shows only on hover. The home globe's stages (sheets D and E) are nearly alike: tinted land and night speckle, no borders or cities. Cards are ALL-CAPS Pixelify Sans rows ("LIFE STEP 7 OF 7", "19 LIGHTS · ... TURNING POINTS 2: THE FILTER, THE LEAP"); digits blur (7 reads as 1). All HUD text is DOM, so a font change is a CSS change. Toasts cover five firsts only; stage changes, patterns, breakaways and later contacts never reach the player. The first-minds tip promises a tint that is not visible yet.
- Model data the page already has (civRows 19 columns, civLights 12, ships, epitaphs, asks): stage, lights and peak, K, P, cover, pattern, turning-point mask, capital, trade links, parent. No population, no countries, no cities.
- Time: at the default clock a civ's rise from farms to starflight is under 0.01 s; of 7 live civs at 54 min, 3 had stayed home and one held more than 2 lights. The redesign needs a way to slow down or look back, not only brighter paint.
- Mock screens for the owner to pick from are being built (job tmp `mock1/`, scratchpad civ-mocks.html): finding them, a roster, the home world with Natural / Countries / Cities views, a closer zoom, a graphic card, text options, watching one civ. Owner question to go with it: countries as a derived look or a simulated model.
- 2026-11-26 Owner picked from the mocks (docs/decisions.md): map A (bold fills) with a civilisations view; roster B (left rail); home world opens on Countries; Closer yes, with clearly different epochs, procedural buildings, cities with a purpose, architecture and palette by kind of life, sci-fi and taller cities in the space ages; card B (one card with tabs) plus a [?] guide on every window and tab; text C (clean body face, pixel titles); watching yes. Countries are simulated (a partial WorldBox-style model), and no save compatibility is owed.
- Mock page: https://claude.ai/artifact/EdojnzWh1DsdocK8NjTvyA ; its sources are in docs/design/2026-11-26-civ-mocks/ (`bun build.ts` there rebuilds the page). The globe, territory and building drawing code there is the visual reference for builders.
- Build order: (1) font swap; (2) map layer and left rail; (3) tabbed card, after the powers batch lands; (4) mixed case for feed, toasts, HUD and help; (5) watch mode and the Closer view, after the camera work (LB-122); (6) [?] guides with scripted screenshots. The country model goes design, pure model, playable lab, then the sim.
- 2026-11-26 Step 1 landed (0eb6d0c): body text in Atkinson Hyperlegible (bundled, tabular figures, slashed zero), pixel face kept for titles and names; tokens --font-body and --font-title; --fs-xs 13 px, --col 280 px. No text or pin changed. Left as before: the planet card with More open scrolls at 1024x768, and settings overlaps the breadcrumb. Running: the map layer and left rail (map5), the world-sim design with the energy ladder (docs/design/2026-11-27-world-sim.md).
- 2026-11-27 For the card builder: the page passes climate 0 to `effectiveSpec` everywhere and never reads `frame.hand`, so once a climate nudge can be given, the page's class and picture will disagree with the sim's. Wire `frame.hand` into the page's planet facts when the hand UI is built.
- 2026-11-27 World sim W1a landed (2c212f0): the pure model in src/systems/world and the lab page world-lab.html. Owner gate: play the lab (farming at Their pace, 100 yr/s; the city age at 10 yr/s; then Default clock). Findings for W1b and W3: (1) at the default clock the whole farm-to-leap arc is inside one frame, so the world appears fully formed: needs an owner call (slow the clock near these ages, or rely on watch mode); (2) cost over budget: desert farming ticks 13 to 15 us and under-ice about 11 us against 10; land build about 10 ms against 5.5; (3) the design's farming pace of 1,000 yr/s is too fast to see a war (the lab uses 100); (4) habitable regions on a temperate world measure 78 to 144, not 50 to 80. Not built: plague, famine, unions, the Fall's own rules, snapshots, the worker scheduler.
- 2026-11-27 Step 2 landed (eb7bb59): map option A, banners, the civilisations view (V), the left rail (option B) with jump-to (J, row click, HUD count). Follow-ups from the integrator's look at the screenshots: (a) a crowded galaxy with 14 civs reads as a patchwork of small blobs with near hues (teal, pink, purple): merge regions more boldly or simplify shapes, and spread the hues; (b) edges are faint over a white core in the default view; (c) an off-screen capital has no banner (clamp to the edge with an arrow); (d) the system-zoom capital label can sit on the planet's own label; (e) growth lines and ended outlines are not saved.
