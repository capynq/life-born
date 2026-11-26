---
id: LB-27
title: Planet system cache (512 entries) is too small for live stars
kind: bug
status: done
priority: P2
size: S
area: [perf, planets]
depends: []
owner:
created: 2026-11-21
done: 2026-11-26 ca1b64a
---
## Why

Planets are derived from hash32(seed, starId) with a 512-entry LRU, but live stars run from 561 to 1,278, so the cache thrashes.

## Done when

- The cache is sized or keyed so that a 1,300-star universe does not regenerate per frame.
- The hit rate is measured, and planets are identical before and after.

## Notes

- Source: [plan checks](../docs/design/2026-11-21-plan-checks.md) Q4 and [code readiness](../docs/design/2026-11-21-code-readiness.md).
- 2026-11-22 swarm audit: L12-civ-17 in LB-91.
- 2026-11-26 measure (cache26): page modules from one tree fed real frames from a sim on another tree, in bun, from track saves at 60 and 120 game-min, seeds 1 and 3 (1,955 to 2,962 hosts, 782 to 1,078 binaries). Each run took 300 warm steps, then 3,000 steps with a frame every 2 steps, in four views (box, galaxy, system fade-in, system). The two system views follow the host with the most hosts around it, and have 2 to 29 hosts on screen. The spec LRU (`generateSystem`) was not the page thrash, because `specMemo` and the galaxy memo shield it. In the box and galaxy views it saw only first reads. In the system views `collectSystems` read 4.8 to 34.7 specs per frame and re-missed 0.005 to 0.45 per frame (0.17 to 0.45 at 120 game-min). The thrash was the pair orbit cache (`cachedOrbit`, a FIFO on the same `LRU_CAPACITY` 512). `drawBodies` calls `pairAt` for every binary on every frame, before any cull, so the cache missed 100%: 827 to 1,151 rebuilds per frame, plus a full pass over the binaries every second from the habitability refresh. In-run timings are inflated by the counters; the batch cost is 0.22 us per orbit rebuild and 2.9 us per spec build (JSC).
- Fix: `SYSTEM_CACHE_CAP` 8,192 for the spec LRU and `ORBIT_CACHE_CAP` 8,192 for the orbit FIFO, both above `LIMITS.maxBodies` (a body has at most one system), with the same policies as before. After the fix every view had 0 orbit misses per frame apart from first sight, and 0 spec re-misses. Not covered: `NamedSystems` (256 entries, selection only) was not exercised; the galaxy measure memo (4,096 entries, cleared when full) never cleared in these windows; `drawBodies` still calls `pairAt` for every binary before any cull. `tests/systems.test.ts` pins the caps above the body cap, and pins that a second pass over 6,000 hosts returns the cached objects. Memory at the cap per realm, estimated from the JSC heap slope (V8 not measured), is about 13 MB of specs (1.6 KB each) and about 1 MB of orbits (128 B each). The peak is about today's, because `specMemo` can already hold 8,192 of the same objects. The floor rises: the spec LRU now keeps up to 8,192 specs where it kept 512, and it does not sawtooth the way `specMemo` does when it clears.
- Page cost, uninstrumented, in bun (not V8), box view, HEAD and the fix alternated twice: `SceneRenderer.draw` went from 3.78-5.13 to 3.31-4.26 ms per frame (0.1 to 0.9 ms less, up to 17%), and the habitability refresh from 0.10-0.19 to 0.07-0.13 ms per frame. The galaxy tracker stayed within noise.
