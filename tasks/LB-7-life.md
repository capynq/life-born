---
id: LB-7
title: Life: each habitable world rolls its own ladder
kind: task
status: doing
priority: P1
size: XL
area: [life, planets, sim]
depends: [LB-85, LB-65, LB-62, LB-66]
owner: life7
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
- 2026-11-24 design: [life](../docs/design/2026-11-24-life.md). State is SystemRecord.life (one entry per ever-habitable slot; no component), keyed hash32 draws, one sim predicate slotMode on LB-65's effective spec, a 1 Hz tick in post (order 29), seven rungs (build time + memoryless wait + pass), a four-rung under-ice ladder, locked worlds 1.5x slower with a 1 Gyr flare wait, 10 km impacts slow the clock, backfill from the pure light curve (fixture 0d09c47 has no bornAt), one frame.life table, a life digest pin. Measured: a big galaxy has a median 13 surface worlds habitable 3 Gyr or more by 60 min (not 4 to 7); M = 0.5 and I = 0.25 give minds in 47% of big galaxies at 60 min, 23% from under ice; first minds at 31 to 38 game-min. Re-run scripts/lifeCalibrate.ts after LB-66. Patches: pure, sim (after LB-65), page, calibrate.
- 2026-11-24 owner on the design: keep about 0.1 to 0.15 per long-lived (3 Gyr) world, not the galaxy target (most big galaxies get minds, often several); judged by 60 min; under ice about a quarter; locked worlds slower with a 1 Gyr flare wait; firsts "First life" and "First minds" follow the Codex rules. Note: with the design's passes the per-3-Gyr-world chance is about 0.08 x M, so M alone cannot reach 0.1 to 0.15; the calibration must raise the hard-step passes too, and recheck that the first civilisation still lands at about 30 to 45 min and that the civ counts fit LB-29's caps.
- 2026-11-24 replay (design section 11): rate at 60 min is about 0.21 x the product of the passes; minds by 60 min 7 to 15 per universe; the first civilisation lands at 26 to 38 min, early against 30 to 45. Tuning picks (advisor, the owner delegates numbers): target 0.115 per 3-Gyr world; P2 0.95, P4 0.85, P5 0.90, P6 0.95, M about 0.83, I about 0.45; a jittered minimum habitable age before minds or a slower ladder to move the first civilisation into 30 to 45 min (replay round 3 running). Constants live in LIFE and are provisional until the 6,000 cap and the bare retune; the calibration script asserts the criteria.
- 2026-11-24 section 12 pick (provisional; advisor accepted): minds floor 1,700 game-s from the start of the continuous habitable run (+-15% keyed jitter; minds arrive at max(earned, start + floor)), M 0.92, I 0.42, passes P2 0.95, P4 0.85, P5 0.90, P6 0.95. Measured: rate 0.103 per 3-Gyr world at 60 min, 8 to 11 minds per universe, about 70% of big galaxies with minds, first minds median 32.6 to 38.4 min by seed (pooled 15% under 30, 5% over 45), 12% of surface ladders stop for good (rung 4 hardest). Shares are judged pooled over seeds and salts (one universe is one draw); the per-seed median is the hard check. Relaxation order for the re-run after the 6,000 cap and the bare retune: retune the floor for timing first; if the rate falls under 0.10, P6 to 1.0, then M cap 0.95, then P5 0.93; never P4. Build checks: the floor needs the continuous-run start in saved state (add a field if LifeSlot.since resets on a surface/ice switch, inside the same RULES_VERSION bump); scripts/lifeTune.ts in the repo imports the impact constants from src/systems/bombardment.ts and re-fits the shower boost; run it once with the final bare value before fixing the floor.
- 2026-11-25 patch 1 landed (dce6202): src/systems/life.ts (246), lifeClock.ts (62), LIFE in src/config.ts, slotMode in habitability.ts (summarizeSystem output unchanged); tests/life-ladder.test.ts (35, digest d79ffc50fb7c517c). LifeSlot carries run (start of the continuous habitable run) apart from since, so the minds floor survives a surface/ice switch; lock is a per-call input, not saved. Picks left open by the design: a merger ends the run; a spell end bumps tries; the deep-survive coin is keyed by (bin, tries). No sim pin moved; full 2,661 / 3 / 0. Next: the calibration replay on the re-pinned sim (bf199af, bare 0.03), then patch 2 (sim).
- 2026-11-25 calibration replay (5a7668e, scripts/lifeTune.ts 2476705; real recorded hits, 100 salts, seeds 1 to 3 on bf199af): M 0.92 unchanged, I 0.42 -> 0.65, minds floor 1,700 -> 1,800 s (advisor pick: timing by the floor, rate at the 0.115 aim). At 60 min: 0.115 per 3-Gyr world (85 such worlds per universe), 12.6 minds per universe (13.3 / 10.0 / 14.5; a record, not a gate: the old 8 to 11 came from the smaller sim), 24% under ice, 70% of big galaxies with minds; first minds p50 33.3 / 33.0 / 34.2 min, pooled 8% under 30 and 0% over 45. Watch: ice share 34% at 90 min; rate 0.232 at 90 min. The replay leaves out merger resets and reuses one hit realisation: provisional until patch 2 reports the sim's own rate, ice share and first-minds times at 60 min on seeds 1 to 3; retune M once there if they differ by more than about 10%.
