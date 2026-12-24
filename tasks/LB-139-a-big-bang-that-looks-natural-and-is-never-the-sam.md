---
id: LB-139
title: A Big Bang that looks natural and is never the same twice
kind: task
status: review
priority: P1
size: M
area: []
depends: []
owner: claude
created: 2026-12-23
done:
---
## Why

Owner, playing: "also pls reimagine big bang animation so it looks more natural and realistic and impressive, add random factor here so it's always unique". Today the press gives a 0.35 s gather, a plain tint over the whole screen that cools in 9 s, and the same three-wave mottle every time.

## Done when

- The opening reads as one natural event: the point gathers, space bursts open, hot plasma churns and cools from white through gold to red, the fog clears, and what is left are the ripples from which the real gas and first stars grow. No cut and no plain tint.
- The ripples are where the universe's own matter is, so each universe has its own; on top each start draws its own character (shape of the burst, turbulence, colours within the palette, timing), so even the same seed looks different twice. A fixed roll exists for tests.
- Page only: the sim, goldens and saves do not move. Smooth frames, one bright rise and no flicker, a calm version under reduced motion.
- Before and after pictures and a short film are shown to the owner.

## Notes

- 2026-12-23 Stage 1: look and film strips in new files, not wired. Stage 2: into the scene once the double stars leave `src/render/scene*.ts`.
- 2026-12-23 Stage 1 done (`src/render/bang/`, not wired): films and design shown to the owner. Decided: the world is held at 1x for the event's first 9 s; the ripples fade out by 40 s and replace the endless red afterglow. The cooling middle is being made softer (it read as polished stone).
- 2026-12-23 Stage 2 done, not committed: in the game, with a softer cooling middle; the old look is removed. The world is held at 1x to age 9 on the one hold hook. Frame time at age 60 as before (2.17 ms, was 2.15); the slowest 5% of frames of the event itself take 3.5 to 4.7 ms until age 2.7, accepted for a few seconds once a universe. No pins moved. In review.
- 2026-12-23 Review: nothing reaches the sim or the saves. Being fixed: a slower pick and a hidden tab do not let go of the hold, two one-frame hitches (up to 0.3 s with autobang or a young save), a pause in the press gives a black screen, the help row of the old afterglow, motes under reduced motion, the trace script, test gaps.
- 2026-12-23 Review faults fixed: any pick lets go of the hold, a hidden tab lets go too, longest frame gap 0.3 s down to 0.06 s with autobang and 0.04 s on a young save, the point stays drawn while paused in the press, help row, motes, trace script, wiring tests. Left: `?speed=0` before the bang can be resumed only from the keyboard (dev parameter).
