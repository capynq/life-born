---
id: LB-106
title: Short speed gates: lockstep from each arm's own marks
kind: task
status: next
priority: P1
size: S
area: [perf, tools]
depends: []
owner:
created: 2026-11-24
done:
---
## Why

Full per-window trajectories at 0 and 6 helpers take 2.5 h per batch; the owner asked to speed these runs up.

## Done when

scripts/speedLock.ts times each arm on its own trajectory at 6 helpers with saves at marks, and at 0 helpers from each arm's own saves, with a noise pair; CLAUDE.md Budgets says when equal-state lockstep is enough.

## Notes

- Equal-state lockstep alone misses trajectory-driven cost (galaxy A's late 1.34x came from denser cores, not its rules).
