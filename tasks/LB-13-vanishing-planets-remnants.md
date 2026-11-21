---
id: LB-13
title: Planets vanish silently when a remnant collapses or explodes
kind: bug
status: done
priority: P1
size: S
area: [planets, galaxies, sim]
depends: [LB-3]
owner:
created: 2026-11-21
done: 2026-11-21 3d812f0
---
## Why

When a white dwarf explodes, or a neutron star collapses into a black hole, retireSystem runs before removeBody, so the planets vanish with no toast and no log entry. The code is in galaxy A remnant limits, so it runs only with ?galaxy=a.

## Done when

- Planets of collapsed or exploded remnants become rogues, or are logged, and are never removed silently.
- A test pins it. Only the galaxy-a-resume pin moves, and the commit lists the re-pins.

## Notes

- Probe correction (2026-11-21): neutron stars from star death carry no system record, so the collapse case loses nothing. The real silent loss is the white-dwarf explosion (explode: retireSystem then removeBody deletes the row).

- Source: [plan checks](../docs/design/2026-11-21-plan-checks.md) Q1 (remnantLimits lines 78 to 79 and 93 to 94). The fix waits for LB-3.
- Landed as 3d812f0. The white-dwarf explosion now releases planets like a pair supernova (rogue or destroyed, each with a planetStripped row). The neutron-star collapse case was dead code: no path gives a neutron star a system record. No golden moved; galaxy-a-resume stays 672e401fb5117eb3.
- Real-play check (LB-61 step 0): a mature classic snapshot loaded under A exploded 83 planet-bearing white dwarfs, and all 83 released their planets through the new path (planetStripped, cause supernova).
