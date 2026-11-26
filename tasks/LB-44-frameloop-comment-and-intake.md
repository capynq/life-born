---
id: LB-44
title: FrameLoop comment cites the old contract; intake.rendered is dev-only
kind: task
status: doing
priority: P3
size: S
area: [code-health, app]
depends: []
owner: claude
created: 2026-11-21
done:
---
## Why

The FrameLoop class comment still cites the old T0 to T27 contract, and intake.rendered is read only by a dev hook.

## Done when

- The comment points to docs/frame-order.md, as a single block comment if one is needed.
- intake.rendered is removed or its use is justified.

## Notes

- Source: [frame order](../docs/frame-order.md) debt list, and woolly plan "Frame-order doc placed".
