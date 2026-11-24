---
id: LB-104
title: Bright star in the background of a system view
kind: bug
status: done
priority: P1
size: S
area: [render]
depends: []
owner:
created: 2026-11-24
done: 2026-11-25 1dffe92
---
## Why

The owner sees a bright star in the background at system zoom and is unsure whether it is a second star or a bug.

## Done when

Every bright point in system and planet views is classified; the two bug cases (host drawn twice, near-image duplicate) are asserted absent; a companion reads as a companion.

## Notes

- Likely by design: a binary companion as a sky sun (closeSceneDraw sunsFor) or in the system view (pairs.ts), or a bright neighbour's bloom.
- 2026-11-25 landed (1dffe92): probe on seeds 1, 7, 4103374828 (36 systems): the host star was drawn twice in 9 of 23 planet close-ups, at its map position and as the sky sun (sceneBodies hides the map star only for a self close-up). Fix: the sky sun (and its companion) fades by how far the host is inside the screen (hostInViewShare, 1 at 40 px inside, 0 at the edge), so one host star shows at any zoom and the map star keeps its rings. Re-probe 0 cases. No near-image duplicate found. The other bright points were planet markers with the habitability sparkle and binary companions, by design.
