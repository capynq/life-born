---
id: LB-80
title: Camera arrivals: keep what the camera chose in view
kind: task
status: next
priority: P1
size: M
area: [camera, ui]
depends: []
owner:
created: 2026-11-22
done:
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

Refuted in the recheck, not bugs: L01b-3 (N at 64x: 2 of 3 presses ended off-screen (L01 saw 5/5 fine at lower speeds)), L20-2 (N says "No habitable world right now" but still flies, to a far view where no planet is drawn), L13-6 (N can stop at a world the card says is outside the zone).
