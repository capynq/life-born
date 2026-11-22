---
id: LB-97
title: Camera zooms out and back when going from a planet to its star
kind: bug
status: doing
priority: P1
size: M
area: [camera]
depends: []
owner: claude-session-29385350
created: 2026-11-22
done:
---
## Why
Owner, 2026-11-22: "when we are focused on some planet, and then we click on the star in this system, camera jumps outside and only then returns back and zoom in to the star." This was fixed before (de2f72a, c1d148b) and came back.

## Done when
- From a planet, every path to its host star (canvas click, card parent button, breadcrumb) flies straight to the star without zooming out past the system.
- The commit that brought it back is named.
- A regression test fails before the fix and passes after.

## Notes
- LB-81 (seamless zoom) later replaces the close-up ladder; keep this fix minimal.
