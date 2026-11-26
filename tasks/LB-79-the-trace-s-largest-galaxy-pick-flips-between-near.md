---
id: LB-79
title: The trace's largest-galaxy pick flips between near-tied galaxies
kind: bug
status: done
priority: P3
size: S
area: [tooling]
depends: []
owner:
created: 2026-11-22
done: 2026-11-26 48525a3
---
## Why
scripts/trace.ts selects the largest galaxy for its card step, by star count. When two galaxies are within a star of each other (seed 2 at 900 s: Zoreiel and Lumeida at 78/79), runs on the same tree pick either one. The card labels then differ (SUPERMASSIVE appears only for the one with a central hole). Seen on base b10b65c: base1 and base2 differ only in step 22 (tmp/verify-b15-trace). The metals agent saw the same flip.

## Done when
- The trace picks its galaxy by a stable key (for example the largest by stars, ties broken by name or anchor id, or the galaxy holding a fixed body), and base runs are byte-identical again on seeds where two galaxies tie.

## Notes
- 2026-11-26 ui26: scripts/trace.ts now picks via `pickLargest` (scripts/traceLib.ts): every galaxy within `STAR_BAND` (3) stars of the top count is a tie, and the tie goes to the lowest name (an anchor id fixes it). The pick is a pure function with tests/trace-pick.test.ts (78/79, 79/78, 79/80, 80/79 and the band edges). Output changes wherever a runner-up is within 3 stars of the leader, not only on exact ties; a drift across the band edge can still flip it. Seed 2 at 900 s does not tie at HEAD (108 against 95 stars), so the base-twice run proves stability only. New flag `--seed <n>` (default 7). Base twice on seed 2: byte-identical; the tree with this change differs from base only in the Welcome line ("resumes at #x" became "resumes at # SEC = # MYR").
