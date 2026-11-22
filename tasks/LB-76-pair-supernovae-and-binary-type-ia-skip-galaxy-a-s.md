---
id: LB-76
title: Pair supernovae and binary Type Ia skip galaxy A's escaping wind
kind: bug
status: done
priority: P2
size: S
area: [sim, galaxies]
depends: []
owner:
created: 2026-11-22
done: 2026-11-22 43692d6
---
## Why

In galaxy A, single-star deaths, star collisions and the white-dwarf cap send part of their ejecta out of the box through `windOff`. Pair supernovae (`src/features/stellarEvolution.ts`, about :251) and binary Type Ia (`src/features/binaries.ts`, about :255) do not, so A's escaping wind misses those deaths. Found by the LB-63 metals audit.

## Done when

- Pair supernovae and binary Type Ia call `windOff` under galaxy A, like the single-death path.
- `?galaxy=classic` stays bit-identical, and an A test covers one pair supernova.

## Notes

- Owner, 2026-11-22: fix now, on its own re-pin, before the planet flips.
- Landed as 43692d6. galaxy-a-resume saves at 23,400 and resumes at 25,200 (bf3181bbc2cebf5f, was 672e401fb5117eb3 at 21,600/23,400), because under the fix no sticky hole exists yet at 21,600. The short goldens never reach a pair supernova, so SIM_FINGERPRINT did not move; the tracer commit bumps RULES_VERSION, so saves take the tolerant path anyway.
