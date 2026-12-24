---
id: LB-142
title: The system you look at comes first, the outer world after
kind: task
status: doing
priority: P1
size: M
area: []
depends: []
owner: claude
created: 2026-12-23
done:
---
## Why

Owner, playing: "I'd like we prioritize more detailed and simulated behavior inside solar system we look at, and deprioritize outer world a bit, and it is about everything, not only traffic."

## Done when

- The system looked at gets the finer steps, the richer drawing and the first call on the frame and the worker; what is far or out of view is updated less often, with no visible jump on the way back.
- Every path that depends on where the player looks has a deterministic test mode that the goldens use.
- The game is no slower inside a system, and the outer world still gives the same story in outline.

## Notes
- 2026-12-23 Audit: a frame inside a system takes about 5 ms of 16.7; what limits detail is that much of the view stands still. Order: (1) living worlds: storms, lightning, plumes, polar lights, meteors; (2) smooth change between a home world's ticks: lights, building, war fronts; (3) galaxy edges and reading at about 4 Hz while inside a system. Page only.
- 2026-12-23 The owner keeps planets and moons true to the date at slow clocks: no gliding orbits. Finer ticks for a watched world and coarser far gravity are left out: the story would depend on the camera.
- 2026-12-24: part 1 landed, living worlds (`src/render/living/`): sea storms over open water, turning ovals and young storms on giants, lightning (3 starts a second at most on a whole globe), volcano plumes, polar lights, meteors; all from the world's seed, facts and the cloud clock. At most about 0.6 ms more a frame on the largest gas giant. Two reviews. Owed: smooth change between a home world's ticks (part 2).
- 2026-12-24: part 2 built, the way between a home world's ticks (`src/render/way/`): borders flow in cell by cell, fronts, battle marks, scars, towns and roads change one after another, a city's houses go up lot by lot; done in 0.6 to 1 s, never past what the sim said, still under pause, at once under reduced motion. A war no longer blinks. The page only. Carts, boats and aircraft keep their way from map to map. Left: farmland still swaps in whole once baked, and the ground of a world whose climate or land changes can show coarse for a frame or two.
