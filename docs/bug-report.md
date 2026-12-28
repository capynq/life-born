# Story: bug report from the owner's playtest (2026-12-28)

Read this before any other Story work. Verify each item in the running game, fix or answer it, and strike it through here with the commit that settled it. Items 1 to 5 are the owner's own findings and outrank the review notes below them.

Sources: the owner's play on 28 December; a headless Chromium run of the first three minutes (1440x900, no save, build of 535ed82); two rounds of review by three cheap agents who saw screenshots, the GIFs in `out/parked/` and the code, but no design notes. Code pointers are leads, not proven causes.

## Owner findings

### 1. The HUD is too small and speaks in riddles

- **Seen:** the four round gauges, the thought bubble and the dash pictures are small and carry no numbers or labels. The owner could not read fuel, air or damage at a glance.
- **Expected:** a larger, more detailed HUD with clear readouts, as in other space sims: fuel and air as bars with a percentage and the time left at the current rate, the ship's parts with their state, speed and heading, and the target's distance and time to arrive.
- **Where:** `src/story/dash/` (gauges, `dash/answer/`, `dash/card/`), `src/story/flight/needs.ts`.

### 2. Not enough freedom over the pilot and the ship

- **Seen:** the owner felt he could not do what he wanted with either: steering, stopping, placing, letting go.
- **Expected:** more direct control over both. Physical, flexible, predictable.
- **Where:** `src/story/flight/` (`ship.ts`, `gait.ts`, `pilot.ts`, `keys.constants.ts`), `src/story/land/pilot/`.

### 3. The selected tool is not visible

- **Seen:** after choosing a tool with 1 to 4 nothing on screen says clearly which one is in hand.
- **Expected:** a persistent, readable mark of the selected tool, on the HUD and if possible on the pilot.
- **Where:** `src/story/gear/`, `src/story/hands/press/`, `src/story/hints/hints.constants.ts` (`TOOL_SIGNS`).

### 4. The vortex glove fails silently, and its cooldown is unreadable

- **Seen:** in some places the glove did nothing although it was selected; nothing said why. When it can be used again, and how the wait passes, is unclear.
- **Lead:** `src/story/glove/palm.ts` aims only when `worn` is true (the glove is in the gear table and worn), the picked target is a glove target with `atOnce`, and it is `near` the pilot (`glove` reach in `src/story/gear/pieces.constants.ts`). Any of these failing clears `aimed` with no feedback. A charge is also dropped when `over()` reports a new charge or the target is over.
- **Expected:** every refusal shows its reason (not worn, no target, out of reach, recharging), and charge and recharge are visible as they pass.

### 5. A spare plate on the station could not be put down

- **Seen:** on the station the owner welded several plates, picked up one more, found no place for it and could not let it go.
- **Lead:** `src/story/hands/hands.ts` `release()`: a reach marked `lost` returns early and the item stays in his arms, by design ("Nobody let go of what the page `lost`"). A long press over no taking spot goes to `letGo`, a short one to `hand()`; check which path the station's yard takes and why neither dropped the plate. Also `src/story/station/loads/`.
- **Expected:** a held thing can always be set down or thrown, anywhere he stands, and the way to do it is shown.

## Review notes on the first minutes

Lower priority than the owner's findings; check each before acting.

6. **The engine hint does not say "hold".** `W ENGINE` reads as a press; `src/story/adrift/adrift.constants.ts` `KINDLE` wants a 1.1 s hold, and the engine lights by itself after 16 s. Neither is shown.
7. **Air turns red before the player knows what air means.** It starts at 24 percent (`START` in `src/story/flight/ship.constants.ts`); reviewers estimated the first warning at 45 to 90 s of flight. Not measured in the game.
8. **The ship is hard to find on arrival.** About 20 px, low contrast on the nebula; the eye goes to the planet first. The ring round the target world shows only after the first act.
9. **The key panel (H) lists all sixteen keys at once,** tools included that the pilot does not have yet.
10. **Q means two things:** scan in flight, READ on the star map (`src/story/map/`).
11. **The star map (M) is nearly empty** in the first minutes and gives no goal.
12. **The run-up after the burst** is 20 to 40 s of watching with nothing to do.
