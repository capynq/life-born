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

## Owner findings, second batch (2026-12-28): flight, scale, landing

Owner findings again; they outrank the review notes. Code pointers are leads.

13. **The ship is too fast overall.** Lower the general pace (`GAIT` in `src/story/flight/ship.constants.ts`; `src/story/flight/gait.ts`).
14. **The ship needs more control:** strafe left and right, a speed limit the player sets and changes, and a way to kill speed on demand.
15. **Parallax feels wrong** when landing on or leaving a world and when flying to a station: layers slide against each other in a way that does not read as one space (`src/story/land/`, `src/story/view/`, `src/story/station/zoom/`).
16. **Stations look too big next to worlds, and there is only one.** A station should be small beside a planet, and there should be several (`FAR_SIZE` in `src/story/station/berth.constants.ts`, `src/story/station/ofStar.ts`).
17. **Every landing looks the same,** a descent through a lot of clouds (`src/story/land/landScene.ts`, `src/story/land/land.constants.ts`).
18. **Once down, he cannot fly over the whole surface** or see the far side of the world. Low flight across a world, round to its night side, is wanted.
19. **Civilisations are missing from Story:** their growth should be seen on the surface and from space, as Explore already simulates it.

## Ideas for improvement

From three rounds of review agents (systems designer, sci-fi fan, space-sim veteran). None is decided; they are material for a dream session before building.

**Systems: one interaction table.** The code already has one path from a blow to the world's answer (`src/story/force/`, with answerers in `river/`, `rod/`, `fire/`, `belt/`, `line/`, `leap/`, `station/keeper/ways/`, `beasts/`). Grow it into a full table of tool x material, so the player invents solutions:
- ice, water, steam: the torch melts an ice dam, the river turns and washes out an ore seam; steam from wet ground hides him from the guard;
- a pendulum on the rope: the rope wraps round a ledge, he swings and lets go at the top (`line/`, `leap/`);
- a seam lock: a weld softened by the torch, or knocked out by the glove once cold and brittle;
- metal wakes the wreck: a knock on metal, and the old ship's lights answer in the same rhythm;
- one problem, many answers: past the guard at the lock by a thrown bottle, a steam screen, a stunned beast, a rope swing, or a burnt seam.

**Flight and feel.**
- Three assist modes: Drift (no assist), Hold (today's pace limit, shown on the HUD as the world's pull), Course (autopilot).
- Each ship part sets one number the player feels: engine the top speed, fins the turn rate, window the scan range, legs the hardest landing survived. Repairs are then felt in the hands.
- The ship on two hooks in the belt sways while he cuts, and he damps it; a rope that snaps is a dramatic moment, not a bug.
- Station plates drift as bodies: push one into its seat with the glove.
- The fold jump by how long it is held: short is near, long is far, an empty tank stretches the hold.
- Raiders without guns: a rope net, the torch's flash, a bell that calls the station's crew.

**Story.**
- A mystery in three acts: the count (the burst, billions of years, the wreck beating like a heart from its cleft), the others (station, villages and hunters' dens show others lived here, perhaps his own earlier passes), the seed (gifts and rings show which worlds were seeded with life).
- Characters with their own wants: hunters as rivals for ground who can be fed, the station that wakes as it is mended, the old guard who remembers the bad night.
- Three endings: the Garden (seed the worlds), the Ring (stay as the station's keeper), the Silence (let the ship go; the universe runs on without him).

**First prototypes suggested:** rope and hook in the belt with a swing; pushing a plate into its seat on the station; ice, water and steam on one screen; the assist switch with a visible speed limit.

## Owner findings, third batch (2026-12-28): emergence, the whole world, time

20. **What is in space must come from the simulation, never be arranged for the hero.** For stations and satellites the floor is our own solar system today (a crowd of satellites, several stations); above it, a people that grew faster than mankind may fill its system exponentially. Whether a system is empty, sparse or crowded is a random flow of events in the sim. The game must not tune the world so the pilot meets everything. The same rule holds for all of Story: villages, wrecks, guards, beasts, wonders.
21. **On a world he is held in a small square.** After landing he cannot walk or fly past the edge of the patch he came down on. The whole world should be open on foot and in low flight. (`ROUNDS` and `GIRTH` in `src/story/land/edge/edge.constants.ts` already describe once round a world; find what bounds the landing patch.)
22. **Worlds should be seen turning,** slowly as in real time. So he needs a way to let time pass that he chooses: sleep on a station or in space for as long as he wants (today a sleep jumps `SLEEP_YEARS`, `src/story/keep/keep.constants.ts`). He also wants to fly round a world in orbit himself and pick where to come down.
23. **Honest, but never empty: a measure for the first hour.** Item 20 must not leave a new player alone with nothing for an hour. The way out is choice, not tailoring: the world is never changed for him, but where a Story begins may be chosen. Among the stars the sim really made, the start picks one whose neighbourhood, as simulated, holds enough to meet within the first hour (for example a world with life or a people, ruins or a wreck, a belt, a station or a dead one), measured over many seeds. What he meets after that is the sim's. The things that are his own (the burst, his broken ship, its repairs, the old wreck's gleam) are always there by the story, not by chance. Set the floor by counting, over 200 seeds, how many minutes pass before the first thing to meet; tune the start choice, never the world.
24. **What peoples build must be as varied as possible,** in size, form and purpose, so that it looks beyond words, at No Man's Sky's level or better: from a lone satellite to stations, yards, habitats, rings, swarms and megastructures, each shaped by the people, its age and what it was for. To give searching such places a point, the ship and the pilot need a basic inventory (what he carries, what her hold keeps, what can be taken, traded or fitted).
25. **The scan's "finds" are not understood by the player.** Today (`src/story/lore/lore.ts`, `src/story/grow/`): each new kind of thing first read with the scanner on the ground (`WORDS` in `src/story/scan/scan.constants.ts`: iron, water, life, seam, spring and so on) and each world first read on the ground counts one find; nothing read from space counts. A find flies to the ship as a gold spark and fills one dot of the next part she can grow: the eye needs 6 (its lens lies by the old wreck; once fitted, worlds already scanned show marks from space, `src/story/grow/worldMarks.ts`), the leap needs 11 (its piece lies at the cleft; it opens jumps to other stars). Reading the old wreck part by part also counts as one find, and reading a useful thing lights the gauge it helps. The owner did not understand what the points are or what they give: make it representative, with a visible counter, what the next part is, what it will do, and where its piece lies.
26. **Villagers walk by a crude steering rule, not by finding a way.** How it works today: an errand is drawn by weighted lot (`errand` in `src/story/village/folk/errands.ts`; weights by adult, craftsman, child, times a per-person bias), and becomes a list of stops (place, deed, seconds, facing, load). `Person.go` (`src/story/village/folk/person.ts`) heads straight for the next stop, re-aiming about seven times a second, and steps round only the one nearest hut, hearth, well, forge or stone (`pastHomes`, `pastRound` in `src/story/land/footing.ts`) and round the ship. Weaknesses:
    - trees, slopes and other villagers are not avoided; they walk through each other;
    - a blocked cell or deep water ahead halts him and counts as arrived, and after 40 s (`WAY.patience`) he gives up and also counts as arrived, so a stop may be "reached" from far away;
    - beasts already find real ways over the ground (`src/story/beasts/herd/trail.ts`, through `src/story/land/way/`); villagers do not;
    - there is no day plan: the same lot by day and by night, except that on a night with hunters two keep the fire and the others go in.

## Ideas from round 4: flight, scale, landing, peoples

Material for a dream session, not decided. Numbers come from the constants, not from play.

- **Speed in ship lengths, not screen cells.** Today `GAIT.engine` 350 is about 20 ship lengths a second. Suggested: engine about 160, open space about 130, near a station about 55, near a world unchanged; or measure speed in radii of the nearest world.
- **Throttle like Elite and EVE.** A 10-step set-speed bar: blue (safe near worlds), yellow (open space), red (only with Shift). `[` and `]` step it, Shift+wheel too, `T` holds it (cruise), `X` is all stop (about 1 s from 160 with `PUSH.brake`), `Z`/`C` strafe, `G` a fast passage between worlds. These codes are free in `src/story/flight/keys.constants.ts`. `PUSH.side` today only damps sideways drift; there is no strafe key.
- **One depth for parallax.** Clouds, world, ground and station scale by separate formulas (clouds grow about tenfold through a descent). Give each layer one depth and one shared scale; check with three frames of one descent over a grid.
- **Stations small.** Today a far station is 0.29 to 0.53 of a world's radius. Suggested: 0.03 to 0.12, the world at least six times wider; roles such as watch light, relay, dark husk, lit yard. Their number follows item 20, not a fixed count.
- **Landings by the world's nature.** Cloud noise and palette are the same everywhere. Airless: dust and craters, no clouds; ocean: a long low glide and spray; desert: haze and dust devils; ice: a flat white horizon; peopled: smoke, and lights on the night side. Cloud cover from the climate (dry 0.15 to 0.3, wet 0.5 to 0.7).
- **A map of the whole world on M** while on the surface: the ship's dot, villages, how much of the round is done; village lights as the sign of night.
- **A people's ladder in Story:** fires seen from orbit as a point, villages with smoke and gifts, cities with lit night sides, roads and satellites, a spacefaring people with its own stations where he is a guest, war seen as flashes from orbit, ruins overgrown. Their regard for him moves with gifts, help and what he takes. First step: village lights on the night side of the globe, with no change to the sim.
- **Links:** the station network follows the peoples that built it; low, slow flight is the safe way round a world's far side.

## Ideas from round 5: emergence, the whole world, time

Checked in the code on 2026-12-28 (reading only, no play):
- **Stations are arranged today.** `withStation` in `src/story/station/ofStar.ts` gives the first star with worlds the dark post (`watch`), the next new star the `relay`, then perhaps a dead yard (`Husks.at`), one slot a star. That is the fixed sequence item 20 rejects.
- **On foot he is walled in.** `Floor.free` in `src/story/land/way/floor.ts` keeps him inside the ground with the margins `EDGE` (`src/story/land/pilot/pilot.constants.ts`), and `src/story/land/edge/crossing.ts` moves to the next ground only in the phases `in`, `aboard` and `low` (`READIES`), never on foot. The world itself already wraps (`ROUNDS`, `GIRTH`), and `src/story/land/edge/beyond.ts` builds ground past the edge on demand.
- **Time control exists aboard:** `PACES` 10, 100, 1000, 3e6 and unbounded years a second, with ceilings by a people's age (`FASTEST`) in `src/story/land/aboard/steer/steer.constants.ts`; waking on events in `src/story/land/aboard/sleep.ts`. Reviewer note to check: the pace may begin unbounded while the ceiling for camps is lower.

Proposals:
- **Orbital population derived from the sim, not counted.** A living spacefaring people (`makersAt`, `src/story/station/ofPeople.ts`) yields yards whose number and rings grow with its age and growth rate; a dead people leaves debris that thins with the years since its end; the system's bodies, Lagrange points and belts set the room. Growth by deterministic dice per span of years (hash of seed, people and span), up to the room. Spread to check with a histogram over 200 seeds before showing it; a reviewer guessed about 60 percent of stars bare, 25 with one yard, 10 with a few, 4 with a ring, 1 with a swarm.
- **A spectrum of systems:** untouched; early life spreading from the shores; ours today (thousands of satellites, a few stations); a people past mankind with habitat rings, swarms and megastructures; the dead (debris fields, dark stations, a silent megastructure, a lock that still holds air); a war at its height.
- **Contacts at scale:** clusters by class that open on a click, filters (stations, moons, ruins, belt, swarm), at most 8 nearest contacts on the HUD and a counter for the rest ("+1 423"), as in EVE's overview and Elite's contacts list.
- **The whole world on foot:** when he reaches the wall, run the same crossing as low flight does, with the next ground made ahead of him; test an hour's walk over three grounds with no fall into `lost` and the frame time measured.
- **A chosen sleep:** on a station or aboard, pick an hour, a day, a year, a thousand years or "until something happens"; a counter of how many times the worlds turned; stop on events (a ship near, life rising or falling, war, the star's end); the risk shown ahead from `yearsToTurn` and `yearsToEnd` (`src/story/system/turn.ts`). Worlds keep turning on their globes (`src/story/land/spot.ts`, `src/story/globes/`).
- **Example sleeps:** three hours on a station: the neighbour world turns half round, a city's lights spread on its night side, a new station by the moon that was not there; four hundred years adrift: three villages became an empire; forty thousand years: the rings are dust, one station is left, dark.
- **Choosing a landing site from orbit:** hold an orbit at 1.6 to 3 radii, a grid of latitude and longitude on the turning disc, a preview under the cursor (nearest shore, depth, the sun's height, so night and shallows show before landing), a ring set by a click, snap to shore.
- **An honest first hour:** never promise content, only legibility. The start star is chosen by honest criteria; the only promises are about time and sight (a world with lights in view early, a first landing within a day's walk). What lies there is the sim's.
- **Stories from chance:** a light on the dark moon after a sleep, a war in the sim; a dead station that hoots every four years, its rhythm from the people that was there; a pink mat of life on a lava shore that no other run has.

**First prototypes suggested:** a station census from the peoples (no fixed watch and relay) with the 200-seed histogram; walking across a ground's edge; a sleep dial with stop events, and a click on the globe to land there.
