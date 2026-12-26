---
id: LB-168
title: Story: moons, stations and worlds in measure, and nothing passes through
kind: bug
status: done
priority: P0
size: M
area: [ui]
depends: []
owner:
created: 2026-12-26
done: 2026-12-26
---
## Why

The owner, playing (2026-12-26, with screenshots): a moon goes right across a planet's station and over his ship, "and we just colliding with it and nothing happens"; "there are definitely issues with scale ratio and distance"; and he could not find out how to land on the station.

What the code says: the station lies 1.94 radii from its planet's middle (`PLACE` in `station/berth.constants.ts`), the first moon's inner edge runs at 1.95 (`MOON.first` in `system/system.constants.ts`), so it brushes the station on every round. A shipyard from near is wider than that moon. A moon that comes near takes the ship out of the planet's hold (`worldAt` in `system/field.ts`). Docking needs a click on the station itself or a slow drift to its clamp, and nothing shows it.

## Done when

- [x] No moon's way crosses a station, its approach or a ring: each has room of its own, on many seeds.
- [x] Sizes read right side by side: a station is small beside a moon, a moon small beside its world, and moons go farther out. The way there stays short.
- [x] A world that comes upon her is felt: she is lifted over it or carried along, with her shadow on it; a hard meeting shakes and hurts. Never nothing.
- [x] Beside a station or yard one not yet visited, a small film shows the key E that brings her in, and at the clamp that E lets him out.
- [x] Before and after, in the page: a planet with moon and yard, near and from the whole system's view.

## Left

- With a key of flight still down the ring shows at a station, but E waits until it is let go: mended with the keys (LB-169).
- Out on a rock the wheel does nothing yet (LB-169).
- Her shadow is hard to see on bright ground.
