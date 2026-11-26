---
id: LB-111
title: Dust cap 3,000 with its own gate
kind: task
status: done
priority: P2
size: S
area: [sim]
depends: []
owner:
created: 2026-11-25
done: 2026-11-26 47dca6e
---
## Why

The cap66 runs (LB-66) show dust at 2,407-2,467 on seed 1 after 80 game-min, so LIMITS.maxDust 2,500 will bind beyond 120 min.

## Done when

maxDust is raised (about 3,000) or the binding is shown harmless, with its own speed gate (scripts/speedLock.ts, each arm on its own marks) and the late star-formation numbers compared.

## Notes

- 2026-11-26 repin12 batch: kept at 2,500; the binding is harmless to 120 game-min. Seeds 1-3 (lambda, 6 helpers) run bit-identical to 120 game-min at maxDust 2,500 and 3,000 (body hash equal at 30, 60, 90 and 120 min; the cap reaches its ceiling, 2,500 or 3,000, by 20 min). After the first 10 min no step has dust at the cap, no envelope death sees zero headroom, and the feed's due mass, summed over halos, stays at 3-16 at each window end (it does not back up). Dust per 10-min window (end / peak) at 2,500: seed 1 rises to 1,944 / 2,039 at 120 min (window peak 2,326 at 70), seed 2 to 2,141 / 2,219 (base tree 2,227 / 2,358), seed 3 to 1,874 / 1,990. Star births per window are equal in both arms (seed 1: 200, 116, 130, 96 from 90 to 120 min). The cap66 dust levels (2,407-2,467) are gone on today's tree. When it does bind, nothing is lost: ejecta stay in the remnant, the feed and jets wait. Past 120 min it is unmeasured, like the body budget there; extrapolating seed 2's climb puts it at 2,500 near 150 game-min. Raising maxDust would also not reach saves, which store maxCap in the dustCap state. The task's own speed gate is moot for an unchanged limit.

- 2026-11-26 Kept at 2,500: harmless to 120 game-min. Past 120 unmeasured; seed 2's climb reaches 2,500 near 150 game-min. Reopen if a later-game measure shows it binding.
