---
id: LB-115
title: Life leftovers from the sim review
kind: bug
status: doing
priority: P3
size: S
area: [life]
depends: []
owner: claude
created: 2026-11-25
done:
---
## Why

From the LB-112 fix batch (life112 report, jobs tmp life112/). None shows in play today; each is a small disagreement between paths.
- Back-fill moves walk.at to the bin end (backfill.ts:84-85), so it applies at most one hit per slot per bin while live play applies each. Fixing it moves the fixture life digest.
- ageHost keys on pair.mA (habitability.ts:92) and never ages B; modeAtAge and habitableUntil age a pair by lifetime(pair.mA), wrong in stage wdStar when A is the dead star. Measured: 0 real slots differ (the engulf cut covers mid orbits; the companion dominates close orbits).
- When a companion leaves a slot out (pairKeepsPlanet), the life entry is dropped, losing tries and cause; if the slot returns it restarts at tries 0 with the same draws. Keeping an ended mode-0 entry would change the frame rows and the page: a design choice.

## Done when

Each item fixed with a test (one life-digest re-pin, listed), or dropped here with a reason.

## Notes
