---
id: LB-143
title: Ships, stations and colonies you can see inside a system
kind: task
status: doing
priority: P1
size: L
area: []
depends: [LB-141]
owner: claude
created: 2026-12-23
done:
---
## Why

Owner: "we should do some procedural generated big and small ships we can see around planets, space stations, some colonies on the not-home planet and so on, do a big task with to do and do priorities to make it sequential in parallel to bigger and more important tasks."

One builder works through the list in order, beside the other work. Each step is a change of its own, with pictures shown to the owner, and leaves the game playable.

## Done when

Must have:

- [x] 1. Craft stay in view at every zoom, one path all the way in (LB-141).
- [x] 2. A ship maker: every people's ships are drawn from its seed, so they have a family look (hull shape, fins, engines, its colour) and never two peoples the same. Kinds by purpose: shuttle, freighter, builder, miner, liner, colony ship, warship. Four sizes from small to huge, each with more detail the nearer one is, and one size rule that never shrinks on the way in.
- [x] 3. Ships round planets: ships in orbit, lifting off from real towns, landing, docking, passing behind the limb and in front of it.
- [x] 4. Space stations: a first small one in the space age, growing with the people's age and wealth into a port with docks and lights; empty and dark in a dark age, broken after their end.
- [x] 5. Colonies on the other planets of a home system and on worlds of other stars, from the sim's own colony slot and share: domes, pads and lights that grow, built to fit the world (rock, ice, desert, floating over a gas giant), seen on the small globe, up close and on the card.

Should have:

- [x] 6. Moon bases, and miners at belts and gas giants.
- [x] 7. War and ruin: warships on guard while a war is on, wrecks and dead stations afterwards.
- [ ] 8. A hover names a big ship or a station and says where it is bound; a station and a colony show on the row of pictures on the low card.

Nice to have:

- [ ] 9. Big yards where a colony ship or a swarm's builder is put together before it leaves.
- [ ] 10. Rare sights: a liner fleet in a golden age, an old derelict drifting, the sci-fi peoples' own odd hulls (original drawings).

For every step: facts first (who, how many and how big come from the people's stage, wealth, ring, colonies and wars; nothing before the space age), page only unless a step says why not, deterministic by seed, calm under pause and reduced motion, at most 0.8 ms a frame for all of it in the busiest system, and nothing covers a name.

## Notes

- 2026-12-23 The sim holds one colony slot and a share per held star (`civLights`), which is enough for step 5 with no sim change.
- 2026-12-24 Steps 1, 2 and 5 are built. Warship hulls exist but none flies: the sim has no such flight yet (step 7). No platforms on gas giants: the sim settles none (step 6). Colonies keep their plan and place whatever the season.
- 2026-12-24 Follow-up: a breakaway people's map colour can change after a reload.
