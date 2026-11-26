---
id: LB-24
title: Red giant card shows 5.9 Gyr left (not reproduced in code)
kind: bug
status: dropped
priority: P2
size: S
area: [ui, sim]
depends: []
owner:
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
- 2026-11-26 bugs27: not a card bug, closed by reason. The card line is `(1 - fuel) x lifetime(mass)` (`lifeLabel`), and a giant needs fuel >= 0.9 (`STELLAR.giantFrom`), so a giant has at most 0.1 x lifetime left. 5.9 Gyr left means a lifetime of 59 Gyr, a star of about 0.5 Msun (56.6 Gyr, giant from about 18,300 game-s, left 5.7 Gyr; 0.6 Msun leaves 3.6 Gyr, 0.8 Msun 1.75 Gyr, 1 Msun 1.0 Gyr). That is reachable in a session at the top years-per-second stop (about 5 min of wall time). Headless seed 1 to 3,000 game-s: 487 giants seen, the worst one 1.04 Msun with 0.89 Gyr left. Design note for the owner, not a bug: giants of low-mass stars last billions of years because the giant phase is the last 10 percent of life.
