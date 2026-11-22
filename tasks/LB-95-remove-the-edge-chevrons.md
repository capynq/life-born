---
id: LB-95
title: Remove the edge chevrons
kind: task
status: done
priority: P1
size: S
area: [ui, camera]
depends: []
owner:
created: 2026-11-22
done: 2026-11-22 0ec6593
---
## Why
Owner, 2026-11-22: the small arrows at the screen edge show something with no clue what, vanish on zoom out, and can't really be reached. Remove both the galaxy edge markers and the moon close-up's parent chevron.

## Done when
- No edge chevrons are drawn in any view; their modules, wiring, styles, help and legend rows are deleted.
- The galaxy finder (G) still lists and flies to every galaxy.
- Help pins re-pinned on purpose and listed.

## Notes
- Decision: docs/decisions.md 2026-11-22.
- Done in 0ec6593: galaxy markers, moon parent chevron, binary companion chevron and first-light chevron removed (+42 / -864 lines). Full suite 2,218 pass / 5 skip / 0 fail; build OK. Moon close-up checked side by side on old and new code: same zoom and bodies.
