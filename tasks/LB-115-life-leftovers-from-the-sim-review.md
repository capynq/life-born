---
id: LB-115
title: Life leftovers from the sim review
kind: bug
status: done
priority: P3
size: S
area: [life]
depends: []
owner:
created: 2026-11-25
done: 2026-11-26 47dca6e
---
## Why

From the LB-112 fix batch (life112 report, jobs tmp life112/). None shows in play today; each is a small disagreement between paths.
- Back-fill moves walk.at to the bin end (backfill.ts:84-85), so it applies at most one hit per slot per bin while live play applies each. Fixing it moves the fixture life digest.
- ageHost keys on pair.mA (habitability.ts:92) and never ages B; modeAtAge and habitableUntil age a pair by lifetime(pair.mA), wrong in stage wdStar when A is the dead star. Measured: 0 real slots differ (the engulf cut covers mid orbits; the companion dominates close orbits).
- When a companion leaves a slot out (pairKeepsPlanet), the life entry is dropped, losing tries and cause; if the slot returns it restarts at tries 0 with the same draws. Keeping an ended mode-0 entry would change the frame rows and the page: a design choice.

## Done when

Each item fixed with a test (one life-digest re-pin, listed), or dropped here with a reason.

## Notes

- 2026-11-26 repin12 batch (with LB-111 and LB-114):
  - Item 1 fixed: the back-fill applies every hit of a bin whose spell began before the bin closed (entry.since, as impactLife), each banked to the bin end. Test: life-hooks (5 hits with a double bin; the old rule gave 4).
  - Item 2 fixed: ageHost ages the living star (primaryMassOf: B in wdStar and accreting), keeps the dead A at its systemLight share, and counts B only in a close pair; modeAtAge and habitableUntil use the living star's lifetime (turningMassOf). Tests: habitability-age (close and wide wdStar, the forecast horizon; the direct reference follows the new rule). No pinned life digest moved.
  - Item 3 dropped: it cannot occur. A pair attaches at the star's birth (binaries installs after planetSystems, so the record exists) and hideOrbits masks every slot its stable range leaves out; the range is fixed per star and mask bits never clear, so no entry is ever opened on such a slot and none can return.
