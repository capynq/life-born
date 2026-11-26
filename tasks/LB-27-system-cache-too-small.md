---
id: LB-27
title: Planet system cache (512 entries) is too small for live stars
kind: bug
status: doing
priority: P2
size: S
area: [perf, planets]
depends: []
owner: claude
created: 2026-11-21
done:
---
## Why

Planets are derived from hash32(seed, starId) with a 512-entry LRU, but live stars run from 561 to 1,278, so the cache thrashes.

## Done when

- The cache is sized or keyed so that a 1,300-star universe does not regenerate per frame.
- The hit rate is measured, and planets are identical before and after.

## Notes

- Source: [plan checks](../docs/design/2026-11-21-plan-checks.md) Q4 and [code readiness](../docs/design/2026-11-21-code-readiness.md).
- 2026-11-22 swarm audit: L12-civ-17 in LB-91.
