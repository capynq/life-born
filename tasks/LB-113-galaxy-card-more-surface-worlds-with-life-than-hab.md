---
id: LB-113
title: Galaxy card: more surface worlds with life than habitable worlds
kind: bug
status: backlog
priority: P1
size: S
area: [ui, life]
depends: []
owner:
created: 2026-11-25
done:
---
## Why

A seed-1 galaxy card (Belakalor, about 3,700 game-s) read HABITABLE WORLDS 84, LIFE ON 284 WORLDS, 191 OF THEM UNDER ICE: 93 surface worlds with life against 84 habitable ones. Likely cause: the habitable count goes through summarizeSystem with traits 0 (LB-7 patch 1), so it misses impact traits (delivered oceans, bare), while life reads the effective spec; or the two counts use different member sets or instants. Shot: jobs tmp life7p3/shots2/galaxy1-card-v3.png.

## Done when

For one galaxy and one frame, the habitable count and the surface-life count use the same host set and the same effective predicate, so surface life never exceeds habitable worlds; a unit test pins it.

## Notes
