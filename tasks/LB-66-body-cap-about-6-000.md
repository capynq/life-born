---
id: LB-66
title: Body cap about 6,000
kind: task
status: next
priority: P1
size: M
area: [sim, perf]
depends: [LB-28]
owner:
created: 2026-11-21
done:
---
## Why

The perf package freed headroom for about 2 to 3 more galaxies' worth of bodies, which needs LIMITS.maxBodies of about 6,000. The crunch peak runs close to today's 5,000 cap.

## Done when

- maxBodies about 6,000 with speed inside the agreed budget per window, measured with lockstep pairs.
- The crunch peak stays under the new cap.

## Notes

- Split out of LB-6 on 2026-11-21: with saves surviving updates (LB-4) each piece can land behind its own switch, off path bit-identical, and flip on its own.
- Source: perf report (perf package A+B+C) in the session plan; LB-28.
- 2026-11-22: since LB-13, seed 4103374828 sits at 4,834-4,940 bodies from 120 sim-min on (LB-61 re-measure), close to the 5,000 cap. Rogue planets from exploding white dwarfs are bodies.
- 2026-11-24 owner: cap about 6,000 paid for by LB-72 and LB-73 in the same re-pin, measured per window at 0 and 6 helpers.
- 2026-11-24 recheck: effective ceiling 4,940 (60 margin); seed 2649322170 touches it at 90-112 min. The bigger loss is ROGUE.maxActive 64: from about 51 min, rogue planets are dropped silently (about 515 by 91 min; planetStripped with rogueId null, no feed). Decide the rogue limit with the cap.
- 2026-11-24: fold the unwrapped halo distances galaxyB found (census.ts insideAnyHalo, capturePass, drainPass, encounterPass, groupStats r50; smbhCentral.ts hostMassWithin) into this re-pin.
