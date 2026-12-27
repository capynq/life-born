---
id: LB-171
title: Story: stations one really enters
kind: task
status: doing
priority: P1
size: L
area: [ui]
depends: [LB-168, LB-169]
owner: claude
created: 2026-12-26
done:
---
## Why

The owner (2026-12-26): "make some interiors for space station... enough level of feeling that we really enter in on space station. We enter in the modules... especially I would like we to feel the gravity. If it's zero gravity, we should be able to jump on station, and there can be risk that we can fly and go somewhere far away. And the droid which can save us, we probably should be able to control it a bit, to change direction he will return us to. On some abandoned satellites and stations there should be lower gravity, some electric issues and so on." It comes after the foundation (keys, sleep, low flight), a part at a time, each one playable.

Today: the two dark stations have rooms, the living yards have none. Everywhere the same soft pull holds him, inside and out. A hard leap already carries him off, and the drone fetches him, but he has no say in where to.

## Done when

- [x] **Step 1, weight and the drone.** Weight is a thing of the place: none out on a hull, little in a dead station, full where a ring turns. It is seen before it is felt (loose things hang or lie, a light, slow walk, dust) and changes how he walks, leaps and lands. Without weight he pushes off and floats on until he meets something; a push past the edge carries him far out. The drone comes, and while it draws him W/A/D/S lead it: to the hull, the roof, another door, his ship. Left alone it takes him where he stood. Nobody is lost for good.
- [ ] **Step 2, going in.** A living yard is entered: a lock whose doors close and open one after the other, the sound and light change, the wall opens to rooms. First three modules: lock, living room with a garden, the bridge with a window on the world below. Its people float or walk there, look at him, and one can be given to and talked with as in a village (E).
- [ ] **Step 3, what is broken.** In a dead station lamps flicker, a door is stuck, a cable throws sparks in a rhythm one can read and pass, a part has no air, the weight comes and goes. Each is mended by hand with what he holds (F on the cable, a cell set in with E), and then light, weight and doors come back room by room.
- [ ] **Step 4, no two alike.** Modules are joined from the station's own seed and its people's nature, together with the yards of LB-165; every room can be reached (a test over many seeds). Small dead satellites are the least of them: one part, one fault, one thing to find.
- [ ] Keys and signs follow the one table (LB-169), three words at most; no frame costs more than today's stations.

## Notes

Order: after LB-169, LB-172, LB-170 and LB-166. Step 1 uses the stations there are, so it comes first and is small. Steps 2 and 3 each land by themselves. Step 4 goes with the yards of LB-165.
Code to start from: `src/story/station` (`walk/walk.constants.ts` `DRAW`, `walk/solid.ts`, `drone.ts`, `plans/plan.ts` rooms and doors, `plans/yard.ts` has none).
