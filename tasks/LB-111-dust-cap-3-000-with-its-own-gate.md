---
id: LB-111
title: Dust cap 3,000 with its own gate
kind: task
status: doing
priority: P2
size: S
area: [sim]
depends: []
owner: claude
created: 2026-11-25
done:
---
## Why

The cap66 runs (LB-66) show dust at 2,407-2,467 on seed 1 after 80 game-min, so LIMITS.maxDust 2,500 will bind beyond 120 min.

## Done when

maxDust is raised (about 3,000) or the binding is shown harmless, with its own speed gate (scripts/speedLock.ts, each arm on its own marks) and the late star-formation numbers compared.

## Notes
