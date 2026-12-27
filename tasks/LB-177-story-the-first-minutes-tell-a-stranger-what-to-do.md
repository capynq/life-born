---
id: LB-177
title: Story: the first minutes tell a stranger what to do
kind: task
status: done
priority: P1
size: M
area: [ui]
depends: [LB-172]
owner: claude
created: 2026-12-27
done: 2026-12-27
---
## Why

A stranger who knew nothing of the game played it after LB-172, and got from the hole to the first shore without ever knowing what to do or why. They clicked the icons on the ring for ten pictures, flew about under "A D TURN" with nothing to fly to, met needs before the first landing whose picture (a beam on a ball) told nothing, and were asked for fuel while the water for it was in their hands. Landing near the rim of a planet's disc showed the ground as a dark square against space, which the owner had complained of before.

## Done when

- [x] No edge of the baked ground shows as she comes down, at any landing point, zoom and window size (`tests/story-fall-rim.test.ts`).
- [x] On the ring stands Space alone, large, held down in a loop; the mouse only when it is switched on. Any other key or a click is answered by Space.
- [x] W is the first tip in flight, and the nearest world with a ground has a ring, or its light at the edge of the picture, until he landed once.
- [x] Before the first landing no need speaks unless it is nearly empty. A need shows what is wrong and the thing that mends it, not the scan.
- [x] A need whose remedy is in his hands is silent.
- [x] At the first landing her broken parts are ringed, then the view goes to the nearest iron and back; the iron is asked for before the water.
- [x] In the menu Story comes first and is chosen, and both ways to play have their line.

## Notes

Nothing waits longer than before: the look at her parts and the iron fits in the quiet that was there before the first tip.

Left to the low flight (LB-176): over deep water, where she cannot come down, "Space down" must not be lit.
