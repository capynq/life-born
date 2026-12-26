---
id: LB-174
title: Story: one growth of a people, seen from above and from the ground
kind: task
status: next
priority: P1
size: L
area: [ui]
depends: [LB-170]
owner:
created: 2026-12-26
done:
---
## Why

The owner, playing seed 1001 (2026-12-26): a green world with an early village, a long sleep, then "this planet almost always became sand", and in space there is a station where they build. "Let's define some phases... it repeats what we did in explore mode with civilization growth... phases which are synced, using some shared practices from explore mode, with some kind of adapters, very detailed with people or not detailed for explore mode. So we just don't do the same game twice."

What was found:

- The numbers are one already: Story reads the same worlds, towns and peoples as Explore (`village/villageWatch.ts`, `station/ofPeople.ts`), with the same ages (`ERA` in `src/systems/world/config.ts`: camps, villages, kingdoms, early modern, industrial, space, interstellar, mega).
- The pictures are not: on the ground every people stays a village of at most 13 huts in the fashion of early modern times (`HOUSES` in `village.constants.ts`), however far it has come. Explore draws towns, walls, quarters, towers and harbours (`src/render/closer`).
- A sleep ran as fast as the machine goes, millions of years a second, while all the ages of a people pass in thousands. So one never sees them: a village, then the desert.
- The desert is the star growing hotter, not a fault. On seed 1001 the first green world (slot 2, an ocean) loses its life 1.35 billion years after the start. The next one out (slot 3, icy) carries life from then on until 5.5 billion.
- The yard stands by the first world of a people as long as that people lives anywhere, also when the world below is dead. Nothing shows that they have moved.

## Done when

- [ ] **One list of ages** for both modes, the sim's own: what a place shows on the ground, in the sky over it and on the map is read from the same people, town and year. A test holds them to it for every age.
- [ ] **The ground grows with it, by Explore's own plans** (streets, quarters, walls, bodies of houses from `src/render/closer`), through one adapter that lays them on the Story's ground in its measure; the Story adds what one sees from near: folk, doors, tools, gifts. Nothing is drawn twice where Explore can do it.
  1. camp and village (what there is) 2. a walled town with streets and a market 3. an early modern town with a harbour 4. an industrial city with chimneys and lamps 5. a city of the space age with a pad and rockets (first steps of LB-165).
- [ ] What stood stays: the hearth, the pilot's gifts, the stone and his river are found again in the town of a later age.
- [ ] The sky agrees with the ground: no yard before the space age; satellites, a small station, then the yard.
- [ ] **When a world is lost**, it is seen where they went: ruins under the sand, ships that left, their new town on another world of the star or none at all. Their yard moves with them, or is left dark and becomes a station to explore (LB-171, step 3).
- [ ] The frame of the largest city on the ground costs no more than today's village by more than a quarter; what is laid is laid in slices.

## Notes

After the sleep he steers (LB-170), which makes the ages last long enough to be watched and can stop at the next of them. Each step lands by itself with pictures of the same town in Explore and on the ground side by side. First a look at whether the plans of `src/render/closer` can be laid on a ground seen aslant; if not, only plans and styles are shared, and the bodies are drawn anew.
