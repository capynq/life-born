---
id: LB-117
title: Life on the globe from the first step
kind: task
status: done
priority: P1
size: M
area: [life, render]
depends: []
owner:
created: 2026-11-25
done: 2026-11-26 e887524
---
## Why

All three readers of the capture pack (tmp/capture/readers p1, p3) found that life steps 1 to 5 look like plain ocean or ice worlds: the globe changes only at step 3 (oxygen sky) and step 6 (green land), and under-ice worlds look like lifeless icy ones. The life design (docs/design/2026-11-24-life.md) already has the shore-mat and ocean-bloom paint layers, which LB-7 patch 3 did not build (SurfaceState is bench-only).

## Done when

A world with life reads as alive on the globe from step 1 (a faint shore mat or ocean bloom), with a visible under-ice sign (for example a faint glow or tint under the shell), each step a little stronger; dim and distinct from real bodies; globe crops for every step, surface and under ice; pixel pins moved on purpose and listed.

## Notes
- 2026-11-26 Built: 7 rungs (minds = 7); under ice only 1, 4, 5 and 7 occur. Bloom is aqua, not green (palette). Constants BLOOM_COVER, SHORE_COVER, ICE_STRENGTH in src/surface/lifePaint.ts tuned by eye. Not smoke-tested live in a browser; headless renders and unit tests only.
