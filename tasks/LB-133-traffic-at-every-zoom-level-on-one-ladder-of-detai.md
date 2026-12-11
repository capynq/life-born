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
- 2026-12-11 **W5 sim landed** (RULES_VERSION 18): `src/systems/civ/swarm.ts`, `ring.ts`, `src/features/civs/swarmFrame.ts`, `src/worker/swarmTables.ts`. Gate on a clean copy: 3,546 pass / 0 fail, LONG 9, build; speed seed 2 track 0.993 to 1.031, marks up to 1.025 at 7200. Tuned numbers ([t]): `homeTenthMyr` 80 -> 700, `inwardTenthMyr` 40 -> 100, `lightRate` 4 -> 0.5. Page reads: `civSwarms` (sysId, host, swarm, civ, since), `civRows[24]` ring, `worldWars` push/pushAt, bus `civSwarmHalf`. Owed: the first-megastructure beat and Spark (`civFirsts`, `handEarn`), the rung, all drawing; "towards III" 0/0/0 by the page metric; the builder could not explain a synthetic census probe mismatch at bonus 0 (the replay matched exactly); a per-link flow column and probe launch years ahead of the clock (traffic check).
- 2026-12-11 **Measured: galaxy traffic has little real content as designed.** Colony ships: 11 to 115 launches a game-min, each 20 to 650 kyr (median 0.4 Myr, 0.15 game-s), so `civShips` holds 0 (p50) to 3 (max) in-flight rows; a flight is 0.01 to 0.23 wall-s at the default clock and seconds only at 650 kyr/s or slower. Trade: the model moves the stock gap per visit, which is exactly 0 on 65 to 92% of links at 60 to 120 game-min (both ends at the stock cap); p99 about 5e-8 stock a year. Consequences (advisor): the plan step "ships in a young universe" is retired; use the new per-link `flow` (civLights columns 12 to 15) for direction only and take dot density from a gross figure (the two lights' stocks or production); ship a short unsaved log of recent launches instead of in-flight rows so each real settle draws once. Also recorded: "towards III" measures 0/0/0 by the page metric; rung I uses the home world's lit share as a stand-in for era capacity; probe spans are real (voyagers 0.2 to 33 Gyr), only the launch year was wrong.
- 2026-12-11 **Megastructures drawn; sim follow-ups landed** (RULES_VERSION 19). Phase A: rung (`civRung.ts`), roster glyph, map dimming (`swarmStars.ts`), V-view halo, card row, first-megastructure beat and Spark. Phase B: collector arcs in the system view (`sceneSwarms.ts`, `swarmShell.ts`), the disc in close-up and portrait (`swarmDisc.ts`), the home ring and habitats (`src/surface/homeRing.ts`). Sim: per-link `flow` (civLights columns 12 to 15), launch years in the key heap (8 wide, `widenHeap`), `civShips` true launch and arrive. Gate on the tree: 3,642 pass / 4 skip / 0 fail, LONG 9, build; real-browser boot (fresh, a rules-18 save through the tolerant path, export and strict reload) with no console errors; frame build unchanged (`shipsOf` 0.002 to 0.007 ms); speed seed 2 track 0.993 to 1.014 (noise 0.990 to 1.004), marks 1.002 to 1.015 with one 1.094 at 7200 that a 1,200-step rerun put at 0.985 (noise 0.993). Pins: LEGEND hash 2887297581 -> 2480629695, 38 -> 41 rows; CIV_KEYS 30721 -> 430081; MINDS_CIV_DIGEST 03d88a05f43cfc41 -> 6cd16a53401db777; CIV_LIGHT_COLUMNS 12 -> 16; PINNED_RULES_VERSION 18 -> 19 and both step lists. Owed: the ring mark in the system view is small; habitats faint on small globes; sky arcs in the city view; guides not re-shot.
