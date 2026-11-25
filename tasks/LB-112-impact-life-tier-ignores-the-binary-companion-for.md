---
id: LB-112
title: Impact life tier ignores the binary companion for under-ice worlds
kind: bug
status: done
priority: P2
size: S
area: [life, planets]
depends: []
owner:
created: 2026-11-25
done: 2026-11-25 f6c8057
---
## Why

noteImpact grades a hit's life tier with the shelled test (habitabilityOf without the companion pair), so for about 10% of recorded hits on under-ice (mode 2) worlds the tier disagrees with the world's real mode (found by the LB-7 patch 2 builder). The life sim and the calibration replay both use this tier, so they agree with each other; the tier itself is what is off.

## Done when

The impact life tier uses the world's real mode (pair-aware); scripts/lifeTune.ts re-run and LIFE re-checked against the LB-7 targets in the same change (the life digests move on purpose).

## Notes
- 2026-11-25 fixed in f6c8057 with the other life review findings (cause per slot, late hits, frame rows). The calibration recordings store the tier, so seeds 1 to 3 were re-recorded: 1.4 to 1.7% of hits change tier, all toward shelled. Replay at 100 salts: 0.115 at 60 min, 25% of minds under ice (35% at 90), first minds 33.3 / 33.0 / 34.1 min, 8% under 30 and 0% over 45; at 0.60 and 0.55 the ice share is 23% and 22%. ICE_MINDS_FACTOR stays 0.65. lifeSim matches the replay within one mind per seed at 60 min. Speed: equal-state marks at 1,800 and 3,600 s inside the noise pair. Left open in LB-115.
