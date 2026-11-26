---
id: LB-114
title: Seam and cap leftovers from the body-cap review
kind: bug
status: doing
priority: P2
size: M
area: [sim, collisions]
depends: []
owner: claude
created: 2026-11-25
done:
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
