---
id: LB-87
title: One sim batch: honest star data
kind: task
status: done
priority: P2
size: L
area: [sim, stars, planets]
depends: []
owner:
created: 2026-11-22
done: 2026-11-25 e337819
---
## Why
Batch G of the 2026-11-22 swarm audit (docs/design/2026-11-22-swarm-audit.md). What the player sees today: A white dwarf's card says it came from a star of its own remnant mass. A binary's time left uses both stars' mass. A half-solar-mass star at 2% fuel reads as a red giant. Mass labels run about 2.7× low against the physics they drive.

## Done when
- Remnants remember the star they came from, binaries count their primary, giant status is cleared when it should be, and one mass scale is used everywhere.
- Rule: Progenitor column, giant-flag fix, bornZ always traced, the classification and generator changes from E, then the ?planets=forming and ?metals=planets flip.
- Guard: Waits for your mass-scale decision (LB-22).
- Every item in Notes is fixed, or dropped with a reason written here.

## Notes
Scope: sim: one re-pin, one RULES_VERSION bump.
Rests on two open recommendations on the audit page: mass labels (LB-22) and new planet kinds. Confirm with the owner first.

Items (severity, recheck verdict, audit id):
- high, confirmed, CARD-1+VL03-1: Remnant card reports the remnant mass as its progenitor (LB-22)
- high, confirmed, CARD-2+VL03-2: Living binary's time left uses combined mass, not primary's (LB-78)
- high, confirmed, CARD-3: Stale giant flag: a 2%-fuel 0.5 Msun star reads as a red giant (LB-24)
- medium, confirmed, L04-1: Metals and remnant thresholds use 8 Msun scale; lifetimes use 1 Msun (LB-22)
- medium, confirmed, CARD-4: Rogue planet card reads "MASS <0.01" with no unit
- low, confirmed, L04-9: White dwarf and neutron star masses disagree with the physics they feed (LB-22)
- low, confirmed, L04-10: Giant swell slows spin 2500x, but the giant is not drawn larger
- low, confirmed, CARD-9: Metals row missing for white dwarfs, neutron stars and holes
- low, confirmed, L08-12: First metal-rich star picked by array order at 1 s checks; needs a sim birth event (moved from LB-83)
- Decision-free part done in e337819: CARD-1+VL03-1, CARD-2+VL03-2, CARD-3, CARD-4, L08-12 fixed; CARD-9 partly (white dwarf and neutron star metals at birth; holes dropped: their metal is what they swallowed). RULES_VERSION 7. Still open, waiting on the owner: L04-1, L04-9, L04-10 (mass labels, LB-22) and the planet-kinds generator items. Verify: full 2,274 / 3 skip / 0; LONG 5/0; build OK; thread hashes equal at 0, 2, 6.
- 2026-11-24 (lb22): L04-1 settled by the decision that labels stretch and the physics stays (lifetimes, orbits, colours stay on game mass; a star above 1.5 suns reads heavier than the physics it runs). L04-9: labels cover it; spin breakup keeps the canonical 0.6 and 1.4 suns (a sim constant; it binds only for recycled neutron stars). L04-10: stale; a giant is drawn about 2.5 times a star on the map and in close-up.
- 2026-11-25 closed: every item is fixed or settled. The decision-free part landed in e337819. L04-1, L04-9 and L04-10 are settled by the LB-22 decision (labels stretch, physics stays; see the 2026-11-24 lb22 note above). The planet-kinds generator items landed with LB-85 (new kinds on a separate hash32 salt). The ?planets=forming and ?metals=planets flips are moot: no behaviour switches or URL params remain (owner, 2026-11-22). Nothing left changes what planets or life read, so no re-pin is owed before civilisations.
