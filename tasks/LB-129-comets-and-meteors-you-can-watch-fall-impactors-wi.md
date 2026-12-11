---
id: LB-129
title: Comets and meteors you can watch fall: impactors with a path, levels of detail, impacts in real time
kind: idea
status: doing
priority: P2
size: M
area: [sim, render, planets]
depends: []
owner: claude
created: 2026-11-27
done:
---
## Why

The owner (2026-11-27): comets and meteors drawn as bodies that travel through star systems, collide with other bodies, and show the impact and its consequences smoothly in real time, with level-of-detail boundaries so they cost nothing on the galaxy and universe views and have a predictable trajectory. Today impacts are a pure schedule and nothing is seen falling.

The feature description, with the affected logic, levels of detail, cost bounds, acceptance criteria and build stages, is docs/design/2026-11-27-comets-as-bodies.md. It recommends impactors on rails (a record with a closed-form path), not N-body bodies. It is outside Milestone 1 (docs/milestone-1-playable.md).

## Done when

- A big scheduled hit has an impactor row the page can draw before it lands, its path ends on the target at the hit, and no body or digest pin moves.
- The comet is seen at map (nothing or one dim pixel), system (head, tail, path) and close zoom (nucleus, coma, tail), and the impact is seen in real time after one automatic slow-down.
- Typecheck, comment and size checks, full `bun test`, `LONG_GOLDEN=1`, build and a `speedLock` gate pass before each commit.

## Build order (2026-12-11, checked with the advisor)

1. **S1, sim (no pin moves, no rules bump).** A hit lands on a physics step, so its year is the year of the step that folds its bin (`yearOfStep`), not a year drawn inside the bin: a drawn year would leave up to 2.78 Myr between the seen impact and its effect. A pure function in `src/systems` gives the fold step of a bin; a test pins that `planetImpact` is emitted on that step. The hash draws only the comet's look and geometry under new salts (approach side, perihelion, size, shape seed). The worker derives the rows of one watched host (`watchImpacts`, modelled on `watchWorld`: pacing data, out of saves and digests, shipped on a stamp change) by peeking the open bin with its own scratch, re-derived when the shower bin, shields, never-formed or lost slots change.
2. **S2, the pure path** (`src/systems/comet*.ts`). Built backward from the end: the end is the target's drawn offset at the hit step's epoch time (planet periods are 60 game-s and up, so the target stands still over a fall of decades); a parabola about the star through that point, time run back from the hit year by Barker's equation (closed form), through the same radial compression as the planets. "It hits" holds by construction and is pinned by a test.
3. **S3, the hold.** The worker stops the world clock at the hit year minus the lead for the watched slot (the ask's path: a held run and a ceiling over the ease). The page then lowers the player's pick once, only if it is above the target stop, and tells the worker to let go. It is a pick change, not a `PaceControl` hold, so nothing restores it. "Once" is per selection: no second automatic slow-down until the selection changes.
4. **P1, system view.** One page owner of the watched host's rows (`ImpactWatch`); head, tail away from the star and a dotted path to the target; nothing per impactor below the system zoom (a test asserts it).
5. **P2, the comet as a body.** Selectable; zooming in goes dot, disc, then a nucleus with a seeded shape and shading, a coma that grows near the star and a tail away from it. A minimal card.
6. **P3, the impact.** The flash and mark at the impact point on the close-up globe on the frame the hit lands; the consequences run through the existing gradual change.

Owed after this build (each its own slice): mid impactors, giant and star hits and interstellar visitors (the traffic of section 3); the hand's comet as a falling body (it shifts hand timing) and the shield's deflection; the last-leg film for hits you are not looking at; a lab page; a `[?]` guide step and legend entry.

## Notes
- 2026-11-27 The owner answered the three questions (docs/decisions.md; section 10 of the description): rails, if a zoomed-in comet is a partly detailed body; one automatic slow-down to see the impact in real time, then the player owns the clock; lively, with nothing drawn that the sim does not hold (no decorative meteors). Built satellites and structures follow the same rule and belong to the world sim's W5.
- 2026-12-11 The design's two `[?]` points, checked in the code (no design work yet; LB-132 goes first). (1) A hit has no time inside its bin: `BIN_S` is 1 game-s (about 2.78 Myr), `impactsInBin` ages a system at the bin's midpoint, the `Impact` type and the `planetImpact` event carry a bin and no year, and `foldBins` applies every hit at its bin's step. Watching a fall in real time therefore needs a hit year drawn inside the bin from the same hash (a new field; it moves the impact pins only if the consequence moves off the bin's step). (2) Planet positions are already one function: `src/systems/kepler.ts` under two wrappers, `displayOffset` in the sim and `drawnOffsetInto` on the page, which agree in phase to 1e-12 and differ only by the constant `DRAW_SCALE` (`tests/epoch-clock.test.ts`). A comet's path must use the same epoch time and scale as the page wrapper; no new shared function is needed.
- 2026-12-11 **S1, S2 and the worker half of S3 landed** (no golden, digest or save pin moved; RULES_VERSION stays 17; the frame buffer pin goes 47 to 48 for the fixed `impactRows` table). `src/systems/foldStep.ts`: the step that folds a bin is not a function of the bin alone (the 1 Hz pass fires every 30 steps on a phase set at the bang, and `region.time` drifts), so `foldPointInto` repeats the region's own additions from the scheduler's accumulator; a test sweeps all 30 phases. `src/systems/impactor.ts`: approach, size (tier 3: 100 to 500 km, tier 4: 500 to 2,000 km) and shape seed under new salts. `src/systems/comet.ts`: a parabola about the star, inbound, perihelion 0.05 to 0.9 of the target's distance at the hit, Barker's equation in closed form; 1,000 hits over seeds 1 to 3 end on the planet's drawn position to under 1e-9. `src/worker/impactWatch.ts`: `watchImpacts {hostId, slot, armed}`; rows for the open bin, the next and an unfolded closed one (about 2 game-s ahead), shielded hits flagged, dropped hits absent; the clock stops at exactly the hit year minus 10 and is capped at 1 yr/s until the hit lands or the page disarms (`IMPACT_WATCH`). With and without a watch every digest is the same. One ask-path fix rides along: releasing a cap after the pick had settled below it no longer bumps the clock up to the cap. Known edges: a power used on the watched host mid-hold folds closed bins early, so that hit lands before its promised step and the row drops; without a civ loop (before the bang) nothing holds. Gates: full suite 3,499 pass, 0 fail; LONG_GOLDEN 6 pass; build; speedLock seed 2 to 1,200 game-s (a short run: the unwatched sim path gains no work), track at 6 helpers new/base 0.991 to 0.993 (noise 0.987), marks at 0 helpers 0.965 to 1.022 (noise 1.014 to 1.053).
