---
id: LB-100
title: Win back speed after rarer star collisions, and probe black-hole capture
kind: task
status: doing
priority: P1
size: M
area: [sim, perf]
depends: []
owner: collide23b probe (Opus)
created: 2026-11-24
done:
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
