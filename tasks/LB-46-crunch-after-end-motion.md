---
id: LB-46
title: Crunch: the view still moves after the end
kind: bug
status: done
priority: P3
size: S
area: [endings, render]
depends: []
owner:
created: 2026-11-21
done: 2026-11-26 3e42cae
---
## Why

After the crunch ends, the view still moves at about 90,000 px a second. The base build does this too.

## Done when

- The view holds still after the end, checked against a paused base shot.

## Notes

- Source: woolly plan, E2a fix round ("crunch after-end motion is pre-existing, base 90k px/s").
- 26 Nov (fate26): after the end nothing moves: camera pose, drawn body positions and the frame clock are exact over 10 to 60 s, on the default view, after a touch, while following a galaxy, and after a reload at the end (`tests/after-end-hold.test.ts`). The only change on screen is the end twinkle, by design (8e6dad3). The motion the report describes is real but sits in the last seconds before the end, and it is a view jump: the sim moves the low corner of its box window (`originX/Y`, for example at game-s 3592.03 and 3597.07 of seed 1), `ViewPhase.build` wraps the camera into the new window, and the crunch `FinaleGuide` then sets back its fixed first pose, which is no longer in the window. The view is imaged around the wrapped camera and drawn from the unwrapped one, so every body lands a whole box period (5,167 world units, about 1,280 px at zoom 0.083) off screen for about 5 s of wall time, and the sky is blank under the white-out (shots: `out/crn3/t3593.png`). Fix: `FinaleGuide.pose` takes the box period (`FinaleStep.period`, from `opening.onFrame`) and returns the image of its pose nearest the current camera, so the guide keeps to the wrapped image (the rip guide too). After the fix the mean frame luminance holds between 147 and 155 over game-s 3590 to the end (`out/crn6/t3595.png`), with the same two window shifts.
