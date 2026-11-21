---
id: LB-41
title: Block timesteps: revisit only if speed stays short of 50x
kind: idea
status: idea
priority: P3
size: L
area: [perf, sim]
depends: []
owner:
created: 2026-11-21
done:
---
## Why

Block timesteps are built and off. In node they are 1.2x faster, but in Chrome with threaded gravity they are 2 to 13% slower. The owner said to keep them off.

## Done when

- After LB-28, the owner decides whether to revisit them.
- If revisited, they must be faster in Chrome at 64x on seeds 1 to 3.

## Notes

- Source: memory life-born-project ("Block steps committed off").
