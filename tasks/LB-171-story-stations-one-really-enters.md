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
- [x] **Step 2, a station that lives.** The owner (2026-12-27): "not enough alive feelings on the space stations, like weak animations, not enough interactions." A stranger flew by one for his whole play, and on the hull nothing moved for seconds but a crate and a lamp.
  - **Seen from afar** as a station and not as a star: a shape of its own, a light that turns, small craft that come and go. From near it is never still: a ring or an arm turns, panels follow the sun, vents breathe, lamps go along the dock, a craft lands or leaves.
  - **Going in** is an event: she is taken by the clamp, he goes through a lock whose doors close and open one after the other, light and weight change, the wall opens to the rooms. Which way is in is seen from where he steps out.
  - **First three rooms** of a living yard: the lock, a living room with a garden, the bridge with a window on the world below, which turns.
  - **Its people live there**: they walk, float, work, eat, sleep, look at him when he comes near, step aside, answer. A few do things together. No two do the same at the same time.
  - **Things to do with the hands**, each with an answer one sees: give to one and get (E), water the garden and see it grow, switch the lamps, turn the wheel of the bridge's window or telescope and look at a world, play with something that floats, help one who works (F). Three of them at the least change something that lasts.
  - Dead stations get the same care where it fits: what is loose drifts and knocks, a panel swings, sparks and dust go by, so that they are dead and not still.
- [ ] **Step 2b, a station that needs him** (from the dream sessions of 2026-12-27: "a moment when the station badly needs my hands").
  - [x] **The bad night.** A rock goes through the wall while he is in: a bang, red lamps, the doors shut, a jet of air one sees and hears; ball, cups, leaves and folk drift toward the hole, folk hold on or flee. He closes it by F. If he does not, the room is given up behind its door, dark, until he mends it in his own time; nobody is lost. The patch stays on the wall.
  - [x] **A real ball.** He takes it, throws it where the mouse points, it bounces off walls, goes through a hoop; the one in the well dives for it and throws it back.
  - [ ] **Its night**: a bell, blue lamps, folk in their sacks, one sits alone at the window with a mug; he may sit down beside. Noise wakes them.
  - [ ] **The brake of the wheel**: a lever takes the weight from the rooms: soup in balls, sleepers rise from their beds, one shakes a fist; and back.
  - [ ] **A cat** that floats, hunts the ball, sleeps on the vent, and is found aboard his ship one day.
- [x] **Step 3, what is broken.** In a dead station lamps flicker, a door is stuck, a cable throws sparks in a rhythm one can read and pass, a part has no air, the weight comes and goes. Each is mended by hand with what he holds (F on the cable, a cell set in with E), and then light, weight and doors come back room by room.
- [ ] **Step 4, no two alike.** Modules are joined from the station's own seed and its people's nature, together with the yards of LB-165; every room can be reached (a test over many seeds). Small dead satellites are the least of them: one part, one fault, one thing to find.
- [ ] Keys and signs follow the one table (LB-169), three words at most; no frame costs more than today's stations.

## Notes

Step 2 (2026-12-27): the wheel turns, craft come and go, lamps run along the dock, folk pass behind windows, and from afar the yard keeps its shape. Clamp, sign, lock with two doors, then living room, well and bridge open before him. Six people at twelve places; E: lamps, garden (water, pick), give, greet, wheel of the window, ball; F: the pipe. Lamps, garden, the window's world, the pipe and a lantern for each gift last. Dead stations drift, swing and spark. Rules: `src/story/station/within/CLAUDE.md`.
Step 2b, the bad night and the ball (2026-12-28): `&breach` in the address starts the night at once. One sees it all; nothing is heard yet, the story has no sound. Rules: `src/story/station/breach/CLAUDE.md`, `src/story/station/ball/CLAUDE.md`.
Left of it: all yards have the same rooms, only colours and flag are their people's (step 4); no guide picture of the rooms. They step aside for each other and for him, and one of them lights again what he put out. No bake holds up a frame from coming near to the bridge (11 ms at the most, 77 before).
Order: after LB-169, LB-172, LB-170 and LB-166. Step 1 uses the stations there are, so it comes first and is small. Steps 2 and 3 each land by themselves. Step 4 goes with the yards of LB-165.
Code to start from: `src/story/station` (`walk/walk.constants.ts` `DRAW`, `walk/solid.ts`, `drone.ts`, `plans/plan.ts` rooms and doors, `plans/yard.ts` has none).
