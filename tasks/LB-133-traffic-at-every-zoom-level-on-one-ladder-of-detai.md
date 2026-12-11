---
id: LB-133
title: Traffic at every zoom level on one ladder of detail
kind: task
status: doing
priority: P1
size: L
area: [civs, render, ui]
depends: [LB-129]
owner: claude
created: 2026-12-11
done:
---
## Why

The owner wants live traffic in systems and galaxies and on planets, and a clear split of rendering by zoom: the big picture of the universe stays light, and zooming into one world shows how it develops, fights and grows. Design: `docs/design/2026-12-11-traffic-and-zoom-levels.md`.

## Done when

- One table of zoom levels (universe, galaxy, system, globe, surface) decides every layer's alpha; a draw budget test per level.
- Galaxy: colony ships fly for their real flight; trade moves on the routes.
- System: megastructures (W5, section 11 of the world-sim design) and the traffic between them.
- Globe: traffic on roads and sea lanes; a war front that moves.
- Surface: the Closer city view inside the game's zoom, with its traffic.

## Notes

- 2026-12-11 Design note written. One owner question is open (section 3): may flow dots stand for a real volume on a real lane, or only single vessels with records? Build order in section 6; steps 1 and 2 are page-only and do not touch files the LB-129 session is editing; W5 waits for its sim slice.
- 2026-12-11 **Owner approved** the approach and the build order. Flows are allowed far away; near, each dot is a record with outcomes (design 3.1). Galaxy forms added (design 8). Step 1 (the ladder as a pure move) started.
- 2026-12-11 **Step 1 landed**: `src/app/zoomLadder.ts` and `zoomLadder.constants.ts` hold the civ layer rules (regions, routes, ships, probes, fronts, pips, crowns, systemMarks, worldLabels, farView); gated on a clean copy (3,502 pass / 4 skip, galaxy-centre timing passes alone; build). Owed: the render-side thresholds (`pick.ts`, `sceneSystems.ts`, `dust.ts`, galaxy labels) still read the bands directly, and `levelOf` has placeholder boundaries. Galaxy forms: mocks at scratch `galaxy-forms/`, variant B being built; megastructure sim (rules 18) being built.
- 2026-12-11 **Step 2 landed** (page-only): real-flight ships (`civClock.ts`, `civFlight.ts`), trade flow dots (`civFlow.ts`), knobs in `civTraffic.constants.ts`. Gate on a clean copy: 3,521 pass / 4 skip; closer-budget and galaxy-centre timing failed under load 25 and pass alone; build. Owed: nobody has judged the dots in the real game yet (flicker of a one-pixel dot at alpha 0.5); a per-link flow column from the sim (today the page derives it from stocks); a ship first seen mid-flight pops in (256 cap).
- 2026-12-11 **Galaxy forms landed** (page-only, `src/render/galaxyForm*.ts`, `memberYield.ts`, `cloudBlur.ts`). Gate on a clean copy: 3,539 pass / 4 skip, the one failure (`outline-wrap`) fixed by highlighting its galaxy, build. Shots at scratch `galaxy-forms/` (cmp-far3, b3/one-strip, map-ellipticals). Owed: forms read greyer and flatter than the mock and lose the old warm glow; the mid-zoom fade shows as a coarse dot grid; a fresh merging-pair shot; the budget test is at 1.5 ms for 40 galaxies (1.25 measured); sim columns for truer forms (spin, axis ratio, star-forming share); `civScene` and `drawPhase` still read the raw far zoom. Owner asked for feedback on the look.
