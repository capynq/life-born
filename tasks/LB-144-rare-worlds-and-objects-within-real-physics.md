---
id: LB-144
title: Rare worlds and objects within real physics
kind: task
status: doing
priority: P1
size: L
area: []
depends: []
owner: claude
created: 2026-12-24
done:
---
## Why

Owner: "consider lightening boundaries of generations, so we can see some more rare planets or objects, like J1407 b in real life or even bigger - most matter is to not violate real physics ... or a bit lightened rules for sake of the gameplay ... It should touch not only planets but any other bodies where it applicable."

## Done when

- [x] A study of today's limits, real rare bodies, what physics allows and how often a player should meet one, checked by an independent reviewer.
- [x] Example pictures drawn by the game's own painters (docs/design/2026-12-24-rare-worlds), shown to the owner.
- [ ] The first wave is built in the order the owner agrees to; items that move the same goldens go in one batch.
- [ ] Rare things come from causes in the sim (collisions, flybys, stripping, feeding) wherever there is one.
- [ ] Each rare thing has a name on its card and can be found.

## Notes

- 2026-12-24: the study found that much is already there but not shown (brown dwarfs drawn as red dwarfs, planets round both stars of a pair, runaway stars), and one fault: a moon can outweigh its planet.
- 2026-12-24, review of the study. Order: (A) page only, no sim pins: every gas giant is born with a great disc sized from its Hill radius that thins into moons and old rings with age (no dice, no saved state); brown dwarfs get their name and look; tails, super-puffs, debris discs, bow shocks; a "Rare" list in the finder. (B) one batch, one RULES_VERSION and one re-pin, with the speed gate: a moon never outweighs its planet, a giant never outweighs what its star can hold, wide cold giants (the way to rings larger than J1407 b's), resonant chains, double planets, very eccentric orbits with their climate last. (C) later: merged stars that survive, a rare tail of massive stars, ring and jellyfish galaxies.
- At the next RULES_VERSION bump, also drop two dead fields kept only so that saved state did not change with the old-save removal: `lifeWait` (always `[]`) and `KeyHeap.stride` (`src/systems/civ/heap.ts`).
- 2026-12-24 Batch B also takes LB-145 (birth galaxy of a people, for stable colours), since both need a new `RULES_VERSION`.
- 2026-12-24 The owner agreed to A, then B. LB-145 and the two dead fields no longer wait for B: old saves are of no concern before publishing, so they land first, with the packed autosave.
- 2026-12-24 Step B after an independent review of its plan (docs/design/2026-12-24-rare-worlds/step-b-plan.md): three landings. B1: moon limit, host limit, wide giants (12% of heavy hosts, no metals gate), contact pairs with a separation from both radii. B2: wild and backward orbits, after one reader for the effective orbit. B3: double planets, ring galaxies. No protection of a great ring from passing stars and no feed line: the Rare list and a first-of-kind toast show it. Resonant chains left out: the drawn periods would not show them.
- 2026-12-24 Step A done, page only: birth discs of giants (also lone ones and brown dwarfs) that thin with age, tailed and crumbling worlds, super-puffs, bare cores, rock swarms on a giant's orbit; brown dwarfs, spun-flat stars, carbon giants with soot, runaways with a bow shock, dusted stars; the Rare list in the finder with a step bar and one notice for the first of each kind. Great discs show only once B1 makes wide giants. Runaways are nearly absent by the honest rule: B2 gives a freed star a true push.
