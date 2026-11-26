---
id: LB-125
title: A planet changes type in one frame: make the change gradual and readable
kind: bug
status: doing
priority: P1
size: M
area: []
depends: []
owner: claude
created: 2026-11-27
done:
---
## Why

## Done when

## Notes
The owner (2026-11-27): "when we focus on some specific planet it can instantly transform into some other type of the planet, like from green and life ready planet to some dust planet. I think we should make it more smooth and intuitive so we don't just look on some reskin."

## Notes
- 2026-11-27 Investigation running: what triggers the class change, whether the terrain or only the palette changes, how fast the cause really is, what a transition can reuse.
- 2026-11-27 Cause: the planet's class is recomputed on the page every frame as a pure function (src/systems/classify.ts) and the surface cache is keyed on it (src/render/surfaceSlot.ts, src/surface/generate.ts), so a new class is a new surface swapped in within one frame; nothing remembers the old look. Triggers: a tier-4 impact strips oceans or air; the star brightens past the zone's inner edge; the giant phase; the star dying; and the life gate turns all green land bare in one step. Temperate and desert share the heightmap (only the sea level differs), so an in-place change is possible; greenhouse and giants have no continents.
- 2026-11-27 Plan (builder morph1): a page-side look latch whose progress chases the target at a limited rate and can reverse; the new look is revealed cell by cell in a telling order (sea by depth, ice by temperature, green by life rank, craters by seeded rank), a dithered crossfade only to or from a cloud deck; the impact splash plays at the site; the card shows a small cause picture; the strip and map dot follow. Settled pictures stay byte-identical, no pin moves. Starting durations: impact 6 s, zone crossing 12 s, star death or giant 4 s, life gate 5 s.
