---
id: LB-15
title: selectBody with follow does not set followsBody after a galaxy
kind: bug
status: done
priority: P2
size: S
area: [camera, selection]
depends: []
owner:
created: 2026-11-21
done: 2026-11-26 8f5585c
---
## Why

After a galaxy is selected, selectBody(id, true) sets the follow flag but not followsBody, so the two flags disagree.

## Done when

- After a galaxy selection, then a body selection with follow, both flags agree.
- A test pins it. LB-16 may fix it on the way.

## Notes

- Source: woolly plan, "selectBody followsBody" in the backlog.
- 2026-11-26 (bugs26): `following` true with `followsBody` false for a plain star is what the F key gives (a star is not a body), so that part is not a bug. What did reproduce was the dev hook: `selectBody(id, true)` called `selectStar` (which keeps a follow carried over from a followed galaxy or star) and then a blind `toggleFollow()`, which turned the follow off. `SelectionControl.setFollowing(on)` is now the one idempotent write (it sets `followsBody` from `bodyOfSelection()`), `toggleFollow()` is the F key through the same owner, and the dev hooks (`selectBody`, `selectPlanet`, `followProbe`, `followLargestGalaxy`) go through it. Other direct writers (`backToStar`, `feedFocus`, the phases) are left for LB-16. Pinned in tests/follow-selection.test.ts. Needs the owner to close.
