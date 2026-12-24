---
id: LB-141
title: Traffic at every zoom inside the system you look at
kind: task
status: review
priority: P1
size: M
area: []
depends: []
owner: claude
created: 2026-12-23
done:
---
## Why

Owner, playing: "fix the traffic in system drawing, as I see some "shuttles" only on specific zoom in solar system, while when I zoom in closer, it dissapears".

## Done when

- A craft seen in a system stays in view, and grows in detail, from the first zoom that shows it down to the closest look at a world; nothing vanishes or pops on the way in or out.
- Up close more craft and more kinds are seen near the world looked at, each on its real trip where the clock is slow enough.
- Pictures at every step of the zoom are shown to the owner.

## Notes
- 2026-12-24 Built: craft are drawn once, after the close-up; a place is a share of the trip and never comes from the zoom; hop ways go round the star as an arc and round a companion star; at fast clocks a craft whose way has wound a full turn fades out until its next trip. Guards: `tests/craft-zoom.test.ts`, `tests/craft-way.test.ts`.
