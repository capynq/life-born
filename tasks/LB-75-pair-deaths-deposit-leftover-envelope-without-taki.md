---
id: LB-75
title: Pair deaths deposit leftover envelope without taking it off the pair body
kind: bug
status: doing
priority: P2
size: S
area: [sim, binaries]
depends: []
owner: orchestrator
created: 2026-11-22
done:
---
## Why

`pairSupernova` and `pairWhiteDwarf` deposit their leftover envelope on nearby gas through `settleEnvelope` (`src/features/stellarEvolution.ts`, about :267 and :343), but take only the emitted part off the pair body (about :281 and :341). The pair body ends up heavier than its record by the deposited mass, so mass is created. It happens only when the dust cap or the body room limits `emitEjecta`: not in three 40-min runs, but likely under crunch or near the dust cap. Found by the LB-63 metals audit.

## Done when

- The pair body loses everything that left it: emitted plus deposited.
- A test drives a pair death with the dust cap full and checks that total baryon mass is conserved.

## Notes

- Owner, 2026-11-22: fix now, on its own re-pin, before the planet flips.
- The metals prototype already takes the deposited metal off the body.
