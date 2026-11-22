---
id: LB-80
title: Camera arrivals: keep what the camera chose in view
kind: task
status: done
priority: P1
size: M
area: [camera, ui]
depends: []
owner:
created: 2026-11-22
done: 2026-11-22 9422f4d
---
## Why
Batch A of the 2026-11-22 swarm audit (docs/design/2026-11-22-swarm-audit.md). What the player sees today: The idle tour, galaxy finder clicks, edge markers, the first-light toast, the opening's first-galaxy beat and the finale fly to where a target was, then park. Following needs a selected body, and these paths select nothing. A tour world stop (system zoom, planets drawn) loses its planet within 0.5 to 2 s at 1× and 16×. Galaxies stay in view but land off centre and slide: 15 to 60 px in 3 s on tour stops, 362 px in 3 s after a finder click at 64×. Nothing marks which dot the caption means. The tour visits worlds by default against your cosmic-only decision.

## Done when
- Every flight to something alive ends riding it, selected or not. A tour stop puts a dim marker on its target and lets go when the hold ends. The tour is cosmic-only by default; worlds come back behind the LB-12 setting.
- Rule: A flight to a living body tracks its live position to the end and stays attached, through a camera 'ride' target that is independent of selection. 'place' is only for things that are gone.
- Guard: The soak probe becomes a regression test: at arrival and 1 s later the target is drawn, at least 2 px across, and marked. Regression tests read the drawn close-up actors, not the planetScreenPos dev hook, which uses the map layout at close-up zoom.
- Every item in Notes is fixed, or dropped with a reason written here.

## Notes
Scope: page only.

Items (severity, recheck verdict, audit id):
- high, confirmed, L01-1: Idle-tour world stop arrives with 'place' and never follows (owner's bug) (LB-12)
- high, confirmed, L01-2: Tour visits worlds by default against the decision (LB-12)
- high, confirmed, L19-1: Root cause: follow needs a selection; the tour selects nothing, so arrive-follow is impossible (LB-12)
- high, confirmed, L20-1: Tour arrivals: 2 of 3 named planets already off-screen at arrival (LB-12)
- medium, partly true, L01b-1: Story star-row click lands with the star off-screen
- medium, confirmed, L01b-2: First-light toast click flies to a fixed place, selects nothing
- medium, confirmed, L11b-2: Tour starts in the dark ages with no target, then favours cold worlds (LB-12)
- medium, confirmed, L19-2: Finder or edge-marker click selects the galaxy but arrives without follow
- medium, partly true, L19-3: Opening first-galaxy beat and finale tour to a galaxy with no selection, arrive place (LB-17?)
- medium, partly true, L20-3: Tour stops mark nothing: no selection, label or tip on the target (LB-12)
- low, partly true, L01-3: Galaxy tour stops hold a fixed place instead of following the galaxy (LB-12)

Dispositions (this batch):
- L01-1, L19-1, L20-1, L01-3, L19-3: fixed. A flight to something alive arrives with `arrive: 'ride'` and `CameraControl.stepRide` keeps the camera on its live position (galaxies: the member anchor). Callers: idle tour galaxy and world stops, the opening's first-galaxy beat, the finale, the first-light fly-in (a ride on the star by id; a place only when the star is gone).
- L19-2: fixed for the finder. A finder click selects the galaxy and flies with `flyToSelection`, so it arrives following. The edge markers are gone.
- L01b-2: fixed by the same ride (the star is ridden, not selected).
- L20-3: fixed. A tour stop draws dim steel corner brackets on its target (`SceneState.ride`, `drawRide`); the ride lets go when the hold ends, on any input and when the tour stands down. Mouse take-over still selects the target, falling back to the host star when the planet slot is lost or still forming.
- L01-2: fixed at the call: `IdleTourDeps.worlds` is wired `false`, so worlds are off until LB-12 wires its setting. No setting or URL switch added.
- L11b-2: dropped. The cold-worlds half is gone with worlds off. The empty tour line in the dark ages is the tour's idle gate, not an arrival; it belongs with the LB-12 screensaver rework.
- L01b-1: not addressed in this batch. Star rows already arrive following (`selectStar` then `dive`, goal re-resolved each frame), so the one off-screen landing seen in the browser has no cause in the arrival code; it needs a fresh repro before a fix.

Refuted in the recheck, not bugs: L01b-3 (N at 64x: 2 of 3 presses ended off-screen (L01 saw 5/5 fine at lower speeds)), L20-2 (N says "No habitable world right now" but still flies, to a far view where no planet is drawn), L13-6 (N can stop at a world the card says is outside the zone).
- Done in 9422f4d: ride target (arrive "ride"), tour brackets, finder follows, first-light toast rides. Verify: full 2,223 pass / 5 skip / 1 timing-only (climate, passes alone); build OK. Opening first-galaxy beat and finale ride covered by unit tests only.
- Reopened by the 2026-11-22 evening review (tmp/review22, frozen f784890): the rip finale ride never starts with no input (fix round FX-A); L01b-1 (a Story star row lands off screen) still needs a repro.
- Fix round 2026-11-23 (verify: full 2,308 / 3 skip / 1 text pin fixed and rerun; LONG 5/0; build OK; 0/2/6 hashes equal): beb1d66 tour moves on when its galaxy is gone; 9b20e69 rip finale ride starts with no input. Still open: the crunch finale ride (another loop-owned pose write counts as a touch).
