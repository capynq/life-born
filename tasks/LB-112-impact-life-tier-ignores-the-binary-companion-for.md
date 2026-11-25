---
id: LB-112
title: Impact life tier ignores the binary companion for under-ice worlds
kind: bug
status: backlog
priority: P2
size: S
area: [life, planets]
depends: []
owner:
created: 2026-11-25
done:
---
## Why

noteImpact grades a hit's life tier with the shelled test (habitabilityOf without the companion pair), so for about 10% of recorded hits on under-ice (mode 2) worlds the tier disagrees with the world's real mode (found by the LB-7 patch 2 builder). The life sim and the calibration replay both use this tier, so they agree with each other; the tier itself is what is off.

## Done when

The impact life tier uses the world's real mode (pair-aware); scripts/lifeTune.ts re-run and LIFE re-checked against the LB-7 targets in the same change (the life digests move on purpose).

## Notes
