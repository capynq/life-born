---
id: LB-151
title: The simulation spends its time where one looks
kind: task
status: doing
priority: P1
size: L
area: [sim, worker]
depends: []
owner: claude
created: 2026-12-24
done:
---
## Why

Owner: "consider doing some changes to the simulation itself, so when we look on any civ, other far objects in the universe can be simulated with less resources, but it would be pretty to keep all civilizations processing in first priority with the bodies we're looking right now".

## Done when

- [ ] Measured: what each part of a step costs at 30, 60 and 100 minutes, and how much of it goes to places far from the view and from any civilisation.
- [ ] Two classes at least: first, what is in view and every star that carries a people or their light; second, the rest, at a coarser rate.
- [ ] Looking somewhere does not change what becomes of a place: births, deaths, masses and peoples stay within the noise of two seeds, looked at or not.
- [ ] Nothing jumps when the view moves; what comes into view is up to date before it is seen.
- [ ] The gain is spent on what the player feels: steadier high speeds and a finer life of the watched people.
- [ ] A fixed mode for tests that replays exactly.
