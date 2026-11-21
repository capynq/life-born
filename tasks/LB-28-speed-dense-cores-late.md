---
id: LB-28
title: Speed: dense cores and late-run cost
kind: task
status: doing
priority: P2
size: L
area: [perf, sim]
depends: [LB-6]
owner: orchestrator
created: 2026-11-21
done:
---
## Why

Late galaxy A runs 1.34x slower (accepted). In Chrome at 64x, speed falls from about 17x to about 10x in the first hour, and the worker is the limit (serial cooling, collisions, halo field). Galaxy A late cost is tree 0.81 ms, collisions 0.22 ms and strip 0.10 ms.

## Done when

- A per-phase profile against the commit before LB-6 is run. Each candidate is tagged bit-identical or re-pin.
- Accepted wins land, and the late window stays within the accepted 1.34x.
- The 64x curve is reported by window, and the late body count (4,988 seen at 72.9x) is checked.

## Notes

- Sources: woolly plan (perf rounds, starPass re-tests, coolSlope); owner rule on perf after additions (docs/decisions.md). Rejected perf round 2 patches are not in the repo.
- 2026-11-21: speed investigation started after the A acceptance (Opus, scratch tmp/perfA): phase profile at 0–60, 120–180 and 180–290 min, candidates tagged bit-identical or re-pin, bit-identical wins handed back as patches. Covers LB-26 too.
