---
id: LB-129
title: Comets and meteors you can watch fall: impactors with a path, levels of detail, impacts in real time
kind: idea
status: idea
priority: P2
size: M
area: [sim, render, planets]
depends: []
owner:
created: 2026-11-27
done:
---
## Why

The owner (2026-11-27): comets and meteors drawn as bodies that travel through star systems, collide with other bodies, and show the impact and its consequences smoothly in real time, with level-of-detail boundaries so they cost nothing on the galaxy and universe views and have a predictable trajectory. Today impacts are a pure schedule and nothing is seen falling.

The feature description, with the affected logic, levels of detail, cost bounds, acceptance criteria and build stages, is docs/design/2026-11-27-comets-as-bodies.md. It recommends impactors on rails (a record with a closed-form path), not N-body bodies. It is outside Milestone 1 (docs/milestone-1-playable.md).

## Done when

## Notes
- 2026-11-27 The owner answered the three questions (docs/decisions.md; section 10 of the description): rails, if a zoomed-in comet is a partly detailed body; one automatic slow-down to see the impact in real time, then the player owns the clock; lively, with nothing drawn that the sim does not hold (no decorative meteors). Built satellites and structures follow the same rule and belong to the world sim's W5.
- 2026-12-11 The design's two `[?]` points, checked in the code (no design work yet; LB-132 goes first). (1) A hit has no time inside its bin: `BIN_S` is 1 game-s (about 2.78 Myr), `impactsInBin` ages a system at the bin's midpoint, the `Impact` type and the `planetImpact` event carry a bin and no year, and `foldBins` applies every hit at its bin's step. Watching a fall in real time therefore needs a hit year drawn inside the bin from the same hash (a new field; it moves the impact pins only if the consequence moves off the bin's step). (2) Planet positions are already one function: `src/systems/kepler.ts` under two wrappers, `displayOffset` in the sim and `drawnOffsetInto` on the page, which agree in phase to 1e-12 and differ only by the constant `DRAW_SCALE` (`tests/epoch-clock.test.ts`). A comet's path must use the same epoch time and scale as the page wrapper; no new shared function is needed.
