---
id: LB-109
title: Seam on a supermassive hole lens at max zoom
kind: bug
status: backlog
priority: P3
size: S
area: [render]
depends: []
owner:
created: 2026-11-25
done:
---
## Why

At max zoom (1920) on supermassive hole 19228 (Quidra, feeding, seed 1, about 3,000 game-s) the lens shows a hard vertical straight edge on the upper-left arm (x about 572, y 60 to 300 in a 1280x713 view).

## Done when

No straight seam in the lens at any size; triaged first on b648206 (the r 24 look is byte-identical across LB-103).

## Notes
- 2026-11-25 filed from the play-check: /Users/capynq/.claude/jobs/29385350/tmp/basics3/shots/h2-deep-full.png.
- 2026-11-25 triage (offline, r 24): pre-existing, byte-identical on b648206; not a table, slice or ladder seam. It is the disc's near outer rim at 80 degrees inclination (R_DISC_OUT 26: rim ellipse about 120 x 21 px, so about 80 art px read nearly straight), made hard because logP falls from -1.8 to -5.1 within about 2 px at the last annulus. Fix when worth it: fade the last annuli and the last table cover rows; that moves the close-hole and close-hole-ref 24 px pins on purpose. Shots: jobs tmp hole103/shots/lb109-full-0.png, lb109-pre-full-0.png, lb109-table24.png.
