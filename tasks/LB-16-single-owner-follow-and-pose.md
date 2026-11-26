---
id: LB-16
title: One owner for the follow flag and the camera pose
kind: task
status: done
priority: P2
size: M
area: [camera, code-health]
depends: []
owner:
created: 2026-11-21
done: 2026-11-26 01d2e27
---
## Why

galaxyWatch.sel.following is written from four modules, and camera.x, y and zoom from cameraControl, cameraPhase and resume. The frame-order doc counts more than three writers of the camera pose.

## Done when

- GalaxyWatch owns the follow flag behind one API.
- The camera pose has one writer API.
- The behaviour trace stays identical, and the camera probe stays within its ranges.

## Notes

- Source: woolly plan "Follow-up debt"; file-size-limit memory ("two values with more than one writer"); [frame order](../docs/frame-order.md).
- 2026-11-26 (cam16-a): pure refactor. The follow flag (star, body and galaxy) is owned by SelectionControl, the owner of what is selected: every follow decision reads both the star model and the galaxy selection, which only it composes. GalaxyWatch keeps the galaxy selection's storage; `sel` is `Readonly<GalaxySel>` and `GalaxyWatch.setFollowing` is the flag's one write, called only by SelectionControl. Other modules see the star model as a `SelectionView` (read-only), so the compiler holds the rule. New owner methods with the old semantics: `followStar` (backToStar, FeedFocus.jumpToStar, EndedStar, the pending resume select), `dropFollow` (a planet gone rogue), `lockBody` and `unlockBody` (CloseUp); `CameraControl.arrive` calls `setFollowing(true)`, which is the same three branches it inlined. Writers before: cameraControl.arrive, selectionControl (3) for the galaxy flag; cameraControl.arrive, backToStar, feedFocus, endedStar, closeUp (3), eventsPhase, selectionPhase, selectionControl for the star flag. After: SelectionControl only. The camera pose has one write, `Camera.place(x, y, zoom?)` (no clamp, each caller keeps its own bound); zoomTo, setPose, zoomAt, panBy, wrapToBox, holdPeriodFloor, AttachCarry.carry and FollowCentre.follow are built on it. Writers before: cameraControl.stepJob, cameraPhase, closeUp (2), resume, devWiring, framing.home, the two labs, and the Camera, AttachCarry and FollowCentre field writes; after: Camera.place only. tests/one-writer.test.ts greps both rules. Trace byte-identical to base (base run twice, identical); follow probe (seed 7, 1x/4x/16x) matches base on the stable fields. Found, kept as it was: when a followed planet goes rogue, SelectionPhase selects the rogue and then turns the follow off (selectStar keeps the follow, and the old toggle then drops it), now spelled `dropFollow`.
