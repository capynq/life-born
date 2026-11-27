---
id: LB-125
title: A planet changes type in one frame: make the change gradual and readable
kind: bug
status: review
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
- 2026-11-27 Landed (6e04791): a look latch and cell-by-cell change in place (seas, ice, lava, craters, green, cloud deck), an impact splash, a cause glyph on the card, strip and map dot following. Step 0 tally (seeds 1 to 3): class changes from impacts about 3,380, from the star's light about 1,698, giant about 1,025, dead star 136; life gate down 67. Waiting for the owner's eye. Not smoothed: a moon keyed on its parent's class still pops; a tidal-lock flip still jumps; rings; a first-frame spike of about 31 ms when a change starts.
- 2026-11-27 Browser check on the combined HEAD (ef0753a): a real change in the game (seed 2, Nymi d, desert to lava as its star brightens) ran 16 steps over 10.9 s, one step per frame at most, no whole-globe swap (per-frame pixel change no larger than spin alone), the cause glyph and line on the card throughout, the class line flipping at half; the strip thumb changed in place. Caveat: the world was selected 0.3 s after the change began, not before. A star dying with its card open: worst frame 41.6 ms against 38.0 ms before it, no errors.
- 2026-11-27 Browser check on HEAD 137fa46 with the new card, the owner's exact path: Nymi d selected and followed in close-up at sim 183, the change began at sim 382.6 (desert to lava, cause star), 17 steps over 12 s across 12,735 frames; the note showed from the first step to the last without a flicker, the class line flipped at step 8, the strip thumb changed 16 times in place. Left to polish: the temperature gauge and the orbit marker jump at step 0 while the globe takes 12 s (the gauge leads the picture); the card grows 41 px when the two-line note appears and shrinks when it goes.
