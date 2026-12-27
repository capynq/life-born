---
id: LB-166
title: Story: fly low over a world, not round it
kind: task
status: done
priority: P0
size: M
area: [ui]
depends: []
owner: claude
created: 2026-12-26
done: 2026-12-27
---
## Why

The owner, playing (2026-12-26): "I land on some land and then if I see that I can't reach some other coast or some island, I go into my ship and trying to land, but it fly to the outer space instead of like just flying a bit over the land we just been on. So it make it a bit complicated to fly on the planet instead of around it in outer space."

Aboard, W and Shift mean space (`nextOf` in `src/story/land/aboard/aboard.ts`); only A or D lift her low (`low` in `landScene.ts`), and nothing says so. Flown low she stops at the edge of the ground (`Shuttle.fly`, `LOW.rim`): only smoke of a village leads beyond it (`hop`).

## Done when

- [ ] Aboard, any of the four keys lifts her low over the land and flies that way. Space is only reached by an act that is meant: the mark over her, or a key held while a ring fills.
- [ ] From aboard the four keys lift her low and fly her over the land and the water, to another coast or an island; Space sets her down.
- [ ] Nothing but a held Shift takes her to space (keys: LB-169).
- [ ] Flown on over the edge she comes to the next piece of the same world, on the side she came from, still low and still flying; never into space. The way back leads to the land she left, with all that was done there.
- [ ] Over open sea she flies on until there is land or she turns back; the sea does not end the world.
- [ ] Climbing out stays one plain act, and the drawn keys and films show the new ones (`hints/groundCues.ts`, `echo/`).
- [ ] Fuel for low flight is small, and an empty tank never strands her.

## Notes

`craft/hop.ts` crosses the cloud to another cell of the same world already; `Lands.open` bakes a ground in a worker. A ground asked for before she reaches the edge spares the wait. Touches the same files as the rivers (LB-160): start from them.
