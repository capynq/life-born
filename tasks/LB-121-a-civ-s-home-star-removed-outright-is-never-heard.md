---
id: LB-121
title: A civ's home star removed outright is never heard
kind: bug
status: done
priority: P1
size: M
area: []
depends: []
owner:
created: 2026-11-26
done: 2026-11-26 291a0c5
---
## Why

## Done when

## Notes
- 2026-11-26 Found by the home0 check (HEAD 443912e). lifeFell fires only from the 1 Hz life tick (reads hosts that still have a record), a hit on a living host, and the heavier star of a merger that leaves a star. A host removed with its record (supernova to a neutron star or hole, the lighter star of a merger, a remnant that is not a star, absorption, type Ia) emits no lifeFell; civs/hooks `moved` -> hostLost returns early for a light nobody owns, and a home-stage civ owns none until settleHome, so homeLost (worldLost) is never reached. noteAbsorption and noteRemnantExplosion emit no hostMoved, so the light closes only at the next refresh (up to 300 steps). A rising civ whose host went supernova still leaps 49 steps later and claims its dead home light (claimLight does not check the light is open, world.ts:204); an inward civ gets a crisis instead of its brink.
- Rare in natural runs: seeds 1 to 3 to 7,200 game-s had 5 home hosts removed (2 type Ia, 3 white dwarf absorbed), all after the home life had fallen and been heard; no live world was lost this way. It contradicts the owner default that physics may end a civ early, and powers make it common (a comet or a lost homeworld).
- Test: tests/civ-home-host.test.ts (job tmp home0/home0.patch), red at HEAD by design. Fix lands as the first commit of the powers P2 batch (P2a), with the claimLight open check; the black-hole and type Ia cases need the loss heard within the step, not only in `moved`.
- 2026-11-26 Fix built and parked with the powers batch (job tmp merge2/m1-lb121.patch on 1b56432: six cases green, civ digests unchanged). Not committed; see LB-8.
- 2026-11-26 Landed with the powers batch (291a0c5).
