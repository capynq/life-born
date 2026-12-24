---
id: LB-137
title: Double stars are two bodies on real orbits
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

Owner, playing, 2026-12-23: "We treat binary star systems quite strange, we don't see it really binary as we can zoom only to the first star, and there aren't much details about second, can we draw their more-less real gravity and trajectories as two separated body?"

The sim already keeps both masses, the separation, eccentricity, direction and phase of every pair (`src/systems/binary.ts`), as one body. The page draws the second star on a plain circle round a still first one and offers no way to select it.

## Done when

- Both stars move on true ellipses round their common centre, the heavier one less, faster when near.
- Each star can be pointed at, clicked, followed, zoomed into and read on the card with its own mass, heat, life and age.
- Planets go with the star (or the pair) they really circle.
- Page only: no golden, digest or save moves.

## Log

- 2026-12-23 Started.
- 2026-12-23 Stage 1 built, not wired in and not committed: orbits, motion, paths, gas and drawing in new files, 28 tests. Design: `docs/design/2026-12-23-double-stars.md`. Settled by the integrator: a cooled white dwarf stays pale and the card gives its age; belts a companion would plough through are hidden on the page only (the sim still counts them); the green band stays; when the chosen star explodes the choice goes to its remnant, else to the survivor; a reload opens the star that shines (no save change); the shared envelope is baked in slices.
- Next: stage 2, wiring it into the game, after LB-136 and the low card land in the same files.
- 2026-12-23 Stage 2 started: the pair book, map and system view first, then choice, camera and close-up, then the card.
- 2026-12-23 Stage 2, half A in the tree: `src/app/pairBook.ts` owns every pair's places; both stars, streams and the shared envelope are on the map and in the system view; planets stand on the right centre. About +0.2 ms a frame on a crowded map. Half B (choice, camera, close-up) under way, then the card. Not committed.
- 2026-12-23 Half B in the tree: either star can be chosen, followed, zoomed into and reached with N; Esc steps star, pair, out; a break never moves the star in view. Accepted cost: up to 1.1 ms a frame more in the close-up of a pair with a shared envelope. In review; the card for each star is next.
- 2026-12-23 Review: three faults, all in how a pair ends (second death at the hidden centre, planets jumping at a type Ia, its cloud round the wrong star). Being fixed, with a check of every ending in the game.
- 2026-12-23 The card in the tree: the pair, A and B each have their own card, with keys between them; all page tests pass (2,438). Every window element sits on whole pixels at screen scale 1.5. `CONTROLS` 3387980583 to 3821827574, `LEGEND` 3860750380 to 942944450. Unseen: a visible swarm on a close pair. In review.
- 2026-12-23 Card review: four star deaths watched in the game, the card is never blank and goes where it should. Faults being fixed: a fresh white dwarf claims billions of years, B shows the swarm of A, the spin of B changes when A dies, weak death tests, ungrouped large numbers.
- 2026-12-23 The three faults in the endings are fixed, and the kink on N between two stars (one long frame moved the flight too far; `src/render` longFrame caps it). Game jumps at a second death and a type Ia: 0.3 px at most. Open, being traced: after a supernova the survivor can shake under load; a white dwarf card gives a younger age than its star had. In review.
- 2026-12-23 Card review faults fixed: years dead are counted from a death the page saw (else not shown), the swarm shows on the star that carries it, B keeps its spin, tests drive the real card, numbers from 1,000 on are grouped and 1,000 billion reads as trillions. Left: after a supernova the lone survivor shows the spin of A, a sim fact.
- 2026-12-23 Review of the endings: the shake is an old fault of the whole game, not of pairs. `FrameClock.bracket` draws every body at its latest place instead of between two frames whenever any body died (380 of 720 frames in one run). Being fixed by matching bodies by id. The age of a remnant was a guess and goes from the card. Four rare or untested cases with it.
- 2026-12-23 The jitter is fixed at its root: `FrameClock` matches bodies by id (`src/render/idIndex.ts`). In Chrome at 1x a followed star went from 40 back-and-forth jumps (up to 1,730 px) to none, a followed planet from 50 to none; the crowded map costs the same (7.1 ms). Endings in one batch pass the choice on, a remnant shows no guessed age, slow frames no longer slow a flight. Last review and the full gate are running.
- 2026-12-23 Last review: nothing blocks. The full gate passes (4,510 tests, long goldens, build; the one weather timing test that fails under load passes alone). Small leftovers being fixed: the first-light mark, a rail row that goes from under the pointer, `?autobang` in a hidden tab.
