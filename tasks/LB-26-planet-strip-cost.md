---
id: LB-26
title: Planet strip cost grows with planet-bearing hosts
kind: task
status: backlog
priority: P2
size: M
area: [perf, planets]
depends: [LB-6]
owner:
created: 2026-11-21
done:
---
## Why

planetSystems.strip costs 0.29 ms per call at the start and 1.30 ms at 60 minutes. It tracks hosts that carry planets, not their neighbours, and adds about 0.10 ms per step to galaxy A late runs.

## Done when

- Strip cost at 60 minutes is within 1.5 times its start value (a proposed threshold, to confirm with the owner).
- The change is tagged bit-identical or re-pinned, and the timing per call is reported.

## Notes

- Source: woolly plan (galaxy A build, "strip cost tracks planet-bearing hosts"); owner rule on perf after additions (docs/decisions.md).
