---
id: LB-98
title: Sim planet cache thrashes past 512 stars
kind: bug
status: done
priority: P2
size: S
area: [sim, planets, perf]
depends: []
owner:
created: 2026-11-22
done: 2026-11-26 ca1b64a
---
## Why
Sim paths (strip, release, the planet-bearing checks) still read planets through the 512-entry LRU in src/systems/seed.ts, while page paths use the 8,192-entry spec memo (LB-68). Live stars pass 512 by about 600 game-s (561-1,278 seen), so the sim cache can thrash once most hosts are read each pass. LB-68 measured no thrash at 575 hosts; 1,278 hosts was never tested. Found by the 2026-11-22 civ-readiness reader (tmp/review22/civ/civ-ready.md); life and civs will read planets from the sim every pass.

## Done when
- Measure sim-side cache misses per second at 1,200+ live hosts (seed 1, late A run).
- If misses grow with hosts, the sim uses a cache sized to the live host count (or the shared memo), bit-identical (goldens, LONG, 0/2/6 hashes).

## Notes
- Civ-readiness report, risks section; LB-68 (page memo); LB-28 strip skip.
- 2026-11-26 measure (cache26): counters in a copy of HEAD. Each run resumed a track save at 60 or 120 game-min on seed 1 or 3 (1,955 to 2,962 hosts), took 300 warm steps, then 3,000 steps with a frame every 2 steps. `generateSystem` took 2.0 to 12.6 calls per step (most from `formingBits` on young stars in `fillFrame`, all hits) and missed 0.25 to 0.34 times per step (83 to 98% hits); 0.23 to 0.34 of those were re-misses. Misses grow with hosts but cost about 5 us each, about 1.5 us per step, under 0.1% of a step. The re-misses came from `planetsOf` (strip passers), from `outermostOrbit` filling its memo after the resume, and from `candidatesOf`. Life and civs read through `specMemo`, which never re-missed. The pair orbit cache (`cachedOrbit`, a 512-entry FIFO) re-missed 1.7 to 2.3 times per step from `hostFacts`, at 0.22 us each.
- Fix (shared with LB-27): `SYSTEM_CACHE_CAP` 8,192 for the spec LRU and `ORBIT_CACHE_CAP` 8,192 for the orbit FIFO, both above `LIMITS.maxBodies`. After the fix the sim had 0 re-misses for both caches; only first reads of new hosts are left, 0.002 to 0.023 per step. `specMemo` is unchanged.
- Bit-identity: one process ran HEAD, the fix and the fix with both caps at 1, each resuming the 60 game-min saves of seeds 1 and 3 for 3,000 steps with a frame every 2 steps, at 0, 2 and 6 helpers. All three gave the same body hashes at 1,000, 2,000 and 3,000 steps, the same life, civ and galaxy-record digests, and the same frame planet-column hash. Seed 1 ends at body hash 12732e5731d5695b, life 767b55d26495ee0e and civ ad2422df0d8bf9bb; seed 3 ends at 955add3e61be6d3a, 9261554cf8884600 and 4a4db5ac890b8f88. `default-universe-golden` (DEFAULT_GOLDEN) and `galaxy-a-resume` pass unchanged with LONG_GOLDEN=1, and so do `determinism`, `save-components` and `systems`. No pin moved.
- Speed: `scripts/speedLock.ts` in `MODE=marks`, equal state (`FROM=new=base,base2=base`). The arms were HEAD, the fix, and a second copy of HEAD as the noise pair. Each run took 300 warm steps, then 3,000 steps in 300-step turns, at load 5.1 to 5.5 (another builder was running). Ratios are against HEAD:

  | Helpers | Seed, game-min | Fix | Noise pair |
  | --- | --- | --- | --- |
  | 0 | s1, 60 | x0.991 | x0.989 |
  | 0 | s1, 120 | x0.961 | x0.970 |
  | 0 | s3, 60 | x0.997 | x1.002 |
  | 0 | s3, 120 | x1.008 | x0.992 |
  | 6 | s1, 60 | x1.018 | x1.009 |
  | 6 | s1, 120 | x0.970 | x0.982 |
  | 6 | s3, 60 | x0.951 | x0.948 |
  | 6 | s3, 120 | x0.989 | x1.064 |

  Every cell is within noise, as expected: the sim saved about 2 us per step (about 1.5 us of spec misses and about 0.5 us of orbit misses).
