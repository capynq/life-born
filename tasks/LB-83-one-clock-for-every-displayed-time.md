---
id: LB-83
title: One clock for every displayed time
kind: task
status: done
priority: P2
size: S
area: [ui, clock]
depends: []
owner:
created: 2026-11-22
done: 2026-11-22 7f22c72
---
## Why
Batch C of the 2026-11-22 swarm audit (docs/design/2026-11-22-swarm-audit.md). What the player sees today: Story and log times include the wait before the bang, so one moment reads 56 million years on the HUD and 110 million years in the Story. Late-era ticks are stamped when their hold ends. Orbits and the card YEAR run on different clocks.

## Done when
- The HUD, Story, Timeline, cards and toasts all show the same age for the same moment.
- Rule: One age-since-bang helper and one unit formatter.
- Every item in Notes is fixed, or dropped with a reason written here.

## Notes
Scope: page only.

Items (severity, recheck verdict, audit id):
- high, confirmed, L08-1: Story and log times count from the Big Bang; Timeline counts from the bang
- medium, confirmed, L08-5+L11-2: Late-era ticks stamped at hold end; PEAK label later than marker
- medium, confirmed, L04-2: Orbit animation and card YEAR run on different clocks (LB-5)
- low, confirmed, L04-6: 1x focus line rounds 2.78 Myr up to "3 MILLION YEARS"
- low, confirmed, L04-8: Duplicated time and lifetime constants; two mass clamps
- low, confirmed, L08-12: First metal-rich star picked by array order at 1 s checks (LB-63)
- Done in 7f22c72. Fixed: L08-1, L08-5+L11-2, L04-6, L04-8 (sim copy of lifetimeOf left in features/stellarEvolution, out of page scope). L04-2: fixed by a hover note on the YEAR row (true-speed clock is LB-5). Parked: L08-12, needs a sim birth event (moved to LB-87 sim batch). Browser: Story and Timeline agree for 4 events at 1,200 game-s. Verify: full 2,225 / 5 skip / 0; build OK.
