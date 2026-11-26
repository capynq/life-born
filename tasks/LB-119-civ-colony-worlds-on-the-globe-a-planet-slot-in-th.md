---
id: LB-119
title: Civ colony worlds on the globe: a planet slot in the civ light table
kind: task
status: done
priority: P2
size: M
area: [civ, render]
depends: []
owner:
created: 2026-11-26
done: 2026-11-26 9944fc6
---
## Why

C6 (cf9ac12) built the colony-world globe look (lights only, cover at most 0.18), but it is not wired: the civ light table (`civLights`) ships sysId and host, not which planet slot a colony sits on, so `worldLookup.civOf` returns -1 and settled worlds show nothing on the globe.

## Done when

The civ light frame table carries the settled planet slot (the light's richest or habitable slot, as the model picks it), the page wires `civOf` to it, and a settled world shows the colony look; frame-only change (no save component, no RULES bump), worker.test transferables listed; the C6 colony pin holds.

## Notes

- Also: the render bench test in tests/surface-world.test.ts has no timeout and timed out once under load (7.6 s; 2.1 s alone).
