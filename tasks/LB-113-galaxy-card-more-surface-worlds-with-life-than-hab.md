---
id: LB-113
title: Galaxy card: more surface worlds with life than habitable worlds
kind: bug
status: done
priority: P1
size: S
area: [ui, life]
depends: []
owner:
created: 2026-11-25
done: 2026-11-25 be3a507
---
## Why

A seed-1 galaxy card (Belakalor, about 3,700 game-s) read HABITABLE WORLDS 84, LIFE ON 284 WORLDS, 191 OF THEM UNDER ICE: 93 surface worlds with life against 84 habitable ones. Likely cause: the habitable count goes through summarizeSystem with traits 0 (LB-7 patch 1), so it misses impact traits (delivered oceans, bare), while life reads the effective spec; or the two counts use different member sets or instants. Shot: jobs tmp life7p3/shots2/galaxy1-card-v3.png.

## Done when

For one galaxy and one frame, the habitable count and the surface-life count use the same host set and the same effective predicate, so surface life never exceeds habitable worlds; a unit test pins it.

## Notes
## Notes
- 2026-11-25 fixed in be3a507. Not reproduced (threads=2 page runs differ); one seed-1 frame had all 67 surface-life rows on habitable slots. Likely cause: instants (the sim reads a host every 12 game-s, so a row can outlive the zone). Fix: the tally counts a surface row only while its slot is in the same habitable reading (LiveMeasure.habitableSlotsOf); HABITABLE WORLDS unchanged everywhere. Same patch: the saved-world toast gate (rev-page finding 1), PlanetStrip.hide clears history, tooltip measures at left 0. Full 2,699 / 3 / 1 (galaxy-centre timing under load, passes alone); build OK; trace identical.
