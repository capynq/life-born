---
id: LB-98
title: Sim planet cache thrashes past 512 stars
kind: bug
status: doing
priority: P2
size: S
area: [sim, planets, perf]
depends: []
owner: claude
created: 2026-11-22
done:
---
## Why
Sim paths (strip, release, the planet-bearing checks) still read planets through the 512-entry LRU in src/systems/seed.ts, while page paths use the 8,192-entry spec memo (LB-68). Live stars pass 512 by about 600 game-s (561-1,278 seen), so the sim cache can thrash once most hosts are read each pass. LB-68 measured no thrash at 575 hosts; 1,278 hosts was never tested. Found by the 2026-11-22 civ-readiness reader (tmp/review22/civ/civ-ready.md); life and civs will read planets from the sim every pass.

## Done when
- Measure sim-side cache misses per second at 1,200+ live hosts (seed 1, late A run).
- If misses grow with hosts, the sim uses a cache sized to the live host count (or the shared memo), bit-identical (goldens, LONG, 0/2/6 hashes).

## Notes
- Civ-readiness report, risks section; LB-68 (page memo); LB-28 strip skip.
