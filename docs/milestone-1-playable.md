# Milestone 1: a playable build, then a pause

Written 2026-11-27 at the owner's request, and accepted by the owner the same day: "write down some milestone so far until which we will do everything and pause development a bit. Define key and not huge changes that are critical and required for playable build."

Status of each item lives in its task under `tasks/`; this page only fixes the scope. Anything not listed under "In" waits until after the pause.

## What "playable" means here

A new player starts a fresh universe, and within one sitting can:

1. watch galaxies, stars and worlds form without the picture or the controls getting in the way;
2. find a civilisation, open its home world and **see** its countries, cities and wars, with no reading needed;
3. follow one civilisation at a pace where its history is visible;
4. use the three powers on a world and see what they did;
5. learn any window from its `[?]` guide.

No backwards compatibility is owed (owner, 2026-11-27): the build is judged on fresh universes only.

## In: required before the pause

Each item is small or already under way. Sizes: S is under a day of builder time, M is one builder round.

| # | Item | Task | Size | State on 2026-11-27 |
|---|---|---|---|---|
| 1 | Countries, Cities and Natural views on a home world's globe, in the close-up and on the card; Countries opens first | LB-124 (W4a) | M | Landed (0c2d089). Left for item 3's round: a one-country world (31% of home worlds) paints one flat colour |
| 2 | The page and the sim build the same land, so borders never float over the sea; a world's land follows a climate nudge or a strike if the two diverge | LB-124 (W4a step 0; design 3.4 if needed) | S | Done for live worlds: measured on seeds 1 to 3, the land and sea mask never drifts without the player. Not done, and moved to "Out": land following the player's climate nudge or strike, and ended worlds whose planet changed class (22%) |
| 3 | Watch strip: chronicle icons from the world's log, look-back pictures of past eras, countries and cities on the rail | LB-124 (W4b) | M | Landed, with the one-country rule |
| 4 | Every `[?]` guide re-shot from a fresh universe, with steps for the new views and the new clock | LB-124, LB-128 | S | Done: every guide re-shot from a rules-14 universe (seed 2); no picture shows a live war |
| 5 | The clock: steady control, 28 stops in four bands, the hold for the civilisation you look at | LB-128 | done | Landed; needs the owner's eye |
| 6 | One pixel unit and one design across the HUD; pictures on whole pixels at the common setups | LB-127 | S left | Landed; leftovers at device ratio 1.5 moved to "Out" |
| 7 | The owner's eye on the fixes waiting in review: camera (LB-122, LB-126), black hole disc (LB-123), gradual planet change (LB-125), powers (LB-8) | those tasks | owner | Waiting |
| 8 | One play-check of a fresh universe from the bang to about 60 game-minutes in a real browser, at 1280x800 and 1440x900: no page errors, no window under another, every basic works (select, zoom, follow, card tabs, clock, watch, powers, save and load a file) | LB-130 | M | Done 2026-11-28: no blocker, 0 page errors; the findings fixed in two rounds (176d5d3, e1fabe6); the rest filed as LB-131 |
| 9 | Frame time with the new views on: the close-up of a home world and the galaxy map with 15 or more civilisations hold the display rate on the owner's machine; the sim stays inside the 10% rule (already measured for the world sim: at most 1.6% slower) | part of item 8 | S | Not confirmed. Headless Chrome only: the home-world close-up and watch mode hold the rate (median 16.7 ms, p95 16.7 to 33.3); the galaxy map with 17 civilisations does not quite (54.6 frames a second, p95 33.3 ms). The owner's machine is the real test |
| 10 | The production build boots and plays (`bun run build`, served without dev hooks) | part of item 8 | S | Done: boots and plays with no dev hooks and no errors |

## Exit check

The milestone is reached when all of these hold on one commit:

- items 1 to 6 and 8 to 10 are done, and item 7 has either the owner's yes or a filed follow-up for each task;
- typecheck, the comment check, the size check, the full suite, `LONG_GOLDEN` and the build pass on a clean copy;
- the play-check's findings are fixed or filed with a priority;
- `tasks/BOARD.md` shows nothing in `doing`;
- a handoff file for future Claude sessions is written (owner, 2026-11-27): `docs/handoff.md`, with the state of the build, what was decided and why, what is open, how to verify and land work here, and where everything lives.

Then development pauses and the owner plays.

**Reached on 2026-11-28 at e1fabe6**, except item 7, which is the owner's. A browser smoke of the first fix round found three more defects (look-back faces without countries, the wheel in a crowd and at the top clock, the Settings guide under the mouse); a second round fixed them. Full suite 3,402 pass and build green on e1fabe6; `LONG_GOLDEN` passes on 8649d10. An independent browser re-check on 8649d10 confirmed the wheel (follow on the first notch at the top and default clocks, sparse and crowded, both sizes) and the look-back on three more civilisations; it filed two leftovers on LB-131 (countries near a pole show as a sliver in the look-back; a star near a screen edge at the top clock can miss the follow). The other second-round fixes (guide clicks, Esc order, pencil, popovers) rest on their builder's browser check.

## Out: after the pause

These are wanted but not needed to play, or are too large for this milestone.

- **Comets and meteors as bodies** you can watch fall (design: [2026-11-27-comets-as-bodies.md](design/2026-11-27-comets-as-bodies.md), LB-129).
- **Save size.** A universe file at 120 game-minutes is about 1.4 MB gzipped after the world sim (was 0.9 MB). Compaction is a sim job with a rules bump.
- **The Closer city view inside the seamless zoom** (it exists in `world-lab.html` only).
- **The energy ladder and megastructures** (world sim W5).
- **A world's land following a class change** from the player's hand, a strike or the planet's ageing after the civilisation ended (a sim job with a rules bump). Until then a country on such a world is painted solid over the changed surface.
- **Impacts, ruins reused by a later civilisation, a civilisation returning to its lost birth world** on the world model, beyond what item 2 needs.
- **Pictures at odd pixel units** (device ratio 1.5, and two UI scale combinations): small icons sit half a device pixel off vertically.
- **Tier 2 and 3 powers** (LB-10), the hand on moons, giants and rogues (LB-8 P2d), marks and the `hand` hint.
- **Galaxy panels and forecast** (LB-30, LB-31, LB-32), bookmarks (LB-11), sound (LB-39), phones (LB-43).
- The P2 and P3 bugs on the board that the play-check does not hit.
