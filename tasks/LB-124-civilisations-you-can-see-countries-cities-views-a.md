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
