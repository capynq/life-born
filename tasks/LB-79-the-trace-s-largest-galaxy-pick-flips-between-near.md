---
id: LB-79
title: The trace's largest-galaxy pick flips between near-tied galaxies
kind: bug
status: doing
priority: P3
size: S
area: [tooling]
depends: []
owner: claude
created: 2026-11-22
done:
---
## Why
scripts/trace.ts selects the largest galaxy for its card step, by star count. When two galaxies are within a star of each other (seed 2 at 900 s: Zoreiel and Lumeida at 78/79), runs on the same tree pick either one. The card labels then differ (SUPERMASSIVE appears only for the one with a central hole). Seen on base b10b65c: base1 and base2 differ only in step 22 (tmp/verify-b15-trace). The metals agent saw the same flip.

## Done when
- The trace picks its galaxy by a stable key (for example the largest by stars, ties broken by name or anchor id, or the galaxy holding a fixed body), and base runs are byte-identical again on seeds where two galaxies tie.

## Notes
