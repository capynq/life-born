---
id: LB-97
title: Camera zooms out and back when going from a planet to its star
kind: bug
status: done
priority: P1
size: M
area: [camera]
depends: []
owner:
created: 2026-11-22
done: 2026-11-22 da1f54c
---
## Why
Owner, 2026-11-22: "when we are focused on some planet, and then we click on the star in this system, camera jumps outside and only then returns back and zoom in to the star." This was fixed before (de2f72a, c1d148b) and came back.

## Done when
- From a planet, every path to its host star (canvas click, card parent button, breadcrumb) flies straight to the star without zooming out past the system.
- The commit that brought it back is named.
- A regression test fails before the fix and passes after.

## Notes
- LB-81 (seamless zoom) later replaces the close-up ladder; keep this fix minimal.
- Fixed in da1f54c: cause was cameraControl.exitLostBody declining for an on-screen star (offScreenAt), so the phase glided out to the map first. Present in every tree back to de2f72a; LB-77 did not cause it. Canvas click and card parent button: min zoom 19 -> 92.5, 2.6 s -> 1.1 s. Test tests/camera-planet-to-star.test.ts. Full suite 2,220 pass / 0 fail.
