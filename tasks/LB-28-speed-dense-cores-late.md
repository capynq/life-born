---
id: LB-28
title: Speed: dense cores and late-run cost
kind: task
status: done
priority: P2
size: L
area: [perf, sim]
depends: [LB-6]
owner:
created: 2026-11-21
done: 2026-11-21 2817824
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
- Landed as 7fdf2d1 (strip skips hosts whose widest orbit is out of reach) and 2817824 (half-shell neighbour pairs). Both are bit-identical at 39 hash points (0, 2 and 6 helpers), re-proved on 70d603d. Late galaxy A against classic: 1.26 (s2) and 1.28 (s1), against 1.39 and 1.36 before and the accepted 1.34. contact-sorted-cells.patch is parked (second collision path, about 1% on one seed). Result-changing levers: LB-72 (opening angle), LB-73 (star-star broadphase). Not done: the halo field loop interchange (about -0.04 ms, bit-identical, not re-verified) and a Chrome 64x curve. Report: tmp/perfA/perf-A.md (scratch).
