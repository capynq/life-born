---
id: LB-76
title: Pair supernovae and binary Type Ia skip galaxy A's escaping wind
kind: bug
status: backlog
priority: P2
size: S
area: [sim, galaxies]
depends: []
owner:
created: 2026-11-22
done:
---
## Why

In galaxy A, single-star deaths, star collisions and the white-dwarf cap send part of their ejecta out of the box through `windOff`. Pair supernovae (`src/features/stellarEvolution.ts`, about :251) and binary Type Ia (`src/features/binaries.ts`, about :255) do not, so A's escaping wind misses those deaths. Found by the LB-63 metals audit.

## Done when

- Pair supernovae and binary Type Ia call `windOff` under galaxy A, like the single-death path.
- `?galaxy=classic` stays bit-identical, and an A test covers one pair supernova.

## Notes

- It moves A's goldens, so it joins the planet re-pin batch (docs/design/2026-11-22-emergent-metals.md, section 10).
