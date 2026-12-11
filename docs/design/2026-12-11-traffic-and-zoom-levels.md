# Traffic, and one ladder of zoom levels

Advisory design, 2026-12-11. Owner's ask: "I want we see more live traffic in the systems and galaxies", "something similar should happen on planets as well", and "figure out how to separate rendering of that so we can enjoy the bigger picture of the universe and zoom in to some world and look how it actually develops, doing wars and growing."

> **Answered 2026-12-11.** The owner approves the approach and allows drawing that is "more-less fake just for scale and beauty", on one condition: looking closer must find something real, processed by the game beyond a predictable path (section 3.1). The same approach is to be used for galaxy shapes and clouds (section 8).

## 1. Where the game stands

- **Galaxy map.** Colony ships and probes are real records (`civShips`, the 256 soonest to arrive), each drawn for 1.3 wall seconds whatever its real flight took. Trade routes are lines between lights. Nothing moves on them.
- **System.** Rings and labels on home, capital and colony worlds. No built thing moves. Megastructures (the energy ladder, section 11 of `2026-11-27-world-sim.md`, W5) are designed and not built.
- **Globe.** Countries, Cities and Natural views of the watched world; a war is a border that flashes red. Station dots orbit the globe. Roads and sea lanes are drawn, and nothing travels on them.
- **Surface.** The Closer city view (`src/render/closer`) draws a city with its buildings, era, ruins and night lights. It exists only in `world-lab.html`; the game never opens it.
- **Layer rules.** Which layer draws at which zoom is decided by thresholds spread through `src/app/civMap.ts`, `civScene.ts`, `closeup.ts` and `camera.ts`. Only Closer has a draw budget test.
- **Detail.** One world at a time (the watched one) gets full tables; every other world ships one 20-number row. This is already the right split and stays.

## 2. Time decides what can be drawn, before zoom does

Real durations against the clock (28 stops, 3 months a second to 180 Myr a second):

| Trip or event | Real length | Seen as one moving thing at | Otherwise |
|---|---|---|---|
| Colony ship, star to star (0.01 c, a typical 3 to 10 map units) | 50 to 160 kyr, up to 650 kyr at full reach | Stars band: 1 to 25 kyr a second gives 2 s to 2 min of flight | Under a frame at the default 2.8 Myr a second |
| War on a world | 5 to 160 years by era | Peoples band: 10 yr a second gives 0.5 to 16 s; the civ hold already slows the clock for a selected people in its fast ages | A flash |
| Hop inside a system (world to moon, world to swarm) | Weeks to months | Orbits band: 3 months to 1 yr a second gives about 1 s | A flow |
| Sea crossing, road journey | Days to weeks | Never: under a second at the slowest stop | A flow |

So a level of detail has two axes, zoom and clock. For each kind of traffic a cell says **vessel** (one dot is one real trip, on its real path, for its real length) or **flow** (dots stand for a real volume on a real lane).

## 3. The one question: may a flow be drawn?

Two written rules pull apart. The owner's rule of 2026-11-27 says nothing fake is drawn: every comet on screen is a real one. The world-sim design (line 129) has the page animate "ships along lanes, army dots walking a front" between ticks with no state behind each dot. Section 2 shows single vessels are impossible for sea, road and most in-system traffic at any clock stop.

**Recommended: flows are allowed, under three conditions that keep them honest.**
1. **A real lane.** Dots travel only on a route the sim holds or derives: a trade link between two lights, a road or sea lane between two cities, an orbit between a world and a thing really built there.
2. **A real volume.** How many dots, and how fast they come, is a function of a number in the sim: the link's trade flow, the two cities' sizes, the war's pushes per year. A lane with no trade has no dots; a blockaded port goes quiet; a dark age empties the routes.
3. **Never a fake event.** A flow dot never arrives as news, is never selectable and never has a card. Anything the player can click or that appears in a log is a vessel with a record.

The alternative is vessels only: honest to the letter, but planets and systems stay still at every clock stop, and the surface shows growth only as buildings changing.

### 3.1 The owner's answer: flows far away, real things up close

Flows are allowed for scale and beauty. The condition is promotion: when the player comes close enough to tell one dot from another, the dots there are real.

- **Far (a level above):** flow dots under the three conditions above.
- **Near (the level where one dot is a thing):** the sim holds a record for each: where it left, where it goes, what it carries, and what can happen to it. A convoy can be sunk by a war on its lane, turned back by a blockade, lost in a storm class; a shuttle run stops when its habitat is abandoned. These outcomes come from the world's own state at that year, so the trip is not a fixed path.
- **Where records live:** only for the watched world and the watched system, made by the worlds pass when it brings that world current (the rule that the live game may depend on where the player looks; the deterministic test mode watches nothing, and a watched test pins its own digest). Records are short-lived cache, not saved.
- **Continuity:** a flow dot crossing into the near level is replaced by a record on the same lane at the same place, so nothing pops.

## 4. The ladder

Five levels, one table of layer alphas (a new `src/app/zoomLadder.ts` that the existing thresholds move into, as a pure move first). Each level draws its own traffic and a summary of the level below; nothing from two levels down is drawn at all.

| Level | Zoom | What it is for | Traffic drawn | Reads |
|---|---|---|---|---|
| **1 Universe** | Galaxies as blobs | The big picture | None. A galaxy with peoples shows their colours as a faint tint; a swarmed patch is dim red (W5) | `civLights`, galaxy records |
| **2 Galaxy** | Stars as points | Peoples as territories | Colony ships and probes as vessels for their real flight, with a trail; trade as flow dots on the route lines; a contact front pulses when two peoples meet | `civShips`, `civLights` links |
| **3 System** | Orbits visible | One people's home | Ships leaving and arriving on a line to the edge of the view, matched to the galaxy-level vessel; flow between the home world, settled moons, habitats and the swarm's arcs (W5); impactors (LB-129) | System records, `civShips`, W5 columns |
| **4 Globe** | A world fills a third of the view | A world's countries | Flow dots on roads and sea lanes; a war front that moves as regions change hands, with push marks on the fighting border; cities that grow as lit patches; launches as arcs to orbit | Watched world tables |
| **5 Surface** | A city fills the view | How they live | Closer, inside the game: the city in its era, growing between visits; carts, ships in the harbour and aircraft as flow; smoke and ruin in a city on a front | Watched world tables, the city row |

- **Entering a level is the same wheel.** Level 5 continues the close-up zoom over a city on the globe, the way the close-up continued the system zoom (LB-81): no mode, Esc steps back one level.
- **The big picture stays light.** Levels 1 and 2 never read a world's detail tables. Levels 4 and 5 exist only for the watched world, so their cost does not grow with the number of peoples.
- **A budget test per level**, as Closer has (median under 2 ms at its size): the galaxy marks with 256 vessels and flow on every visible route; the system layer; the globe with lanes and a war; the surface.
- **Motion runs on the visual clock.** A paused game is still, and pixel pins stay deterministic.
- **Dim by rank.** Flow dots are the dimmest marks of their level, below routes; vessels are brighter; a first of its kind may pulse once.

## 5. What the sim must add

Most of this is page work on tables that already ship. The sim adds little:

- **Galaxy trade flow.** The link flows exist in `src/systems/civ/trade.ts`; ship one number per link in `civLights` (already four link columns) if it is not there. No new state.
- **Ships for their whole flight.** The page keeps a flight from launch year to arrive year on the world clock; it drops the fixed 1.3 s life. No sim change; the 256 cap stays and is measured.
- **War on the globe.** The war record holds sides, dates, gains and falls; the front regions are derived. Add the last pushed region and its year to each war row so the page can show where the fighting is now. Small, saved, one rules bump shared with W5.
- **Surface traffic and city growth.** From city size, era, port flag and the lanes, all shipped. No sim change.
- **In-system flow.** Needs W5's ring, habitats and swarm to have somewhere to go.

## 6. Build order

Sequenced against the comets session (LB-129), which is editing the worker's frame files now and will then edit the system view and the close-up.

1. **Ladder as a pure move.** Gather the zoom thresholds into one table; trace and pixel pins identical. Page-only, touches `civMap.ts` and `civScene.ts`, not the close-up. Can start now.
2. **Galaxy traffic.** Whole-flight ships, flow on trade routes, the budget test. Page-only. Can follow at once.
3. **W5, megastructures**, with the war-row addition in the same rules bump. Starts after the comets sim slice is committed.
4. **Globe traffic and the moving war front.** After the comets page work has left the close-up.
5. **Surface: Closer in the game**, then its traffic. The largest step; the look can be judged today at `world-lab.html?closer=1&night=cycle`.
6. **System flow**, once W5 and the comets are both in.
7. **Galaxy forms** (section 8): mocks first; page-only, can run beside steps 3 to 5.
8. **Promotion to records** (section 3.1) lands with each near level: globe convoys with step 4, system craft with step 6.

## 7. Risks

- **Clutter.** A late galaxy has thousands of links. Flow is drawn only on routes in view and thins by rank before it thins by distance; the budget test sets the ceiling.
- **Speed.** New sim work is two small columns; the speed gate applies to step 3 only.
- **Closer in the zoom** needs the globe-to-city transition designed with pictures first (Opus, mocks judged by real screenshots), and a rule for which city the wheel lands on.

## 8. Galaxies that look like galaxies (owner, 2026-12-11)

The owner: galaxies today read as "constantly resizing circles"; use the same approach (beauty for scale, real when close) for galaxy shape and clouds.

- **Cause to confirm in step 0:** the page tracker re-derives each galaxy's outline from its member stars about every 2 s, so the drawn shape breathes with membership. The sim's galaxy records (LB-62: one per halo, stable key, stars, mass, spin) are shipped and the page does not read them yet.
- **Direction:** draw each galaxy as a stable body whose form comes from its record: disc or ellipsoid from spin and age, arms and dust lanes seeded by the record's key, a bulge from the central mass, size from the halo and star count eased over many seconds, never the raw membership radius. Mergers, stripping and quenching change the form because the record changes.
- **Up close it is real:** zooming in fades the painted form into the actual stars and clouds, as the system view fades into the map today.
- This is its own build (level 1 of the ladder) and needs pictures first: Opus mocks of spiral, barred, elliptical, irregular and merging forms, judged in the real game.
