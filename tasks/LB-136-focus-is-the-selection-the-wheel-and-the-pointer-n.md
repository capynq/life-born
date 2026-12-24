---
id: LB-136
title: Focus is the selection: the wheel and the pointer never change it
kind: task
status: review
priority: P0
size: M
area: [ui]
depends: []
owner: claude
created: 2026-12-23
done:
---
## Why

Owner, playing, 2026-12-23: "Clicking by planets and moons kinda breaking focus, we shouldn't change focus when our cursor is looking in some other planet, and even if we do that, now camera just looks like in between of these planets, rework and simplify this camera focusing system please. Also, in close look on the planet we see its star on the background, and we can't zoom to it or click on it, and we expect it to be in the place we already see it before zooming, so we shouldn't just draw it as background sprite, let it be in single instance (if it's not a binary of course, then we should draw both)."

Cause: the wheel has a second, hidden focus (a body "held" under the pointer) beside the selection, and deep in it hands the zoom to whatever drawn body the pointer is over (`wheelHandoff`, `wheelSubject`, `hold` in `closeWheel.ts`). A held body is kept where it stood on screen, not centred. The sun in a planet's sky is a second drawing (`sunsFor`, `skySuns`).

## Done when

- One focus: what is selected. The pointer and the wheel never change it; only a click, a key or a control does.
- The focused body comes to the centre of the free view and stays there, at every zoom, in and out.
- With nothing selected the wheel zooms about the pointer.
- A star is drawn once, at its true place and size, near a planet too, and can be clicked there; both stars of a pair.

## Log

- 2026-12-23 Started.
- 2026-12-23 Built: the selection is the only focus, a click selects and follows, the star is drawn once at its true place (`hostStarsOf` in `src/render/sceneBodies.ts` is the plug for LB-137). Reviewed: two faults (a selected galaxy dropped by the wheel at the stop; the start framing easing out when a card opens) and two follow-ups (empty click lets go outside the close-up; flights sized for the free view) are being fixed. Not committed.
- 2026-12-23 Review faults and both follow-ups fixed: the wheel leaves a selected galaxy alone, an empty click lets go at map and system zoom and does nothing in a close-up, a flight is planned with the card's cover (`viewRoom.ts`). `CONTROLS` is 2134322150. Known limits: about 1.5% of systems, those that hold tight inner orbits apart, can still dip under the card; at UI scale 1.25 and 1.5 the first flight of a session is planned with the scale 1 cover. Not committed.
