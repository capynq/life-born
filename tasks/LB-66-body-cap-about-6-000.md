---
id: LB-66
title: Body cap about 6,000
kind: task
status: done
priority: P1
size: M
area: [sim, perf]
depends: [LB-28]
owner:
created: 2026-11-21
done: 2026-11-25 bf199af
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
- 2026-11-25 landed (bf199af): LIMITS.maxBodies 6,000 (dust 2,500), ROGUE.maxActive 160, paid by the LB-72/73 batch at theta 1.4. Every 6-helper window to 120 game-min at or below the 5,000-cap build (whole runs 0.90 / 0.94 / 0.91 on seeds 1 to 3; worst window 0.998 against noise 1.001); 0 helpers from each arm's own saves 0.83 to 0.98. New arm: 0 steps at bodyRoom <= 0 and 0 rogue refusals (base: 4,000 steps on seed 3; 206 / 235 / 528 refusals); body peaks 4,571 / 5,258 / 5,021. The payment is shown to 120 game-min only. Stars at 120 min -8.6% / -1.4% / +2.1% (trajectory spread: theta 1.5 had less seed-1 deficit with more error). Browser: seed 2 crossed 5,000 bodies at about 8,040 game-s with 0 errors; a run to 17,300 game-s had 0 errors; tests/page-at-cap.test.ts pushes 6,000 bodies through intake, draw and the tracker. Full 2,629 / 3 / 0; LONG 5/0; build OK. Re-pins: DEFAULT_GOLDEN cd7231e9eb152efd -> 056cb8eeaef466da, seed 1 at 3,000 steps 52360423fc3007b7 -> 426d430c2685b908, LONG 15ef5c911ea80a25 -> cc4b03a51a75a4a9 and 366c38731d72513f -> 5cff55f355f27477, galaxy-a-resume 0d70576126239e3d -> c80c858cdc4c4a30; RULES_VERSION stays 10. Dust follow-up LB-111.
