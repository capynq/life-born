---
id: LB-81
title: Seamless zoom: one level-of-detail rule for every body
kind: task
status: done
priority: P1
size: L
area: [render, camera, ui]
depends: []
owner:
created: 2026-11-22
done: 2026-11-22 b2c7ac7
---
## Why
Batch S of the 2026-11-22 swarm audit (docs/design/2026-11-22-swarm-audit.md). What the player sees today: Zooming into a planet fades into a close-up, but only for the selected planet; unselected planets vanish at deep zoom and can't be clicked there. Stars are capped at a 5 px map dot. Stars, white dwarfs, pulsars, black holes and rogues get their close-up only from the system view with Enter, or with the Close-up button, drawn by separate renderers. Every close body fills the same 200 px disc, and close bodies pop in at zoom 400 with no fade.

## Done when
- Any body grows smoothly from a map dot to full detail as you zoom in, selected or not. No Close-up button and no Enter ladder: Enter just flies to and frames the selected body. Sizes stay to scale, with a small visual minimum so tiny bodies never vanish.
- Rule: A body's look depends only on its radius on screen: one table per kind, dot, then disc, then detailed surface. At most about three detailed bodies per frame (eight 150 px globes cost about 11.5 ms in bun; Chrome not yet measured).
- Guard: Step 1: the body at the screen centre grows by size, whatever its kind and whether or not it is selected. Step 2: every body above about 10 px, so unselected neighbours stay visible and clickable. Pixel pins move once, on purpose. Record the change in docs/decisions.md first, since it replaces the LB-77 ladder.
- Every item in Notes is fixed, or dropped with a reason written here.

## Notes
Scope: page only; replaces the LB-77 Enter ladder.
Recorded in docs/decisions.md (2026-11-22). Replaces the LB-77 ladder (Enter from the system view opens a star's close-up).

Items (severity, recheck verdict, audit id):
- low, confirmed, L06-8: Close-up framing hides size: every body fills the same disc
- low, partly true, L06-10: Close-up vanishes in one frame at zoom 400 with no fade
- low, partly true, L13-3: Enter on a followed host star from the map goes to the system view, not the star close-up (LB-77)
- low, partly true, L21-1: A paused Enter into a pulsar close-up once left the camera at map zoom (LB-77)

Refuted in the recheck, not bugs: L07-3 ("Back to system · Esc" chip promises one Esc; the first Esc stops at the family view).
- Done in 31e203a (split), b6cd78b (no close-up mode), 63f920b (LOD tables), b2c7ac7 (tiers for every neighbour, wheel toward the pointer). Items: L06-8 fixed (end sizes keep scale), L06-10 fixed (fade-in, monotone growth), L13-3 moot (no ladder), L21-1 fixed (paused Enter lands locked). Limits: a pair companion is still drawn as the edge sun when a pair star is the subject; other stars stay discs unless they are the subject. Verify: full 2,248 / 3 skip / 0; build OK.
- Reopened by the 2026-11-22 evening review (tmp/review22, frozen f784890): at 1280x800 a star and a planet globe show together only in tight systems, at the corner; at 1920x1200 a 0.21 Sun host is a 15 px dot beside a 400 px globe; a gas-giant moon stays a 3 px speck until near max zoom.
- Fix round 2026-11-23 (verify: full 2,308 / 3 skip / 1 text pin fixed and rerun; LONG 5/0; build OK; 0/2/6 hashes equal): ce8db88 the host sun drawn beside a deep planet is clickable; 8449d3f the star crumb selects the star like the back link. The Esc maxZoom item (zoom 1000 > maxZoom 400) was coded but not reproduced, so it was left out.
