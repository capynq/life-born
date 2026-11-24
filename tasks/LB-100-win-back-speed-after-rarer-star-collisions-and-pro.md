---
id: LB-100
title: Win back speed after rarer star collisions, and probe black-hole capture
kind: task
status: done
priority: P1
size: M
area: [sim, perf]
depends: []
owner:
created: 2026-11-24
done: 2026-11-24 a82d486
---
## Why
Star collisions were about half of all star endings, so the player kept losing the star they followed. The owner approved `GALAXY_A.starPass` 0.25 (collisions drop to 9-13% of endings), but collisions were model A's main early baryon sink: the universe keeps about 26% more stars and the sim runs x1.14-1.21 slower from 20 min, over the 10% budget. Black holes now take about half of all endings.

## Done when
- A wind setting (or another lever) brings every time window within about 10% of the old starPass-1 speed, with collisions at most about 10-13% of endings and model A's gates passing.
- Black-hole capture is measured, and a setting is either adopted or rejected with the reason.
- Each adopted setting lands with its re-pins listed and `LONG_GOLDEN=1` passing.

## Notes
- Probe report: tmp/collide23/report.md (starPass); follow-up probe collide23b (wind, capture).
- Owner decision 2026-11-23: land 0.25 now, accept the cost for now, then win speed back; probe capture too.
- 24 Nov, probe collide23b (tmp/collide23b/report.md): wind cannot win speed back without metals falling below the old base (leave 0.5). Adopted starAbsorbStick 0.5. Rejected: capped holes skip stars, a smaller star contact radius, slower gas cooling (defers gas, later metals lower). Owner: accept the cost, then a bit-identical speed pass on gravity:tree and collisions.resolve.
- 24 Nov, speed pass perf24 (bit-identical, 4597ecb + a82d486): contact search sweeps cells sorted by key; cooling neighbours reuse the sweep; halo drag skips empty cells. Paired lockstep at 50-70 min: x0.947 (0 helpers), x0.885 (6 helpers); late x0.946 / x0.880. Hash equal at 0/2/6 helpers on 3 seeds to 4,200 s and late. Correction (same day): per window against the old starPass-1 base this is an estimate from two separate pairings, not a measurement: about x1.06 (30-50 min), x1.08 (50-70), x1.11 (70-90) and x1.13 (90-110, one seed) at 0 helpers. So early windows are likely inside the 10% budget and late ones likely still 11-13% over; the owner accepted the cost (2026-11-24). A direct paired lockstep of the old knobs against HEAD would settle it. Left for a later re-pin: LB-72 theta 1.5 (tree x0.85-0.90), dropping the dirty re-evaluation (about 7% of tree time), LB-73 star-star prefilter (-0.05 to -0.1 ms/step). Report: tmp/perf24/report.md in the session job folder.
- 24 Nov, measured directly (speed24, OLD 0369b35 vs HEAD, lockstep with a twin noise arm 0.999-1.008): at 0 helpers NEW/OLD 0.97 (0-10 min), 0.95 (10-20), 1.03 (20-30), 1.05 (30-50), 1.07 [1.03-1.12] (50-70), then one seed 1.10 (70-90), 1.13 (90-110), 1.00 (110-120). With 6 helpers (seed 1, the browser case): 1.00 / 0.94 / 1.00 / 1.03 / 1.04. Seed means stay inside the 10% budget to 70 min; one seed is over at 50-70 (1.12) and the long seed at 90-110 (1.13), all from gravity:tree carrying 15-30% more stars. Report: tmp/perf24/../speed24/report.md in the session job folder.
