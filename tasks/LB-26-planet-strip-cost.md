---
id: LB-26
title: Planet strip cost grows with planet-bearing hosts
kind: task
status: done
priority: P2
size: M
area: [perf, planets]
depends: [LB-6]
owner:
created: 2026-11-21
done: 2026-11-21 7fdf2d1
---
## Why

planetSystems.strip costs 0.29 ms per call at the start and 1.30 ms at 60 minutes. It tracks hosts that carry planets, not their neighbours, and adds about 0.10 ms per step to galaxy A late runs.

## Done when

- Strip cost at 60 minutes is within 1.5 times its start value (a proposed threshold, to confirm with the owner).
- The change is tagged bit-identical or re-pinned, and the timing per call is reported.

## Notes

- Source: woolly plan (galaxy A build, "strip cost tracks planet-bearing hosts"); owner rule on perf after additions (docs/decisions.md).
- Fixed by 7fdf2d1 (LB-28). The strip skips hosts whose widest orbit is inside the passer cutoff, so it stops rebuilding about 570 systems per pass. Strip time in late galaxy A goes from 0.17 to 0.20 ms (0.34 to 0.54 ms in long processes) to 0.08 to 0.11 ms, and stays flat.
