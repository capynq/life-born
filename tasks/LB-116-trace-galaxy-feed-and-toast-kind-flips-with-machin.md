---
id: LB-116
title: Trace: galaxy feed and toast kind flips with machine load
kind: bug
status: done
priority: P2
size: S
area: [tools, galaxies]
depends: []
owner:
created: 2026-11-25
done: 2026-11-26 c1537c0
---
## Why

scripts/trace.ts is the gate for pure page moves (a pure move must give byte-identical JSON), but two steps are not stable: steps galaxy-feed (21) and galaxy-toasts (27) record kinds[0] "galaxy-forms" in some runs and "galaxy-other" in others, on the same tree (capture pack G: trace-1 and trace-2 equal, trace-3 differs; also seen by the clock builder on base under load and by the life patch 3 builder). The page galaxy tracker runs on wall-clock time (every 2 s), so which galaxy event comes first depends on load. Every refactor that meets the flip has to rerun the trace.

## Done when

Five back-to-back trace runs on one tree, under normal load, give byte-identical JSON: either the trace records these two steps in a load-free form (for example the set of galaxy event kinds over the leg, sorted, or a wait until the first galaxy event settles), or the tracker gets a deterministic test mode the trace uses. No change to the game.

## Notes
- 2026-11-26 Fixed in scripts/traceLib.ts (one pattern). Caveat: if load ever lands a second galaxy event before the sim-900 pause the kinds could differ again; none in six runs.
