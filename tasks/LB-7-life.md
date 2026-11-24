---
id: LB-7
title: Life: each habitable world rolls its own ladder
kind: task
status: next
priority: P1
size: XL
area: [life, planets, sim]
depends: [LB-85, LB-65, LB-62, LB-66]
owner:
created: 2026-11-21
done:
---
## Why

Life is the missing rung of the chain. The owner decided: life is common, there is no fixed start date, nothing is scripted, life has some strategy, and minds appear in about one big galaxy in two.

## Done when

- A per-star life component with its own keyed hash32 draws, always registered (restore throws on an unregistered component).
- A per-world habitability history (when each world was habitable, and why it stopped) feeds the rolls and the star card.
- A shared habitability predicate drives the rolls. A world keeps rolling while it is habitable, and impacts or its star can reset it.
- The ladder runs from light-eaters to oxygen, complex cells, many-celled life and land. Each step has a timescale and may never happen.
- A life digest pin and a rules version exist. Names-events may gain life events only, and other goldens are unchanged.
- Minds appear in about one big galaxy in two (advisor value p = 0.2 per world, to calibrate).

## Notes

- Sources: [life model](../docs/design/2026-11-21-life-model.md), [code readiness](../docs/design/2026-11-21-code-readiness.md), plan page v2 (decided life direction).
- Uses the galactic habitable zone (LB-35) when it lands.
- 2026-11-22 swarm audit: L04-5 in LB-85; L12-civ-1, L12-civ-4, L12-civ-5+VL12-1, L12-civ-9, L12-civ-20, L12-civ-6 in LB-91.
- 2026-11-23 owner: no minimum habitable window (life advances only while habitable; a break sets it back). Minds odds: one table, about 0.1 to 0.15 per long-lived world, tuned to minds in about one big galaxy (80+ stars after about 30 min) in two on seeds 1 to 3 (docs/decisions.md).
- 2026-11-24: depends on the pieces, not the LB-6 umbrella (L12-civ-20). The component and history can be built once the planet rules freeze (LB-85, LB-65); the minds odds are calibrated last, after LB-62 and LB-66, because every result-changing sim batch moves star and world counts.
- 2026-11-24 owner: icy ocean worlds may climb the full ladder, minds included (holdsHiddenOcean in src/systems/habitability.ts is the hook). They are about 8% of planets at 30 min against about 1.8% surface-habitable, so with one minds table they would dominate: the calibration must say how many minds come from under ice, and the ladder may run slower there (no sunlight for photosynthesis); bring the numbers to the owner before tuning.
