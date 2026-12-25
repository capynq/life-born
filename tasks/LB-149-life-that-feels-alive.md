---
id: LB-149
title: Life and civilisations that feel alive
kind: task
status: doing
priority: P0
size: XL
area: [civs, life, render, ui, sim]
depends: [LB-147]
owner: claude
created: 2026-12-24
done:
---
## Why

Owner: "Let's improve and fix life concept at all, so it feels more alive, less artificial (I mean like satellites and all other stuff), we should be able to concentrate on some civilization and look at their growth and really feel it. There are some logic done before opus 5.6 came here, so let's level it up to our current high standards and make watching on the civilizations really enjoyable."

## Done when

- [ ] One people can be followed from its first village to its end among the stars, and every few seconds something of theirs is seen to happen: built, launched, met, lost.
- [ ] The home world from orbit: towns, roads, fields and lights grow like living things on their land; nothing in orbit stands or moves like a pattern (satellites, stations, the ring, launches).
- [ ] The city up close shows its people's own building, streets with life, day, night and seasons.
- [ ] Ships have a reason to go where they go, and look like their people's.
- [ ] Watching leads the eye by itself to where something happens, gently, and lets go at the first touch.
- [ ] Wild life before minds is seen on its world, by its climate and star.
- [ ] A people's story has causes the eye can follow; two peoples do not live the same life.

## Notes

Reloads and old saves do not matter here (owner, same message). Planets stay true to the date at slow clocks (LB-142). What is drawn may be richer than what the sim holds, as long as it never says something untrue of that people.

2026-12-25, the cities land after two reviews. Left open by the second one: src/app/citySurface.ts's wiring has no test (war, pause, reduced motion, wheel, early bake, sky each pass when taken out); nothing guards the flicker limit of 3 a second (2.6 now); three rules of the deleted tests have no successor (a pier leaves from land, none crosses the picture's edge, a river runs to it); after a failed light-only bake a changed town may keep its old picture up to 320 s.
