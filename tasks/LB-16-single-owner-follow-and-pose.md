---
id: LB-16
title: One owner for the follow flag and the camera pose
kind: task
status: doing
priority: P2
size: M
area: [camera, code-health]
depends: []
owner: claude
created: 2026-11-21
done:
---
## Why

galaxyWatch.sel.following is written from four modules, and camera.x, y and zoom from cameraControl, cameraPhase and resume. The frame-order doc counts more than three writers of the camera pose.

## Done when

- GalaxyWatch owns the follow flag behind one API.
- The camera pose has one writer API.
- The behaviour trace stays identical, and the camera probe stays within its ranges.

## Notes

- Source: woolly plan "Follow-up debt"; file-size-limit memory ("two values with more than one writer"); [frame order](../docs/frame-order.md).
