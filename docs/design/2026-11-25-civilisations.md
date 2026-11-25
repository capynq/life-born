> Advisory design (2026-11-25, designer civ9, read-only, HEAD 7a1919d) for LB-9. No sim was run. Tags: [m] measured, with its source; [e] estimate or arithmetic; [r] real-world figure from memory, to verify before it reaches the Codex; [d] owner decision (docs/decisions.md). Every rate and odd is in the advisor table (section 2.8) as A1, A2, ...: starting values for the calibration patch C2, not owner questions.

# Civilisations (LB-9)

## 0. Verdict

- **A civ is born on every world that reaches minds**, one per continuous habitable run. It climbs four home stages (farms, cities, space, the stars), then spreads light to light at 0.01 c [d], and ends in one of the four decided ways [d].
- **The default player sits at the cosmic rung**: one step is 92.6 kyr, so a homeworld's whole history after the rise fits inside one step, and a galaxy fills in 5 to 11 s [m swarm audit]. A single civ cannot fill 37 to 55 min. The window is carried by the population (a new civ about every 2 to 3 min there, then 9 to 15 per 10 min after 60 [m LB-7 sim]) and by Myr-to-Gyr rhythms: expansion **waves** separated by long **pauses** (a pulse per civ about every 45 s at cosmic speed), contact, crises and endings.
- **Turning points (TPs)**: up to six per civ (filter, leap, contact, crisis, shortage, dusk). Every civ runs the same code. A saved civ's TP opens an ask; the paced worker stops at the year it opens and snaps to the world rung. The civ decides by its own keyed draw at the deadline (60 world-years) if no answer has come [d].
- **Fine tier = year-resolved keys, never per-year ticks.** The state between keys is a pure function of the keys and the year (globe lights included). This settles the open question: the fine window is per TP, and it costs about 1 to 2 us per key, not per year (section 2.1).
- **The CivLoop jumps from key to key** (heap head, `nextCommandYear()`, target), so an idle civ feature costs well under 1 us per step.
- **State lives in one feature-state key, `civs`, with typed light columns.** No component, no body column, and no write to physics. Body goldens and `SIM_FINGERPRINT` stay; `RULES_VERSION` goes to 12. An older save with minds back-fills one civ per minds world at the load year.
- **Budget**: lights and trade follow the LB-29 count curve (U = 0.08 ms); events, the fine band and frame tables add about 0.02 ms. Total civ work stays at or under 0.12 ms per step in every window. Bodies stay bit-identical, so an equal-state speedLock is enough.
- **The page**: territory tint per settled light, dim ship dots, the home ring, globe lights (farms, cities, orbits, a glow under the ice), a civ line on cards, firsts plus saved-civ asks as the only toasts, and one Story epitaph per ended civ [d].
- **Build**: C1 pure model, C2 calibration replay, C3 the sim feature (the only sim build), C3b speed, C4 map and pace, C5 cards, asks and Codex, C6 globe, then C7 (faster-than-light travel and the void, later).

## 1. What the player sees and does

### 1.1 Seconds on screen (1x; the speed ladder multiplies)

Rungs [d]: cosmic 2.78 Myr/s, galaxy 100 kyr/s, system 1 kyr/s, world 1 yr/s.

| Beat (advisor id) | World years | Cosmic | Galaxy | System | World |
|---|---|---|---|---|---|
| One sim step | 92.6 kyr | 33 ms | 0.9 s | 93 s | 26 h |
| Rise: minds to farms (A1, median) | 7.2 Myr | 2.6 s | 72 s | 2 h | months |
| Farming age to cities (A2, mean) | 10 kyr | 4 ms | 0.1 s | 10 s | 2.8 h (2.6 min at 64x) |
| Industry to the filter TP (A3) | 60 to 200 yr | under 0.1 ms | 2 ms | 0.1 to 0.2 s | 1 to 3.3 min |
| An ask's deadline (A18) | 60 yr | (held, see 1.4) | | | 60 s |
| Space age to the leap TP (A4, mean) | 2.3 kyr | 1 ms | 23 ms | 2.3 s | 38 min |
| One hop, 16 units at 50 pc (A5, A6) | 261 kyr [e] | 94 ms | 2.6 s | 4.4 min | 3 days |
| New colony tint to full (A9) | about 10 Myr | 3.6 s | 100 s | 2.8 h | |
| Galaxy crossing, 53 to 83 hops | 13 to 31 Myr [m swarm audit] | 4.7 to 11 s | 2.2 to 5.2 min [d] | | |
| Pause between waves (A11, mean) | 120 Myr | 43 s | 20 min (drops to cosmic: no spread) | | |
| A civ's life (A24, median) | 3.3 Gyr | 20 min | | | |

Reading: below about 90 kyr a beat falls inside one step at cosmic, so the card jumps from "farms" to "among the stars" in a frame. The homeworld story belongs to the world and system rungs, and the galaxy story to the galaxy rung and the cosmic map.

### 1.2 What each zoom shows

| Zoom | Sees | Does |
|---|---|---|
| Map (the box) | A dim ring on a civ's home light; coloured tint patches on galaxies; HUD `CIVILISATIONS n` | Clicks firsts and asks; selects a galaxy |
| Galaxy | Tint grows light to light; dim ship dots on hops; borders where two hues meet; trade lines for the selected civ | Holds the galaxy: the galaxy rung while it spreads; selects a light: `SETTLED BY THE KELANI` |
| System | The home system: orbit sprites reaching moons and belts; ships leaving | Holds the system: the system rung; selects the homeworld |
| World | The globe: farm lights, then city lights, then orbit stations; a glow under the ice; dark ruins after an ending | Save (watch); answer asks; read the civ line |

### 1.3 Minute by minute from first minds (seed-typical, est.)

| Game-min | What happens [e unless marked] | Map at cosmic speed | Toast (all of them) |
|---|---|---|---|
| 33 to 34 [m: first-minds medians 33.0 to 34.1] | Minds; civ founded at the next year key; the rise takes about 2.6 s | Home ring | First minds (exists) |
| +3 s | The home arc (about 12 kyr) passes in one step: filter, space, leap | Home light tint fades in | First starfarers |
| +3 to +10 s | First wave: 2 to 10 lights, or the whole galaxy at about 1 in 2 per wave (A10) | Tint spreads over seconds | none |
| 34 to 37 | Pause of about 45 s, next wave; first trade links | One hue pulses | none |
| 37 to 45 | 2 to 4 more civs (births 3 to 5 by 45 [m LB-7 replay]), often in the same big galaxy; 17% fail their filter (A19) | 2 to 3 hues; a pulse every 15 to 30 s somewhere; a world goes dark | First civilisation lost (about 1 in 2 by 45 min) |
| 40 to 55 | Two fronts meet: contact TP, then trade, border or union | A border between hues; cross-border lines | First contact |
| 45 to 55 | A leader passes 50% of a big galaxy's open lights (calibration target) | One galaxy mostly one hue | A galaxy united |
| 55 to 60 | 5 to 9 alive; first shortages; a supernova takes a settled light | Gaps, re-settling | Saved-civ asks only |
| 60 to 90 | 9 to 15 births per 10 min [m LB-7 sim]; the first civs reach their dusk (median about 20 min after founding); unions; void crossings (if Q6) | Hues shift, fade and return | Epitaphs in the Story; saved asks |

The window is filled by motion on the map plus four firsts spaced over about 20 min. No civ event toasts unless it is a first or belongs to a saved civ [d].

### 1.4 Turning points and the ask

- **Deadline rule** [d]. An ask is sim state `{civ, tp, kind, options, openedYear, deadlineYear = openedYear + 60}` (A18). Pause freezes it. With no answer by `deadlineYear`, the civ draws its own option, weighted by its traits (A29).
- **The answer** is `civChoice {civ, tp, option}`, keyed by the year it arrives. It takes effect that year, and its draws use that year, so when the player answers matters, as designed. "Let them decide" sends `option: -1`, the civ's own draw at that year.
- **The hold (pacing only).** A TP opens one year after its trigger, as a queued key.
  - The loop exposes `holdYear()`: the earliest queued TP opening of a watched civ.
  - Before each `region.step()`, SimHost runs the loop to `min(Y(n+1), holdYear())`, rechecking after every key. If it stops short, it does not step: it re-syncs the accumulator to the loop's year and snaps the pace to the world rung (`PaceEase.snap`, no easing). After the answer it eases up.
  - While an ask is open the worker caps the rate at 1 yr/s (Q4).
  - A bare `region.step()` loop has no host, so it runs straight through and the civ decides. Keys and their order are the same either way, so outcomes are the same.
- **No hold without a player** (integrator, from the advisor review). The worker holds only while the page is visible and no autopilot runs (idle tour, N flight, finale): a hidden tab, the tour or the finale never stop at an ask, and the civ decides at its deadline by its own draw. Outcomes do not depend on the hold, so this changes pacing only.
- **Watching never changes the universe.** A watched civ whose ask is left unanswered resolves each turning point in the same year with the same draw as an unwatched civ. C1 pins this with a test (watched-unanswered digest equals unwatched digest); otherwise bookmarking alone would change outcomes.
- **The click path to the first ask.**
  1. Before minds (recommended): a world at LIFE ON LAND is saved. Saving a world watches any civ born on it (Q3, the `civWatch` world key), so its first ask is the filter.
  2. After minds: the player clicks First minds and the camera holds the world. With Q2 the rise plays at the galaxy rung, which leaves about 70 s to press Save.
  3. Odds: the rise is still running after a 2 s reaction about two times in three (A1). Otherwise the first ask is the civ's next TP (contact, crisis or dusk).

### 1.5 The rung resolver ("alive here")

| Held subject (selection, follow, close-up) | Rung |
|---|---|
| A live civ's homeworld (Q2 recommended: by phase) | rise: galaxy; farming age: system; industry, filter and asks: world; space age: system; starfaring: system |
| The same, if Q2 keeps the decision | world (1 yr/s) once the civ has farms; galaxy during the rise |
| A star or planet in a settled light's system | system |
| A galaxy, or a body seen at galaxy scale, whose galaxy is spreading (a ship in flight, or a light settled in the last 2 Myr of world time) [d clock design] | galaxy |
| Anything else; any autopilot (idle tour, N, finale) | cosmic |
| An open ask anywhere (sim state, in the worker) | ceiling: world |

The page computes the wish from frame tables. It is pacing only, so page galaxy identity is harmless here. It keeps the 1 s dwell before slowing and speeds up at once [m LB-5 P3].

## 2. The civ model

### 2.1 Stages and tiers (by civ state, never by focus)

| Stage | Meaning | Step tier | Event tier (heap keys) | Fine band (year-resolved keys) |
|---|---|---|---|---|
| RISING | Minds to farms (A1) | none | STAGE | yes |
| SETTLED | Farms and villages (A2) | none | STAGE | yes |
| WORLDWIDE | Cities cover the world; filter TP (A3) | none | STAGE, TP, HAZARD | yes |
| SPACEFARING | Own system: moons, belts (A4); leap TP | none | STAGE, TP | yes |
| STARFARING | Holds lights; waves and pauses | its lights (share, stock), links | WAVE, LAUNCH, ARRIVE, TP, HAZARD | only while a TP is open |
| INWARD | Stayed home at the leap | home light only | TP (crisis, dusk), HAZARD | only while a TP is open |
| ENDED | Epitaph (cause, span, peak lights) | none | none | none |

- **The fine band in numbers.** At 2 us per tick, the LB-29 window (0.02 ms per step) holds 9 civs x 20,000 years per 10 game-min. The sim's own arrivals at 60 to 90 min are 9 to 15 per 10 min [m], so per-year ticks would be over budget even once per civ.
- **What replaces them.** The fine band is event-driven: about 10 to 20 keys per homeworld arc and 2 to 4 per TP. Globe growth and hazards are closed forms keyed by stage years: an exponential wait is drawn once, as `civDraw(seed, civ, year, salt)`.
- **Per TP or per civ?** Per TP, at no per-year cost. If a later rule ever needs per-year integration, it gets at most `floor(300 / us per tick)` ticks per step, by counts [m LB-29].

### 2.2 Turning points (at most 6 per civ, A23)

| TP | Opens | Options (unsaved weight) | Effect |
|---|---|---|---|
| 1 Filter | 60 to 200 yr into the industrial age (A3) | Restraint (0.35 + 0.5 caution) · Race | A collapse within 500 yr with chance 0.08 / 0.25 (self-made end); Race halves the leap wait |
| 2 Leap | End of the leap wait (A4) | To the stars (0.3 + 0.6 drive) · Stay home | STARFARING (the home light enters the lights, first wave) / INWARD |
| 3 Contact | First meeting with each of the first 2 partners | Trade (0.65) · Border (0.25) · Union (0.10, only at a size ratio of 3 or more) | Cross-border links / waves avoid them / the smaller joins the larger (its ending: by another civ) |
| 4 Crisis | The capital or a light holding 20% or more of the civ's share is lost; the home world's habitable end is 100 Myr or less ahead; its galaxy merges with another civ's (A22) | Shelter (0.5) · Flee (0.5) | Threatened lights keep half their share / abandon them and start a wave toward rich lights; an INWARD civ that flees makes its leap |
| 5 Shortage | 25% or more of its lights short for 20 Myr (A16) | Trade harder · Seek rich systems · Take | Trade flow x2 / a wave now, weighted rich^3 / conflict odds on border links x10 (A17) |
| 6 Dusk | Its fading draw comes due (A24) | Endure (0.5) · Ascend (0.2) · Scatter (0.3) | Decline x0.5 and no more waves / ends now, self-made and peaceful / one last wave at high q, then decline |

- TPs 1, 2 and 6 come to every civ that lives long enough; 3 to 5 depend on the cosmos. A civ that survives its filter sees 3 to 6 [e]; one that fails it sees one.
- Under-ice civs (a quarter of minds, a third by 90 min [m]) wait 5 times longer for the leap and go with half the weight (A28, Q5). They must break the ice and find the sky first.
- LB-10's "inspire" becomes a salt (`nudges`) on a civ's TP draws, as on the life ladder.

### 2.3 Expansion: lights, waves, ships, territory

- **Light**: a representative system for about 10^8 stars [d]. A light is **eligible** when:
  - it is a live `Kind.Star` with a planetSystems record that keeps at least one planet (`mask`) [m LB-29 "open lights": 893 to 948 at 30 min, 1,547 to 1,839 at 60, 1,806 to 2,038 at 120];
  - it is a member of the civ's galaxy record (`liveKeyOf`), or of the target galaxy for a void crossing (Q6);
  - no civ owns it.
- **Keyed by `sysId`**, which survives the star-to-remnant spread, unlike the body id [m `planetSystems/events.ts`]. The host id and a cached index are refreshed by a new `hostMoved` event from `noteStarDeath` and `noteStarStarMerger`.
  - A white-dwarf host keeps the light at share x0.3 and richness x0.5.
  - A neutron-star or black-hole host loses the light; a supernova harms only its own system [d]. Neighbours get the regional hazard of A27.
- **Richness**: computed once, at the settle event, from `systemOfStar` (belts, giants with rings, icy moons) and the record (`bornZ`, traits, `cut`) (A13). It is stored in the light row. Colonies favour rich systems [d].
- **Waves** (A10, A11), percolation-style [r Landis 1998]:
  - When a wave starts, every frontier light launches one ship with chance q to its best target within reach (A8). The weight is richness^1.5 x exp(-d / 16 units) (A12).
  - Each new colony launches after the settle delay (1 kyr [d]) with chance q x decay^generation.
  - The wave ends when no ship is in flight; then the pause draws the next start. About half the waves stay local (6 lights or fewer); the rest sweep until stopped by borders or the galaxy edge.
- **Ships**: `[civ, fromSys, toSys, launchYear, arriveYear]` plus one ARRIVE key. Hop years = wrapped distance x 50 pc x 3.26 / 0.01 (A5, A6). A target taken on arrival means contact, not a fight [d mostly peaceful].
- **Settled share** c per light (0.01 at arrival, logistic, A9) drives tint alpha, production and trade weight. Launches do not wait for it, which keeps the decided hop pacing.
- **Leader**: the civ with the most lights in a galaxy record. The galaxy card shows its share of open lights [d the leader holds most].

### 2.4 Economy: mining, storage, trade, shortage

| Item | Rule (A14 to A17) |
|---|---|
| Stock | One number per light: `stock += (rich x c - 0.8 c) x dMyr`, capped at 50 Myr of use |
| Shortage | `stock` below 2 Myr of use sets the light's `short` flag |
| Links | K = 4 nearest same-civ lights within reach (or a trade partner's border lights), rebuilt at settle and loss events, never per step |
| Trade | Per link update, `flow = 0.25 x (stock_i - stock_j)`, staggered `link e on step = e mod c` [m LB-29: bursts are 1.5x the worst step] |
| Conflict | Each border-link update where one side is short flips one border light with chance 0.002 (x10 after "Take"); a civ whose last light is taken ends by another civ |

### 2.5 Contact

- Contact is made when:
  - a ship's target is foreign-owned;
  - a new colony has a foreign light within reach;
  - or a galaxy merger joins two civs' galaxies (a key from the `successor` map, through `liveKeyOf`).
- The first contact per pair opens TP 3 for both, if each has TP slots left; otherwise each draws.
- A newcomer born inside a leader's territory starts with contact at its leap: the zoo case [r Ball 1973], with the same options.

### 2.6 Hazards and endings [d four kinds]

| Ending | Causes | Epitaph line |
|---|---|---|
| Self-made | Filter collapse (A19); Ascend; all lights lost after "Take" | THEY ENDED THEMSELVES · THEY LEFT |
| Cosmic | Homeworld lost before the leap: the star brightened (the main life killer [m LB-7]), a 500 km impact, stripping, the host died; every light lost to dying hosts; the universe halted (freeze, crunch, rip: the post on the halting step ends all, cause "the universe ended") | THEIR STAR ... · THE UNIVERSE ENDED |
| By another civ | Union (absorbed peacefully); last light taken | JOINED THE ... · OVERRUN BY THE ... |
| Fading out | The dusk's decline (A24): shares decay over about 200 Myr until every light is under 0.02 | THEY FADED |

A homeworld that ends after the leap opens a crisis (TP 4) and the capital moves to the richest light. An INWARD civ dies with its world. Galaxy mergers bring contact, never an ending by themselves.

### 2.7 Census (est., A19 and A24; calibrated in C2)

| | 45 min | 60 min | 90 min |
|---|---|---|---|
| Civs born (worlds with minds) | 3 to 5 [m replay] | 9 to 15 [m sim 15/12/9] | 41 to 54 [m sim] |
| Ended: filter (17%) | 0 to 1 | 2 to 3 | 7 to 9 |
| Ended: faded (Weibull 4 Gyr, k 2) | 0 | 2 to 3 | 17 to 20 |
| Ended: cosmic (inward civs, home lost) | 0 | 0 to 1 | 2 to 4 |
| **Alive** | 3 to 4 | 5 to 9 | 15 to 25 |
| Settled lights (bounded by open lights in galaxies with civs) | 20 to 200 | 200 to 800 | 1,000 to 2,000 |

### 2.8 Advisor table (starting values; "advisor to set")

| Id | Quantity | Start | Why (realistic, sci-fi, engaging) |
|---|---|---|---|
| A1 | Rise, minds to farms | 3 Myr + Exp(6 Myr), median 7.2 | Hominins about 7 Myr to farming [r]; at the galaxy rung about 70 s to save the world |
| A2 | Farming age | 6 kyr + Exp(4 kyr) | Neolithic to industry about 10 kyr [r]; 10 s at the system rung |
| A3 | Industrial age; filter opens | 150 to 300 yr; filter 60 to 200 yr in | 1760 to 1957 [r]; the ask lands mid-age |
| A4 | Leap wait | 300 yr + Exp(2 kyr) | A 0.01 c drive within centuries; the space age is a few seconds at the system rung |
| A5 | Ship speed | 0.01 c | [d] |
| A6 | Parsecs per map unit | 50 | [d] 30 to 70 |
| A7 | Settle delay | 1 kyr | [d swarm audit] |
| A8 | Reach | 40 units (2 kpc, 2.5 x the median spacing) | Enough for one gap; a hop takes 0.4 to 1 Myr at most |
| A9 | Share growth | logistic, e-fold 2 Myr | 10^8 stars filled by an inner front; the tint grows in about 100 s at the galaxy rung |
| A10 | Wave q; decay | q = clamp(0.2 + 0.5 drive + U(-0.15, 0.15), 0.1, 0.9); decay 0.8 | About half the waves local [r Landis 1998]; tune so a leader passes 50% at 45 to 55 min |
| A11 | Pause between waves | Exp(120 Myr) | Long pauses as in the Polynesian spread [r]; a pulse per civ about every 45 s at cosmic speed |
| A12 | Target weight | rich^1.5 x exp(-d / 16) | Favours rich systems [d], prefers near ones |
| A13 | Richness | (1 + 0.5 belts + 0.3 giants + 0.2 icy moons) x clamp(Z/Zsun, 0.3, 2) x (1.2 if over 1 Msun) | [d list]; metals matter; LB-65's "metals lost to impacts" enter through traits |
| A14 | Production, use, storage, shortage | rich x c; 0.8 c per Myr; 50 Myr; under 2 Myr | Poor regions (outskirts, young and metal-poor) run short |
| A15 | Trade | K 4, flow 0.25 x gap, cadence from the curve | [m LB-29] |
| A16 | Shortage TP | 25% of lights for 20 Myr | Rare, about once in a long life |
| A17 | Conflict | 0.002 per border-link update when short; x10 after Take | Mostly peaceful [d] |
| A18 | Ask deadline | 60 world-years | 60 s at 1 yr/s [d clock design] |
| A19 | Filter failure | Restraint 0.08, Race 0.25; restraint weight 0.35 + 0.5 caution | About 17% of civs fail [e]: a Great Filter that is real but not cruel |
| A20 | Leap | Go weight 0.3 + 0.6 drive | About 60% go [e]; INWARD civs give quiet lit worlds |
| A21 | Contact outcomes | Trade 0.65, border 0.25, union 0.10 | Mostly peaceful [d] |
| A22 | Crisis triggers | 20% share or the capital; 100 Myr warning; merger | Cosmic beats tied to real sim events |
| A23 | TP caps | 6 per civ; contact for the first 2 partners; one crisis per trigger kind | 3 to 6 TPs for survivors [d] |
| A24 | Fading | Weibull scale 4 Gyr, shape 2 (median 3.3 Gyr, 20 game-min); decline 200 Myr; INWARD civs x1.5 scale | L is unknown [r Drake]; early civs end in the late game while new ones rise |
| A25 | Dusk weights | Endure 0.5, Ascend 0.2, Scatter 0.3 | Transcension [r Smart 2012] as a peaceful self-made end |
| A26 | Traits | drive, caution ~ U(0, 1) keyed at founding | Civs have characters; unsaved choices follow them |
| A27 | Remnant hosts; regional hazard | White dwarf: share x0.3, richness x0.5; neutron star or black hole: light lost; neighbours within 1 hop lose share x0.8 | [d supernova harms its own system; neighbours add a regional rate] |
| A28 | Under ice | Leap wait x5, go weight x0.5 | No sky until the ice breaks [r Europa] |
| A29 | Unanswered ask | Own draw with the weights above, keyed at the deadline year | [d] |
| A30 | Faster than light (C7) | 3% per civ at the leap or dusk; theft at contact 20%; hops x100 | [d rare, can be stolen] |
| A31 | Void crossing (C7, Q6) | A leader holding 50% or more; nearest galaxy record; 0.01 c (1 Mpc in 326 Myr, about 2 game-min) | A late-game beat |
| A32 | Load weights | W_L, W_K refit on C3 code (typed stub 7, 1.5) | [m LB-29] |

**Calibration targets for C2** (seeds 1 to 3, 100 salts):
- First starfarers by 34 to 38 min; first contact at 40 to 55; first civ lost at 35 to 50; a galaxy united at 45 to 60.
- Alive: 5 to 9 at 60 min and 15 to 25 at 90; median civ life 15 to 25 game-min; 3 to 6 TPs per civ that survives its filter.
- About half the waves local; a pulse somewhere every 15 to 30 s through 37 to 55 min.

## 3. Sim integration

### 3.1 The feature

- `src/features/civs/`, dependsOn `planetSystems`, `life`, `galaxyRecords`. Files (each under 300 lines): `index` (defineFeature, init), `loop` (CivLoop), `heap` (keys), `found` (minds hook, back-fill), `lights` (step tier), `waves`, `turns` (TPs, asks), `hooks` (events), `frame`, `digest`.
- The pure model goes in `src/systems/civ/` (C1): draws, stage times, TP tables, richness, the share and stock step, the p/c curve and globe coverage. The page imports it for globe curves, so the two cannot drift.
- **Systems**: one `post` system at order 30 (after life at 29) is the step tier.
- **Hooks**:
  - `lifeRose` to rung 7 queues FOUND at the step-landing year plus 1;
  - `lifeFell` on a home slot means home lost;
  - new event `hostMoved {sysId, from, to}`, one emit each in `noteStarDeath` and `noteStarStarMerger`;
  - galaxy merges are read from `successor` on the 2 s records pass.
- **Events out**: `civFounded`, `civStage`, `civTurn {kind, option, decidedBy}`, `civAsk`, `civContact`, `civEnded {cause}`, `civFirstColony`. They go to the dev log and to the page's CivWatch. The feed gets none of them [d logic over story log].

### 3.2 State, save, rules

| Part of `featureState.civs` | Shape | Size at 1,000 lights and 100 civs [e] |
|---|---|---|
| `origin`, `civYear`, `nextCivId`, `seq` | numbers | |
| `lights` | typed columns, packed (append on settle, swap-remove on loss): `sys` Int32, `host` Int32, `idx` Int32, `civ` Uint16, `share` / `stock` / `rich` Float64, `since` Float64, `gen` Uint8, `flags` Uint8, `links` Int32 x4 | about 60 KB |
| `heap` | Float64Array rows `[year, seq, kind, civ, a, b]`, ordered by (year, seq) | under 20 KB |
| `civs` | objects: id, home {sysId, slot, run}, galaxy key, stage and stage year, traits, TP mask and outcomes, wave {on, q, gen}, watched, partners, counters | about 30 KB |
| `ended` | epitaphs: id, home, born, endYear, cause, peak | small |
| `watch` | world keys `sysId * 8 + slot` from `civWatch` | small |
| `asks` | at most one per watched civ | small |

- **Rules.** `RULES_VERSION` goes 11 to 12; `migrations[11]` is the identity.
  - `save-components` adds `civs` to the construction-time feature-state keys (init creates it).
  - No component and no body column changes.
  - Snapshot and clone cost about +1.2 ms per 1,000 lights per save [m LB-29 on records], not per step.
- **Back-fill.** When `civs` is missing, or `origin` is null after the bang:
  - set `origin = steps - round(epochElapsed / dt)`. `epochElapsed` is summed by dt each step and saved [m `region.ts`]; C3 checks it equals the anchored origin on a fresh run;
  - set `civYear = yearAt(steps)`;
  - found one civ per minds slot (rung 7) in (sysId, slot) order, at RISING and the load year.
  - `LifeSlot` stores no time of minds, so back-filled civs start fresh [d old saves: no polish].
- **Fixtures.** `save-f4c5694` (10 s) and `save-0d09c47` (600 s) have no minds: they load to an empty civ state, the same twice, and are never regenerated [d]. C3 adds `tests/fixtures/save-<base>.minds.v8.gz` (about 2,200 game-s on a seed with minds by then, made by `scripts/make-save-fixture.ts` on the tree before C3, about 0.5 to 1 MB gzipped [e]) to test the minds back-fill for real.

### 3.3 The CivLoop

- **Installed in `init`** (`region.civ = loop`, the probe pattern). `anchor(steps)` is called by `startEpoch` for new games; older saves use the back-fill above.
- **`runTo(to)` jumps; it never iterates years** (`runYears` walks 92,593 per step):

  ```
  while civYear < to:
    next = min(heap.head.year, region.nextCommandYear(), to)
    if next > civYear: civYear = next; continue
    region.applyCommandsAt(civYear); run heap keys at civYear in seq order; civYear += 1
  ```

  This is a new `runKeys` in `src/engine/civClock.ts`, an addition with no engine pin.
- **`holdYear()`** and **`runHeld(to): number`** are used only by SimHost (section 1.4). `keyed(type)` is true for `civWatch` and `civChoice`.
- **Order at one year** [d clock design]: the physics step landing there (the step tier is a post system of that step), then year-keyed commands, then heap keys. Civ code never writes a body column; it reads physics only through cached indices and records.

### 3.4 Determinism

- **Draws.** Every draw is `civDraw(seed, civId, year, salt)`, or `civDraw(seed, sysId, year, salt)` for a light. Salts are per purpose: stage, TP open, option, hazard, wave q, launch, target, contact.
  - Nothing touches `region.rng` or `Math.random`.
  - Draws are keyed, never counted, so grouping, skipping and pacing cannot move them.
- **Order.** Heap ties break by `seq`, which comes from a counter in state. Light order is packed order, which follows the event order. Civ ids are given in founding order, with same-year ties by (sysId, slot).
- **The coarsening p and c** come from counts only (settled lights N, links L) at the start of each step-tier pass [m LB-29 curve]. Light i updates when `(step + lightSeq) % p == 0`, with rates scaled by p; `lightSeq` is stable, so a swap-remove cannot move the stagger.
- **Rules read sim galaxy records only**, never the page tracker [d].

### 3.5 Commands

| Command | Payload | Keyed | Effect |
|---|---|---|---|
| `civWatch` | `{sysId, slot, on}` | by year | Watches the civ born on that world, now or later. The page sends it when a planet is saved or unsaved (Q3) |
| `civChoice` | `{civ, tp, option}` (-1 means let them decide) | by year | Decides the open ask at its year; after the deadline it is ignored |

The command log stays tiny, a few entries per saved civ. SimHost keeps the last 1,024 after each save [m `COMMAND_LOG_KEEP`].

### 3.6 Frame tables (cached by a stamp, as `lifeRows`)

| Field | Columns (Float64) | Rows | Bytes, typical / worst [e] |
|---|---|---|---|
| `civRows` | id, home host id, slot, sysId, galaxy key, stage, stage year, born year, end year or -1, cause, lights, peak, TP mask, flags (watched, inward, under ice, ask), ask kind, ask deadline | live plus ended (100 or fewer) | 6 / 13 KB |
| `civLights` | sysId, host id, civ, share, stock, since, flags, links packed (2 x 2 row indices) | settled lights | 32 / 128 KB (2,000) |
| `civShips` | civ, from sysId, to sysId, launch year, arrive year | in flight, 256 soonest | 3 / 10 KB |

- **Copy cost.** The tables are copied per frame (about 10 us at typical size [e]). If C3's `fillFrame` bench shows more than 0.02 ms per step at 64x, send them only when the stamp changes, and let the page keep the last.
- **Frame buffers** go up by 3 (`worker.test`).

## 4. Budgets

| Item | Cost [source] | How it is bounded |
|---|---|---|
| Idle (no civ) | Under 1 us per step [e]: one heap peek, `nextCommandYear()` over an empty `pending`, an early return in the post system; the stub idle was 0.04 to 0.09 us [m LB-29] | Target 0.02 ms; 20x margin |
| Step tier per light update | Ceiling 0.12 us; typed 0.04 to 0.07 [m LB-29, 5,000-cap tree] | The curve: lights and trade at most U = 0.08 ms |
| Link update | Ceiling 0.03 us; typed 0.011 to 0.015 [m] | Cadence c from the curve, staggered |
| Event key | 1 to 2 us; a launch with a target scan about 5 to 10 us over the galaxy's members [e] | Up to about 2 arrivals per step in a sweeping wave; well under 0.1 per step on average [e] |
| Fine band | Per key, inside the event row | No per-year work |
| Per civ (not per light) | About 20 keys in the home arc plus about 3 per TP: about 40 to 60 us per lifetime [e] | 50 civs is about 3 ms per run |
| Frame tables | About 0.01 ms per frame, at most 0.3 frames per step at 64x [m LB-29 rule] | 0.02 ms |
| Save | +1.2 ms per 1,000 lights per save [m] | Every 15 s, not per step |

- **p / c from the LB-29 curve** (typed W 7, 1.5; heavy 13, 3; to refit):

  | Lights | 500 | 1,000 | 2,000 |
  |---|---|---|---|
  | Typed, K 4 | 1 / 4 | 1 / 6 | 3 / 4 |
  | Heavy, K 4 | 1 / 4 | 3 / 4 | 5 / 9 |

  At 50 civs, 500 lights is 10 each, so the curve, not a cap, carries the late game: updates get coarser, and nothing waits [d].
- **A 90-min universe with about 50 civs born** (15 to 25 alive, 1,000 to 2,000 lights): lights and trade at most 0.08 ms by construction, events about 0.005, frame tables about 0.01, idle nil, so about 0.1 ms per step.
  - That is under 10% of every 60 to 120 min cell (0.18 to 0.22 ms at 6 helpers, 0.40 to 0.50 at 0 [m LB-29]).
  - At 30 to 45 min (strictest cell 0.12 ms) there are 5 civs or fewer and 200 lights or fewer: about 0.02 ms.
  - LB-29 saw 2 to 4x slow chunks in its stub; keep the 0.12 ms ceiling with that in mind.
- **Measure (C3b).** Civs write no body column, so bodies stay bit-identical and an equal-state `speedLock` (`MODE=track`, then marks) is valid.
  - Windows 30, 60, 90 and 120 min; 0 and 6 helpers; with a base-against-base noise pair.
  - Add a forced-load arm: every minds world founded at the mark and every wave sweeping.
  - Refit W_L and W_K into `CIVS` before any cap is raised.

## 5. Page

- **Cards** (true facts, no history rows [d]):
  - Homeworld: the life line becomes `THE KELANI · CITIES COVER THE WORLD` (or FARMS AND VILLAGES / IN SPACE / AMONG THE STARS · 34 LIGHTS / STAYED HOME). More shows `CIVILISATION FOR 1.2 GYR · TURNING POINTS 3 · LAST: TO THE STARS`. After the end: `THE KELANI ENDED 300 MYR AGO · THEY FADED`.
  - Star (settled light): `SETTLED BY THE KELANI · 40%`, `TRADES WITH 3 LIGHTS`, `SHORT OF METALS` when short, `RICH: BELTS, RINGS`.
  - Galaxy: `CIVILISATIONS 2 · THE KELANI HOLD 61% OF ITS LIGHTS`.
  - Under ice: `MINDS UNDER THE ICE` becomes `THE SALO · BENEATH THE ICE`.
  - Names come from the NameBook, keyed by (world seed, sysId, slot), and can be renamed (LB-101).
- **The ask panel** (bottom centre, not modal):
  - It shows the civ, the TP name, one plain question, 2 or 3 options with true odds in words ("about 1 in 4 such worlds do not survive"), and "Let them decide".
  - It shows `42 YEARS LEFT` and a Show button (FeedFocus). It stays open until answered or the deadline passes.
- **Toasts** (the full list):
  - Firsts: First starfarers, First contact, First civilisation lost, A galaxy united; later First faster than light and First crossing of the void.
  - For a saved civ: each ask; a TP it decided itself (one line); its ending.
  - Nothing else: waves, colonies and later contacts never toast [d].
- **Codex.**
  - Saved: a saved world's row gains the civ line (`the Kelani · among the stars · 34 lights · asking`).
  - Story: the firsts; each TP of a saved civ; **one epitaph per ended civ** (`The Kelani · 2.1 Gyr · 61 lights at their height · faded`) [d done-when].
  - Timeline: firsts only.
  - The idle tour may visit civ events only with the LB-12 setting, and never slows the clock [d].
- **HUD** (`focusLine`): the scale line stays as built.

  | Rung | Focus line |
  |---|---|
  | Cosmic | `1 SEC = 2.8 MILLION YEARS`, with the tally `CIVILISATIONS 4` (hover: `STARFARING 2 · LIGHTS SETTLED 41 · ENDED 1`) |
  | Galaxy | `1 SEC = 100 THOUSAND YEARS · THE KELANI SPREAD` |
  | System | `1 SEC = 1 THOUSAND YEARS · THE KELANI SETTLE THIS STAR` |
  | World | `1 SEC = 1 YEAR · YEAR 41,230 OF THE KELANI` |
  | Ask | `TURNING POINT · THE KELANI · 42 YEARS LEFT` |

- **Globe layers** (`src/surface/civLayers.ts`; pure functions of the civ row, the world's cells and `worldYear`; dim and warm, distinct from real bodies [d]):
  - Farms: night `LightLayer`. Cells are ranked by coast, river and temperate biome, with a keyed hash for ties. Coverage is a logistic over A2.
  - Cities: from WORLDWIDE the top cells brighten, and grey day-side paint covers at most 15% of land.
  - Space: `OrbitLayer`, 3 to 6 dot sprites, then an arc ring when STARFARING.
  - Under ice: a very dim cyan `always` glow under the shell, growing by stage. After the leap, a few surface dots.
  - Ended: lights fade over the ending span; a self-made end leaves dark scar paint.
  - These layers share LB-117's SurfaceState wiring.
- **Map layers** (`src/render/territory.ts`):
  - Tint: one soft dithered disc per settled light (radius 8 units), in the civ's hue from a fixed 8-hue desaturated palette. Alpha is at most 0.2 x share, in the soft RGBA layer under stars, and it fades out below 1 px.
  - Ships: 1 px dim dots placed by `(worldYear - launch) / (arrive - launch)`, at galaxy zoom only, 256 at most.
  - Trade lines: only for the selected civ or the held galaxy.
  - Home: a small ring glyph.
  - Three legend lines: tint, colony ship, home.

## 6. Build plan (one sim build at a time: C3, later C7)

| Patch | Contents | Tests | Pins and re-pin | Size |
|---|---|---|---|---|
| C1 pure model | `src/systems/civ/` (draws, stages, TP table, waves on a given graph, richness, share, stock and trade step, p/c curve, globe coverage); `CIVS` in config; `runKeys` in `civClock.ts` | `civ-model.test`: synthetic 200-light graph, 3 civs, model digest; draws grouping-free; p/c equals LB-29's table; wave local/sweeping shares; TP count 3 to 6 for survivors; `runKeys` equals `runYears` on the probe feature | New model digest only; nothing moves | M |
| C2 calibrate (read-only) | `scripts/civTune.ts`: the pure model replayed on real light graphs and minds times from saves at 33, 45, 60 and 90 min, seeds 1 to 3, 100 salts; prints the section 2.8 targets, the census, lights and p/c | Script asserts the targets and exits 1 on a miss | None; the advisor sets A1 to A31 | S |
| C3 sim | `src/features/civs/`; CivLoop and back-fill origin; post system order 30; heap; hooks (+`hostMoved` in planetSystems); `civWatch`/`civChoice`; asks; SimHost hold (`CivPacer.runHeld`, `PaceEase.snap`, ask ceiling); frame tables; `__lifeborn.civs()`; RULES 12; the minds fixture | `civ-sim.test`: test-only founding (a seeded rung-7 slot on a small region); paced equals unpaced under random `runTo` chunking and holds; resume mid-ask with a pending `civChoice` equals the uninterrupted run and a log replay, hashing bodies plus the civ digest; idle-cost bound. `save-components`; `save-tolerant` (both fixtures empty twice; minds fixture back-fills the same twice); `worker.test`; LONG_GOLDEN | RULES 11 to 12; feature state +`civs`; frame buffers +3; new civ digests; `resume-exact` and `galaxy-a-resume` gain the digest (with a seeded civ, else vacuous). Unchanged, and checked: `DEFAULT_GOLDEN`, LONG body pins, the life digest, `determinism`, `names-events` (no civ before 33 min) | L |
| C3b speed | speedLock equal state, section 4 | Per window, 0 and 6 helpers, noise pair, forced arm | None; W_L and W_K into `CIVS` | S |
| C4 map and pace | CivBook decoder, `PaceWish` resolver into `createPace`, territory, ships, home ring, HUD lines and tally, legend; `docs/frame-order.md` if a value crosses frames | Resolver units, `focus-line`, territory units; trace base twice, then the tree (no civ before 33 min) | Help and legend FNV (`cosmos-opening`), `help-dialog` counts; cosmic pixel pins unchanged | M |
| C5 cards, asks, Codex | CivWatch (firsts, saved, epitaphs), ask panel, card lines, Saved rows, calendar firsts | Toast policy units (firsts once, saved only), ask deadline and answer, Saved line | `messages` and calendar pins for the new firsts, listed | M |
| C6 globe | `civLayers` on LB-117's SurfaceState | Globe crops per stage, surface and under ice | New globe pins; zoom-lod and cosmos-render unchanged | M |
| C7 later | Faster than light (A30), void crossing (A31, if Q6) | civ-sim extensions | Civ digest re-pin, listed | M |

Order: C1, then C2, then C3, then C3b. C4 and C5 can run in parallel (page only). C6 follows LB-117. Every patch runs typecheck, the comment check and the size check.

## 7. Owner questions (recommended answer first)

1. **Spread rhythm.** Recommended: waves then long pauses, so each civ pulses about once a minute at cosmic speed and the map keeps moving through 37 to 55 min. Alternative: one continuous front, which fills a galaxy in 5 to 11 s and then sits still.
2. **The clock on a held civ world.** Recommended: the rung follows the civ's phase (the rise at 100 kyr/s, the farming age at 1 kyr/s, the industrial age and asks at 1 yr/s), so a homeworld's story plays in minutes. Alternative: always 1 yr/s, as decided, where the 10-kyr farming age takes 2.8 h at 1x.
3. **What saving means.** Recommended: saving a world also watches the civilisation that rises on it, so one Save made before minds catches its first asks. Alternative: civilisations are saved on their own once they exist, and their first one or two turning points are usually over by then.
4. **An open ask's pace.** Recommended: at most 1 yr/s whatever the speed ladder, so a 60-year deadline always gives 60 s. Alternative: the ladder multiplies, and at 64x the ask lasts under 1 s.
5. **Under-ice civilisations** (a quarter of minds). Recommended: they can leave home after a slower leap, because they must break the ice first, and more of them stay home. Alternative: they never leave their world.
6. **Crossing the void.** Recommended: a civilisation holding most of its galaxy may send ships to the nearest galaxy at 0.01 c, about 2 game-min per crossing, as a late-game beat (C7). Alternative: civilisations stay in their home galaxy.

## 8. Risks and stale docs

- **Load.** The sim makes more minds late (41 to 54 at 90 min) than LB-9's plan assumed (7 to 15 alive at 60). The count curve absorbs it, but the LB-29 ceilings come from the 5,000-cap tree: C3b refits them on 6,000.
- **Pacing.** A10 and A11 decide whether the map is static or saturated; C2 tunes them on real graphs before C3 freezes a digest.
- **The hold** is new SimHost code. A bug would make outcomes depend on pacing; the paced-equals-unpaced test with holds guards it.
- **Back-fill origin** is derived from a float sum; C3 asserts it against an anchored run.
- **Frame bytes** reach about 150 KB at 2,000 lights; fall back to sending on stamp change.
- **Under-ice minds** rise to a third by 90 min [m], so many INWARD civs will show dim glows rather than tints.
- **An ask slows the whole universe** while the camera may be elsewhere, so the ask panel must appear at once.
- **LB-117** owns the SurfaceState wiring that C6 needs.
- **Stale.**
  - The civ-clock doc's fine tier "1 yr, capped at about 20,000 yr per civ" is replaced by section 2.1.
  - The colonies doc's per-body columns and `civs=1` switch are stale.
  - LB-91 civ-8 (the wave over in a blink) is answered by waves, and civ-10 by C6.
  - CLAUDE.md gets RULES 12 in C3.
