---
id: LB-184
title: Story: no two alike, stations, their people and the old guards
kind: task
status: next
priority: P1
size: L
area: [ui]
depends: [LB-180, LB-171, LB-165]
owner:
created: 2026-12-28
done:
---
## Why

The owner (2026-12-28): "consider more random in station design, people design, old guard design especially. It should have different bodies, different heads, as well as different types. Like I would like we to see some flying drone, old guard or something like that, and few other types", in a "visual way and behavioral way".

Today: one body for every old guard (`src/story/station/keeper/look/puppet.ts`), one way of hunting, and only its chores go by the seed. Three plans of stations (watch post, relay, yard), always the same rooms. Only ships are truly made by the seed (`src/story/station/ships/`).

## To figure out first, with pictures of many seeds side by side

These are proposals, not decisions.

- **Old guards, by type.** Each type has one sense, one way to move and one weakness, so that meeting a new one is a new riddle:
  - the walker of today: sees by its lamp, slow, tripped by the line;
  - a flying drone: small, goes through shafts and round the hull, hears more than it sees, is caught with the line or drawn off by a light;
  - a crawler on walls and ceiling: feels steps through the metal, blind, so one floats past it;
  - a pair or a swarm of small cleaners: harmless one by one, they carry off what he puts down and call the others;
  - a fixed eye on a rail: never leaves its room, sweeps by a rhythm, fooled by a mirror or the breaker.
- **Old guards, by body.** Parts put together by the seed: head (lantern, bell, dish, cracked visor, bird's cage), trunk, arms (two, three, one missing), feet (legs, one wheel, tracks, a magnet), what is worn or patched on (a crew's jacket, a plant, tape). The people that built it gives the style.
- **Old guards, by nature.** Two or three traits from the seed that change what it does: curious, shy, thorough, forgetful, proud of one room, afraid of the dark, collects something. Seen in its chores before one meets it.
- **Stations.** Rooms as pieces that join (dock, bunks, garden, workshop, chapel, tank, shaft, bridge), laid out by the seed, the purpose and the builders; age, damage and what happened there tell one story. Every seat, deck and way out is reached: a test over many seeds.
- **People.** Height, build, head, gait, clothes, tools and habits by people and by person, the same people in village, yard and Explore; a few natures (greeter, grumbler, sleeper, child who follows) that act differently on the same deed of his.

## Done when

- [ ] A sheet of pictures (many seeds side by side) for guards, stations and people, judged before anything is wired; the owner sees it.
- [ ] At least four types of old guards, the flying drone first, each with its own sense, way of moving and weakness; heads, bodies and limbs by the seed.
- [ ] Two guards of one type behave differently enough that a player says so.
- [ ] Stations laid out by the seed from rooms that join, always walkable.
- [ ] The people of a yard or village differ from one another and from other peoples, in looks and in what they do.
- [ ] Fair as today: seen or heard before it catches, a second of warning, never held for ever; frame cost as today; `calm`; no text.

## Order

A dream session first (sci-fi fans, as before), then guards (drone, then parts and natures), then stations, then people. Keeper code is split by the walker's own ways, so the first step is a pure move: what every type shares (`grip.ts`, `hiding.ts`, `noise.ts`, `house/`) apart from what is the walker's.
