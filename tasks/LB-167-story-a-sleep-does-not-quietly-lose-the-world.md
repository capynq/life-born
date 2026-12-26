---
id: LB-167
title: Story: a sleep does not quietly lose the world
kind: bug
status: next
priority: P0
size: M
area: [ui]
depends: []
owner:
created: 2026-12-26
done:
---
## Why

The owner, playing (2026-12-26): he helped villagers on a green world, slept, and the land was an orange desert; from space the same world was still green, and every click on it was answered with the struck landing. He can never go back there.

What the code says: a sleep reaches up to 1e10 years (`SLEEP.years`), the star brightens, and a temperate world inside the zone's hot edge becomes a `greenhouse` (`src/systems/classify.ts`). `canLand` (`land/ground/groundWorld.ts`) refuses a greenhouse. The facts of the flight are the new ones, or the sign would not come; only its picture from space stayed the old one. Why is not known yet: start at `globes/globeDesk.ts` (`work`, `prepare` that may not work) and `journey.ts` (`refresh`).

## Done when

- [ ] The picture from space and the ground always show the same world: a test takes one from temperate to greenhouse while he is down there and asleep, and compares after the rise.
- [ ] A sleep ends before a living world is lost: he wakes while it is still green and its first signs of heat are seen; to sleep on is then his own choice.
- [ ] A world he has stood on never becomes one he cannot come back to: a greenhouse can be landed on, under its cloud, as the hot place it is.
- [ ] The villagers' fate is seen, not skipped: who lived there when it grew hot.
- [ ] Looked for in the other changes of class too (frozen, lava, ocean).
