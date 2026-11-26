---
id: LB-114
title: Seam and cap leftovers from the body-cap review
kind: bug
status: done
priority: P2
size: M
area: [sim, collisions]
depends: []
owner:
created: 2026-11-25
done: 2026-11-26 47dca6e
---
## Why

From the read-only review of bf199af (report: jobs tmp rev-cap/report.txt; repros rev-cap/tree/tests/rev-prefilter.test.ts). Each item changes body state, so they wait for the next body re-pin (join LB-111 or LB-9):
- The LB-73 star prefilter judges star pairs at list-build time; mergeInto then moves and grows a star in the same resolve pass, so a star-star merger the parent caught in that pass lands one step later (rev-prefilter test 1 and 3). Rare: 15,000 steps from the 600 game-s fixture stayed hash-identical with the skip on and off. LB-73's "bit-identical on or off" holds only in practice.
- planetSystems/strip.ts builds its grid without the period (line 46) and uses raw ex/ey (line 86): a star passing across the box seam never strips planets.
- stellarEvolution.ts depositOnto (line 97) uses a raw distance (reach 60): dust across the seam is skipped.
- Two spawners add a body without a bodyRoom check: the pair-death remnant (stellarEvolution about line 289) and the halo anchor (census about line 121). The 60-body margin covers them so far, but a universe past 6,000 bodies makes universeFile.ts refuse the save file.
- Unproven, from the life review: after a merger reset, changeTime reads the remnant's age-0 light curve, so a spell that is habitable again reopens at the next stride read, up to 12 s late.

## Done when

Each item fixed with a test, in one body re-pin listed old to new; or dropped here with a reason.

## Notes

- 2026-11-26 repin12 batch (with LB-111 and LB-115):
  - Prefilter exact by construction (collisions.ts, collisionQueue.ts). The broadphase keeps the star pairs it drops; a star that moves in the resolve pass (absorbs a body, or the seam relabels it) puts its dropped pairs that come later back in line, at the turn they have in the full list; every listed star pair is re-judged with the same apart test at its turn (an apart pair gets no seam relabel). A dropped pair's ids stay stars or are removed through the pass (the only kind change there is a dust igniting; a star that becomes a remnant does so as a new body), so the put-back filter on stars loses nothing. Tests (star-prefilter): the rev-cap scene merges in the same pass; the 600 game-s fixture runs 3,000 steps bit-identical with the skip on and off (38 put-backs). Cost: about 0.04 moved stars per step late (5,400 game-s save, 1,133 dropped pairs per step), so about 42 entries scanned per step.
  - strip.ts builds its grid on the period and reads wrapDelta distances; the passer's position goes to release at its image nearest the host (imageNear in sim/period.ts). Test: seam-wrap (a pass across the seam strips the same planets as inside the box).
  - depositOnto measures wrapped distances. Test: seam-wrap (envelope deposited onto dust across the seam, nothing kept).
  - A pair supernova (its remnant is a new body) waits for the next pass when bodyRoom is 0; halo promotion needs bodyRoom > 0, else the group stays a candidate. Test: body-room. The other adders are net 0 or room-checked (collapse, collapseToHole, assembly, starStar, ejecta, feed, quasar, rogues); starStar's dust remnant can put dust one over the dust cap, never bodies over LIMITS.
  - The changeTime item is proven and fixed: after mergerReset the next read saw the merged star's age-0 light curve at both ends, so a habitable world reopened at that read (up to 12 s late). The merged star is now read at the merger (mergerLife, the traitsLife pattern). Test: life-sim (the new spell starts at the merger, lifeAt moves to it).
  - Pins: only the LONG seed 2 golden moves (1,200 sim-s: hash 5cff55f355f27477 -> 8bceec0e178c1752, life 6e7cc45fe1b7a01b -> 86e1b2a4eb533d98). An instrumented run shows why: by 1,200 s seed 2 puts back 3 dropped star pairs and one of them merges (t = 987 s), the old prefilter's miss; no seam, deposit or body-room path fires. Seeds 1 and 3 run bit-identical to base to 120 game-min. SIM_FINGERPRINT, the other goldens and the life and civ digests do not move, and RULES_VERSION stays 12 (no component, column or state key changes; the dropped pairs live in a WeakMap outside the saved state).

- 2026-11-26 Speed (speedLock, base b6e179c, noise pair): every window +1 to +3% (seed 2 +7.8% at 30 min from 7% more bodies on its own trajectory, +0.6% per body); prefilter re-judging +0.03 ms/step (1.5 to 2.3% of a step), strip grid +0.01.
