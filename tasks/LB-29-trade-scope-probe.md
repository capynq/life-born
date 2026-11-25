---
id: LB-29
title: Probe: how many systems and trade links the economy can handle
kind: task
status: done
priority: P2
size: S
area: [economy, perf]
depends: []
owner:
created: 2026-11-21
done: 2026-11-24 3c7475b
---
## Why

The owner wants trade between systems. The open question is how many systems and links fit in the speed budget. Civilisations must be probed before they are built.

## Done when

- A headless probe reports system and link counts that keep speed within budget at 1x speed and 64x, on three seeds.
- The answer is written to docs/design.

## Notes

- Sources: plan page v2 "Still being checked" (economy scope); [colonies](../docs/design/2026-11-21-colonies.md).
- 2026-11-24: the civ clock design (docs/design/2026-11-24-civ-clock.md section 6) sets the probe: a stub civ loop in lockstep with the real sim at 30, 60 and 120 min, sweeping settled lights 50 to 3,000, links 2 to 8 per light and trade cadence 4 to 32 steps, at 0 and 6 helpers; budget about 0.2 ms per step for all civ work and under 0.02 ms idle.
- 2026-11-24 owner: when caps bind, civ updates get coarser instead of waiting. The probe should report the coarsening curve too (cadence as a function of settled lights and links that keeps each window within budget).
- 2026-11-24 probe: [trade scope](../docs/design/2026-11-24-trade-scope.md). 500 settled lights, 4 links each, trade every 8 steps fit if LB-9's code stays under about 0.12 us per light and 0.03 us per link update; all civ work at most 0.12 ms per step (the strictest cell: 6 helpers at 30 min), lights and trade 0.08 ms as one constant; fine tier at most floor(300 / us per tick) ticks per step; a count-only coarsening curve (cadence first, then light period). LB-9 must refit its own weights with the lockstep harness.
- 2026-11-25 (LB-9 C2 r2) The open-light counter here tests only mask against the full slot set and ignores never (metal rule) and the inner cut, so its counts run about 20% high (seed 1 at HEAD: 861 vs 691 at 30 min, 1,381 vs 1,208 at 60). Design section 2.5 quotes these counts.
