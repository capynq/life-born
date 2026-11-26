---
id: LB-24
title: Red giant card shows 5.9 Gyr left (not reproduced in code)
kind: bug
status: doing
priority: P2
size: S
area: [ui, sim]
depends: []
owner: claude
created: 2026-11-21
done:
---
## Why

An explorer play test saw a red giant with 5.9 Gyr left. Code says Flag.Giant needs fuel of at least 0.9, so the number did not reproduce from code and needs a live check.

## Done when

- The case is reproduced live, or closed with the reason written down.

## Notes

- Source: plan page explorer findings. The pulsar and supernova masses were fixed in the truth pass (woolly plan). The supernova mass labels are in [LB-22](LB-22-mass-labels-follow-sim.md).
- 2026-11-22 swarm audit: CARD-3 in LB-87.
