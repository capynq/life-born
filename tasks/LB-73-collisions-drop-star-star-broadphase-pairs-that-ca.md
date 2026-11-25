---
id: LB-73
title: Collisions: drop star-star broadphase pairs that cannot touch (re-pin)
kind: task
status: done
priority: P3
size: S
area: [sim, perf]
depends: []
owner:
created: 2026-11-21
done: 2026-11-25 bf199af
---
## Why

79% of the late broadphase pairs are star-star pairs that cannot collide. Dropping them early is estimated at up to −0.15 ms per step. It changes no physics, only which seam image a body is stored at, so it changes the state hash.

## Done when

- A prototype measures the saving with lockstep pairs, the gates hold, and the patch joins a re-pin batch with its pins listed.

## Notes

- Source: tmp/perfA/perf-A.md section 4 (LB-28). It was not prototyped. Another option, parked: contact-sorted-cells.patch, which is bit-identical and gives −0.05 ms on seed 2 and about 0 on seed 1, but adds a second collision path.
- 2026-11-25 landed (bf199af): star-star collision prefilter, bit-identical on or off over 3,000 steps; pairs per step 964 -> 382 at theta 1.4; collision resolve about -32% at 6 helpers late.
- 2026-11-25 review (rev-cap): "bit-identical on or off" holds only in practice. A star that absorbs a small body in the resolve pass can reach a skipped star pair, whose merger then lands one step later; 15,000 steps from the 600 game-s fixture stayed hash-identical. Fix filed in LB-114.
