---
id: LB-110
title: Galaxy card with More open reaches the viewport bottom
kind: bug
status: done
priority: P3
size: S
area: [ui]
depends: []
owner:
created: 2026-11-25
done: 2026-11-25 4e80245
---
## Why

With More open, the galaxy card (Belakalor, seed 1) reaches the viewport bottom in a 713 px tall window; the metals inputs and the sparkline sit flush at the edge.

## Done when

A long card scrolls inside itself with a margin at the bottom, at 713 px and smaller heights.

## Notes
- 2026-11-25 filed from the play-check: /Users/capynq/.claude/jobs/29385350/tmp/basics3/shots/s1-galaxy-click-collapsed.png (open state). Pre-existing in kind (before LB-105 all rows showed).
- 2026-11-25 closed by evidence (capture pack D/lb110.json on 4e80245): galaxy card with More open at 713 px ends at 669 (44 px margin, no inner scroll needed); at 600 px it ends at 584 (16 px margin), scrollHeight 649 in 564, and the wheel scrolls it (scrollTop 0 to 85). Fixed along the way by the calm-cards and tooltip work.
