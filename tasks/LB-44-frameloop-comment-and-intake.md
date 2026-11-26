---
id: LB-44
title: FrameLoop comment cites the old contract; intake.rendered is dev-only
kind: task
status: done
priority: P3
size: S
area: [code-health, app]
depends: []
owner:
created: 2026-11-21
done: 2026-11-26 5dc5f72
---
## Why

The FrameLoop class comment still cites the old T0 to T27 contract, and intake.rendered is read only by a dev hook.

## Done when

- The comment points to docs/frame-order.md, as a single block comment if one is needed.
- intake.rendered is removed or its use is justified.

## Notes

- Source: [frame order](../docs/frame-order.md) debt list, and woolly plan "Frame-order doc placed".
- 2026-11-26 bugs27: the `FrameLoop` comment now points to docs/frame-order.md (`tickContext.ts` too); `intake.rendered` is removed (set in `ViewPhase.settle`, read only by the dev hook `galaxyCentroid`, which now reads the latest frame and `nearImage`s it itself; the hook has no caller in tests or scripts). docs/frame-order.md step 8 and the debt list updated. Ready for review.
