---
id: LB-106
title: Short speed gates: lockstep from each arm's own marks
kind: task
status: done
priority: P1
size: S
area: [perf, tools]
depends: []
owner:
created: 2026-11-24
done: 2026-11-25 8fc5261
---
## Why

Full per-window trajectories at 0 and 6 helpers take 2.5 h per batch; the owner asked to speed these runs up.

## Done when

scripts/speedLock.ts times each arm on its own trajectory at 6 helpers with saves at marks, and at 0 helpers from each arm's own saves, with a noise pair; CLAUDE.md Budgets says when equal-state lockstep is enough.

## Notes

- Equal-state lockstep alone misses trajectory-driven cost (galaxy A's late 1.34x came from denser cores, not its rules).
- 2026-11-25 landed (8fc5261): scripts/speedLock.ts (env SEEDS, MARKS, THREADS, ARMS): a 6-helper lockstep with both arms on their own trajectories, saves at the marks, then 0 helpers timed from each arm's own saves (300 warm-up, 600 timed steps), with a base-against-base noise pair; CLAUDE.md Budgets names it. The LB-66 gate ran in about 1 hour for 3 seeds instead of 2.5 hours.
