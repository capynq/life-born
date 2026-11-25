> Advisory design (2026-11-25, designer civ9; revision 2 on HEAD 8f5de67) for LB-9.
> - This revision follows the owner's answers of 2026-11-25 (docs/decisions.md) and the rev-civ review.
> - It replaces revision 1 (02adca9): the wave-and-pause rule and the focus-driven rung resolver are gone.
> - No sim was run.
> - Tags: [m] measured, with its source; [e] estimate or arithmetic; [r] a real-world figure from memory, to verify before it reaches the Codex; [d] owner decision; [a] advice from an earlier design (not a decision).
> - Rates and odds are the advisor table's ids (A1 and up). They are starting values for the C2 replay, not owner questions.

# Civilisations (LB-9)

## 0. Verdict

- **Births.** A civ is born on every world that reaches minds, one per continuous habitable run, and by breakaway from a larger civ (no minds event). It climbs four home stages (farms, cities, space, stars), then holds lights at 0.01 c [d].
- **Behaviour comes from stage patterns, not a spread rule** [d].
  - Each civ carries four slow variables: cohesion, prosperity, reach and tension.
  - Their values set the odds of one active pattern at a time. At home: famine, plague, war, uprising, golden age, stagnation, boom then collapse. Among the stars: expansion boom, overreach and retreat, breakaway, civil war, long stagnation, trade boom then shortage collapse, dark age and recovery, golden age.
  - The patterns are the map's rhythm. Each shows as map or globe behaviour plus one present-tense card line, never as a toast or a feed row [d].
- **The player picks years per second** (LB-118, [d]). Holding a world changes nothing.
  - At the default (2.78 Myr/s, today's 1x), the home patterns (years to centuries) pass inside a step. The star patterns (20 Myr to 1 Gyr) take 7 s to 3 min, and they fill 37 to 55 min. Slower picks reveal the home ones.
- **Turning points (TPs).** One of each kind, at most 6: filter, leap, contact, crisis, shortage, brink.
  - **A civ ends only at its third TP or later**, which resolves the "3 to 6" contradiction. Before that, the worst outcome is a dark age.
  - The only exceptions are a world killed before its civ leaves, and a universe that ends (Q1).
- **Every TP resolves at `deadlineYear` with the same salt, watched or not.** Watching (a saved world [d]) only adds an ask row.
  - With a player present, the worker stops at the year a watched ask opens and holds at 1 yr/s until it is answered or past its deadline, then returns to the pick [d].
- **The CivLoop jumps from key to key.**
  - The home stages are year-resolved keys with no per-year ticks.
  - Lights update in the step tier on the LB-29 count curve.
  - Civs update in a civ tier: one update per civ every 32 steps, coarser above 64 live civs.
  - The whole civ pass runs last in `post`.
- **State** is one feature-state key, `civs`. Civs write no body column, so body goldens and `SIM_FINGERPRINT` stay. `RULES_VERSION` goes to 12. Older saves back-fill one civ per minds world at the load year.
- **Budget**: at or under 0.12 ms per step in every window, with the strictest cell re-measured on the 6,000-cap tree.
- **Build**: C1 pure model, C2 replay, C2m map mock for the owner, C3 sim (the only sim build), C3b speed, C4 map, C5 cards and asks, C6 globe, C7 later.

## 1. What the player sees and does

### 1.1 Seconds on screen at the player's pick

LB-118 stops: decades from 1 yr/s to 100 kyr/s, then today's ladder (0.25x to 64x; 1x = 2.78 Myr/s is the default, 16x = 44.5 Myr/s, 32x = 89 Myr/s) [d].

| Beat (id) | World years | 1 yr/s | 1 kyr/s | 100 kyr/s | **Default 2.78 Myr/s** | 16x | 32x |
|---|---|---|---|---|---|---|---|
| One sim step | 92.6 kyr | 26 h | 93 s | 0.9 s | 33 ms | 2 ms | 1 ms |
| Home: famine, war, uprising (A12) | 1 to 30 | 1 to 30 s | ms | | | | |
| Home: golden age, boom then collapse (A12) | 50 to 300 | 1 to 5 min | 0.05 to 0.3 s | | | | |
| An open ask (A18) | 60 | 60 s, held at 1 yr/s with a player | | | | | |
| Farming age (A2) | 10 kyr | 2.8 h | 10 s | 0.1 s | 4 ms | | |
| One hop, 16 units at 50 pc (A5, A6) | 261 kyr [e] | days | 4.4 min | 2.6 s | 94 ms | 6 ms | 3 ms |
| Rise: minds to farms (A1, median) | 7.2 Myr | | 2 h | 72 s | 2.6 s | 0.16 s | 0.08 s |
| Star: expansion boom, civil war (A13) | 20 to 100 Myr | | | 3 to 17 min | 7 to 36 s | 0.4 to 2.2 s | 0.2 to 1.1 s |
| Star: overreach then retreat (A13) | 50 to 230 Myr | | | 8 to 38 min | 18 to 83 s | 1 to 5 s | 0.6 to 2.6 s |
| Star: golden age, trade boom (A13) | 50 to 300 Myr | | | | 18 s to 1.8 min | 1 to 7 s | 0.6 to 3.4 s |
| Star: long stagnation, dark age and recovery (A13) | 100 Myr to 1 Gyr | | | | 36 s to 6 min | 2 to 22 s | 1 to 11 s |
| A civ's life (A24, median) | 3.3 Gyr | | | | 20 min | 74 s | 37 s |

- **At the default** the player sees the star patterns: tint growing, pushing out and pulling back, splitting into two hues, two shades flickering in a civil war, dimming to embers and recovering. Anything under about 10 Myr passes in under 4 s, so the homeworld's history after its rise is one frame and the card jumps from FARMS to AMONG THE STARS.
- **At 100 kyr/s** a single hop and the rise become watchable. **At 1 kyr/s** the farming age and the space age play in seconds. **At 1 yr/s** the home patterns, the filter and the asks play at human pace on the globe.
- At 16x and 32x a civ's whole life takes about 1 min, and the map churns.

### 1.2 What each zoom shows (the rate is the player's alone)

| Zoom | Sees | Does |
|---|---|---|
| Map (the box) | A dim ring on each civ's home light; tint patches on galaxies; HUD `CIVILISATIONS n` | Click firsts and asks; select a galaxy |
| Galaxy | Tint per settled light, growing or shrinking by pattern; dim ship dots; borders between hues; two shades in a civil war; embers in a dark age; trade lines for the selected civ | Select a light: `SETTLED BY THE KELANI` plus the civ's pattern line |
| System | The home system: orbit sprites on moons and belts; ships leaving | Select the homeworld |
| World | The globe: farm and city lights, orbit stations, a glow under the ice; home patterns as blackouts, scars, flicker and brightening; dark ruins after an ending | Save (watch); answer asks; read the civ line |

### 1.3 Minute by minute at the default rate (est.; 37 to 55 min is 67 s at 16x, 34 s at 32x)

| Game-min | What happens | Map | Toasts (all of them) |
|---|---|---|---|
| 33 to 34 [m: first-minds medians 33.0 to 34.1] | Minds; civ founded at the next key; rise about 2.6 s; the home arc (about 12 kyr, with its home patterns) inside one step | Home ring | First minds (exists) |
| 34 | Leap: the home light settles | Tint fades in | First starfarers |
| 34 to 40 | Steady settling (one light per 10 to 18 Myr, A10), then its first star pattern (a boom adds 10 to 20 lights in about 20 s) | One hue grows light to light | none |
| 37 to 45 | 2 to 4 more civs (3 to 5 born by 45 [m LB-7 replay]); each in its own pattern (overreach, golden age, stagnation) | 2 to 3 hues, each changing every 30 to 90 s; a change somewhere every 10 to 30 s | none |
| 40 to 55 | Two fronts meet; a leader passes 50% of a big galaxy's open lights; the first breakaway (a hue splits) | Borders; a split hue; civil-war flicker | First contact; A galaxy united |
| 50 to 60 | First brinks: collapses and dusks; trade boom then shortages | Embers; edge lights go dark | First civilisation lost |
| 60 to 90 | 9 to 15 births per 10 min [m LB-7 sim] plus breakaways; dark ages and recoveries; early civs fade | Hues split, fade and return | Saved-civ asks; Story epitaphs |

### 1.4 Turning points and the ask

- **Every civ runs the same TP code.**
  - A TP opens one year after its trigger (a `TP_OPEN` key).
  - It resolves at `deadlineYear = openedYear + 60` (A18; a `TP_DECIDE` key), with the civ's own draw (traits A26, salt per TP), unless an answer arrived first.
  - Watching only adds an ask row: no heap key, no `seq` and no draw depend on it.
  - A second TP behind an open one resolves at its own deadline. Asks are a list, and the panel shows the oldest.
- **Answer.** `civChoice {civ, tp, option}` is keyed by the year it arrives. It takes effect that year, with draws keyed by that year, so when the player answers matters.
  - "Let them decide" only removes the ask row. The civ then decides at `deadlineYear`, exactly as it would unwatched.
- **No hold without a player** (integrator rule).
  - The page sends `setPace {scale, player}`. `player` is true while the page is visible and no autopilot runs (idle tour, N flight, finale, opening). It defaults to false.
  - The flag stays out of feature state and out of every draw.
  - A hidden tab, the tour or the finale never stop at an ask, and the 1 yr/s ceiling is gated by the same flag.
- **Watching never changes the universe** (integrator rule). C1 pins it: an unanswered watched civ's digest equals the unwatched digest.
  - The digest leaves out `watch`, `asks` and the watched flags, and `lightSeq` has its own counter.
- **The hold (pacing only).** Both host paths go through one `CivPacer.advanceTo(limit)`: the run before each `region.step()`, and the `catchUp` after steps.
  - With `player` set, it calls `runHeld(limit)`. That runs keys up to `min(limit, holdYear() + 1)`, so the opening key runs and the ask opens, then stops.
  - It rechecks `holdYear()` after each key: a running minimum of the next `TP_OPEN` year over watched civs, kept per civ, never a heap scan.
  - If the loop stops short of `Y(n+1)`, the host does not step. It re-syncs the accumulator to the loop's year.
  - While an ask is open the paced rate is `min(speed x ease.scale, 1 yr/s)`: a **ceiling over the ease**, never a retarget, so the page's goal is never lost.
  - When the last ask closes, the ceiling lifts, and the ease restarts from the ceiling toward the unchanged goal, back to the player's pick [d].
  - A bare `region.step()` loop runs straight through, with the same keys in the same order.
- **Catching the first asks.**
  - Save the world before minds. Its card at LIFE ON LAND says so; saving a world watches the civ that rises on it [d].
  - After First minds, the rise lasts 2.6 s at the default. A player who picks 100 kyr/s gets about 72 s to save.
  - Otherwise the first ask is the civ's next TP.

## 2. The civ model

### 2.1 Stages and tiers (by civ state, never by view or rate)

| Stage | Meaning | Patterns | Tier |
|---|---|---|---|
| RISING | Minds to farms (A1) | none | Event keys |
| SETTLED, WORLDWIDE, SPACEFARING | Home: farms, cities, own system (A2 to A4); filter and leap TPs | Home set | **Fine band**: year-resolved keys; globe and variables are closed forms between keys; about 30 to 60 keys per arc |
| STARFARING | Holds lights | Star set | Step tier (its lights); civ tier (variables, pattern odds, settle and abandon counts); event keys (launch, arrive, split batches, TPs) |
| INWARD | Stayed home at the leap | Long-home set (star set without light patterns) | Civ tier on the home light only |
| ENDED | Epitaph | none | none |

- **The fine window** (open question in LB-9) is per arc and per TP. It costs per key (1 to 2 us), never per year.
  - At 2 us per tick, per-year ticks would fit 9 civs x 20,000 years per 10 game-min, under the 9 to 15 arrivals there [m]. So the fine band uses no per-year ticks.
- The home sets run only before the leap (about 12 kyr), so a civ's home patterns stay at about 50 keys or fewer. An INWARD civ switches to Myr-long patterns.

### 2.2 Slow variables (per civ; the civ tier updates them every 32 steps, about 3 Myr)

| Variable | Range | Rises with | Falls with | Drives |
|---|---|---|---|---|
| Cohesion K | 0 to 1 | Time at peace, golden age, a rival on the border | Size (log lights), far lights, tension, war, overreach | Uprising, civil war, breakaway; brink at K 0.05 or less |
| Prosperity P | 0 to 1 | Mean stock of its lights (rich systems), trade, booms | Shortage, war, famine, plague, dark age | Golden age, booms; dark age at P 0.15 or less |
| Reach R | 0 to 4 (settle multiplier) | P x K, booms, the drive trait | Stagnation, dark age, retreat (R below 0 abandons) | Settle rate; overreach when lights exceed 40 x K |
| Tension T | 0 to 1 | Shortage, core-versus-edge gaps, rival borders, overreach | Wars and uprisings (release), golden age | War, uprising, civil war, breakaway |
| Cover C (home only) | 0 to 1 | Farming, cities, booms | Famine, plague, war, collapse | The globe's lit share; the next home stage at its threshold |

- **Pattern draws.** At each civ-tier update (home: at each key), every pattern the stage allows has a hazard `rate(stage) x f(K, P, R, T)` (A12, A13). One keyed draw `civDraw(seed, civ, year, salt)` picks whether one starts and which.
- **One pattern at a time.** Its length is drawn at its start. A boom can end early when a variable crosses its threshold, which is how a boom collapses.

### 2.3 Stage x pattern (the map's rhythm)

| Stage | Pattern | Trigger (odds rise with) | Effect | Length (world yr) | Map / globe | Card line (present tense) | Can end the civ? |
|---|---|---|---|---|---|---|---|
| Home | Famine | Low P, fast growth | C -5 to 15%, T up | 3 to 20 | Patches of lights go out, then return | A FAMINE GRIPS THE KELANI | no |
| Home | Plague | High C (cities), WORLDWIDE | C -10 to 30%, K down | 5 to 50 | Lights thin everywhere, slowly return | PLAGUE SPREADS | no |
| Home | War | High T | C down, T released, K reset | 5 to 30 | Dark scars between lit regions | THE KELANI ARE AT WAR | no |
| Home | Uprising | Low K, high T | A new order: K reset, T down | 1 to 10 | One region flickers | AN UPRISING | no |
| Home | Golden age | High P and K | Growth x2, leap wait x0.7 | 50 to 300 | Lights brighten, new cities | A GOLDEN AGE | no |
| Home | Stagnation | High K, low T | Growth x0.2; the next stage waits | 100 to 2,000 | Unchanging, slightly dim | LITTLE CHANGES | no |
| Home | Boom then collapse | High P | Growth x3, then C -30 to 60%; past the threshold, back a stage | 50 to 200, then 10 to 50 | Lights race out, then wide blackouts | A BOOM / THE BOOM HAS BROKEN | no (before the leap, a fall at worst) |
| Stars | Expansion boom | High P and K, open targets in reach | R x4 | 20 to 100 M | Tint races light to light; streams of ship dots | THE KELANI ARE SPREADING | no |
| Stars | Overreach and retreat | A boom while lights exceed 40 x K | K drains while R stays high; then R below 0: farthest lights abandoned | 30 to 150 M, then 20 to 80 M | Tint pushes out, then shrinks back to a core | ... HAVE OVERREACHED / ... ARE PULLING BACK | opens the brink if K hits 0.05 |
| Stars | Breakaway | Low K, high T, a cluster of 10 or more lights beyond the median distance from the capital | The cluster becomes a new civ: a new hue, parent id kept, TPs 1 and 2 inherited | Split 1 to 5 M (batches of 8 lights per step) | A hue splits in two; a border appears | A COLONY BREAKS AWAY | no; a parent left with 2 lights or fewer reaches the brink |
| Stars | Civil war | High T, mid K, 6 or more lights | Lights flip between two factions; trade cut; P down. Ends reunited (0.6: K reset 0.6) or as a breakaway (0.4) | 10 to 100 M | Two shades of the hue flicker; trade lines drop | CIVIL WAR AMONG THE KELANI | opens the brink |
| Stars | Long stagnation | High K, low T, low R, old | R near 0; tint steady | 100 M to 1 G | Nothing moves; tint a little dimmer | THE KELANI HAVE GONE QUIET | no (raises fading odds) |
| Stars | Trade boom then shortage | High P, many links | Flow x2 and P up while stocks drain; then shortages (0.5) or a soft landing | 30 to 150 M, then 10 to 50 M | Trade lines thicken and brighten, then flicker; edge lights dim | TRADE IS BOOMING / SHORTAGES SPREAD | opens the shortage TP; can open the brink |
| Stars | Dark age and recovery | P 0.15 or less, or after a collapse, war or retreat | R 0, edge shares fall, some lights lost; then slow regrowth with K rebuilt | 50 to 300 M, then 100 to 500 M | Tint dims to embers, then regrows | A DARK AGE / THE KELANI RECOVER | opens the brink if P stays at 0.05 or less for 20 Myr |
| Stars | Golden age | High P and K, low T | P and K up; holds a large size; trade bright | 50 to 300 M | Brightest tint, bright trade lines | A GOLDEN AGE FOR THE KELANI | no |
| Long home (INWARD) | Golden age, long stagnation, dark age and recovery, uprising (1 to 10 M) | As above, on the home light | As above, on cover C and the home light | As above | Globe brightness and blackouts; one tinted light | As above | Only through the brink |

- Each civ spends about half its time in a star pattern [e]. That gives a visible change per civ every 30 to 90 s at the default, and every 2 to 6 s at 16x.
- The home set exists for slow picks and the globe. The star set carries the 37 to 55 min window.

### 2.4 Turning points (one of each kind, so 6 at most)

| TP | Opens | Options (unwatched weight) | Effect |
|---|---|---|---|
| 1 Filter | 60 to 200 yr into the industrial age (A3) | Restraint (0.35 + 0.5 caution) · Race | Race: leap wait x0.5. A failure (0.08 / 0.25) is **the Fall**: a home dark age back to farms (2 to 5 kyr), never an ending |
| 2 Leap | End of the leap wait (A4; x5 under ice [d]) | To the stars (0.3 + 0.6 drive; x0.5 under ice) · Stay home | STARFARING (the home light settles) / INWARD |
| 3 Contact | First meeting with another civ (not its own parent or breakaway) | Trade (0.65) · Border (0.25) · Union (0.10, only at a size ratio of 3 or more) | Cross-border links / no settling toward them / the smaller ends (by another civ) |
| 4 Crisis | The capital or a light holding 20% or more of the share is lost; the home's habitable end is 100 Myr or less ahead; galaxy merger with another civ | Shelter (0.5) · Flee (0.5) | Threatened lights keep half their share / abandon them and boom toward rich lights; INWARD + Flee = its leap |
| 5 Shortage | 25% or more of its lights short for 20 Myr | Trade harder · Seek rich systems · Take | Flow x2 / boom weighted rich^3 / border conflict x10 (A17) |
| 6 Brink | K or P at its floor for 20 Myr; the dusk age (A24); 2 lights or fewer left; an INWARD world lost without warning | By cause: Endure · Ascend · Scatter · Fall · Flee | Endure: a dark age, survives; the next brink condition ends it with no TP. Ascend: ends, self-made. Scatter: splits into breakaways, parent ends. Fall: ends with the cause. Flee (home lost): a forced leap |

- **The end rule.** A civ ends only through the outcome of a TP that is its third or later (Union at TP 3, or Brink), or after an Endure. A breakaway counts its parent's TPs 1 and 2.
- So an ended civ has seen 3 to 6 TPs [d], with two exceptions:
  - its world dies before the leap (est. about 1 in 100, mostly a 500 km impact or stripping during the 7 Myr rise);
  - the universe halts (freeze, crunch, rip): every live civ ends at the halting step.
- A live civ at the end of a session may have only 2 (filter and leap).

### 2.5 Lights, settling and territory

- **Eligible light**: a live `Kind.Star` whose planetSystems record keeps a planet (`mask`) [m LB-29: 893 to 948 open lights at 30 min, 1,547 to 1,839 at 60, 1,806 to 2,038 at 120]. It must be in the civ's galaxy record (`liveKeyOf`) and unowned. A light is a system standing for about 10^8 stars [d].
- **Keyed by `sysId`**, which survives the star-to-remnant spread. The host id and cached index are refreshed by a new `hostMoved` event from `noteStarDeath` and `noteStarStarMerger`.
  - A white-dwarf host keeps the light at share x0.3 and richness x0.5.
  - A neutron-star or black-hole host loses it; neighbours within one hop lose share x0.8 (A27).
- **Richness** is computed at the settle event (A11): belts, giants with rings, icy moons, `bornZ`, star mass. Colonies favour rich systems [d].
- **Settling** replaces revision 1's waves.
  - The civ tier turns R into a count: `due = 0.05 x R x (1 + min(lights, 8) / 8) per Myr x dt + carry` (A10).
  - It schedules `due` LAUNCH keys at keyed years in the next interval. Each one picks a keyed settled light and scans its reach (A8) for the best target, weighted rich^1.5 x exp(-d / 16) (A9).
  - The ship flies at 0.01 c (A5, A6) and settles after 1 kyr (A7); then share grows (logistic, e-fold 2 Myr, A9b).
  - When R is below 0, the farthest lights from the capital are abandoned at the same rate.
- **Ships**: `[civ, fromSys, toSys, launchYear, arriveYear]`. A foreign-owned target on arrival means contact, not a fight.
- **Breakaway split**: relabel at most 8 lights per step and rebuild their K-nearest links, so each step stays under the LB-29 0.3 ms rule. The new civ's capital is the cluster's richest light.
- **Leader**: the civ with the most lights in a galaxy record [d the leader holds most].

### 2.5b Probes (owner, after C2: stranded civs still reach out)

- **Influence, not territory.** A probe marks a light in its maker's hue (a thin dim outline on the map); it never settles, never adds share and never bridges reach. A stranded civ stays one light.
- **Voyager-like**: any civ at its space-age home stage, inward ones included, sends 3 one-shot probes to its 3 nearest lights. Marks only.
- **Self-replicating**: from the starfaring leap. Each arrival sends 2 children to the nearest unvisited lights. Starting caps [a]: each child fails 1 in 5, 5 generations, 30 marks and 8 in flight per maker (about 26 marks expected).
- **Contact** [d, owner may veto]: a replicator reaching another civ's light opens the contact turning point.
- **After the maker ends**, probes in flight finish; the marks fade.
- **Speed** [C2 measures the gaps]: the first mark 3 to 6 game-min after launch at the p50 stranded gap and within 12 at p90, between 0.001 and 0.1 c; if it needs more, launch earlier instead.
- **Cost**: arrivals are scheduled keys in `runKeys` with keyed draws; no per-step scan.

### 2.6 Economy and contact

| Item | Rule (A14 to A17) |
|---|---|
| Stock | `stock += (rich x c - 0.8 c) x dMyr`, capped at 50 Myr of use; `short` below 2 Myr of use |
| Links | K 4 nearest same-civ (or trade partner's border) lights within reach, rebuilt only at settle, loss and split events |
| Trade | `flow = 0.25 x (stock_i - stock_j)` per link update; link e updates on step `e mod c`; trade boom x2 |
| Conflict | Per border-link update where one side is short, one border light flips with chance 0.002 (x10 after Take) |
| Contact | A foreign target on arrival; a new light with a foreign light within reach; a galaxy merger (`successor`). A newcomer born inside a leader's lights starts in contact at its leap (the zoo case [r]) |

### 2.7 Endings [d four kinds]

| Ending | Through | Epitaph line |
|---|---|---|
| Self-made | Brink: Ascend; Fall after civil war, collapse or Take | THEY ENDED THEMSELVES · THEY LEFT |
| Cosmic | Brink: Fall after losing every light to dying hosts, or an INWARD world lost; exceptions: a world lost before the leap, the universe halted | THEIR STAR ... · THE UNIVERSE ENDED |
| By another civ | Contact: Union (the smaller); Brink: Fall after conflict | JOINED THE ... · OVERRUN BY THE ... |
| Fading out | Brink (dusk): Endure (a 200 to 500 Myr fade) or Scatter | THEY FADED |

### 2.8 Census (est.; C2 measures it)

| | 45 min | 60 min | 90 min |
|---|---|---|---|
| Born from minds | 3 to 5 [m replay] | 9 to 15 [m sim 15/12/9] | 41 to 54 [m sim] |
| Born by breakaway | 0 to 1 | 1 to 3 | 10 to 25 |
| Ended (brink, union) | 0 | 1 to 3 | 25 to 40 |
| **Alive** | 3 to 5 | 8 to 14 | 25 to 45 |
| Settled lights | 20 to 200 | 200 to 800 | 1,000 to 2,000 |

**Count bound.** Each breakaway takes 10 or more lights when it forms, so live breakaways stay near lights / 10 (about 200 or fewer). Above 64 live civs the civ-tier stride grows: `32 x ceil(live / 64)` steps. It is a coarser update, never a wait [d]; the count of 64 is [a].

### 2.9 Advisor table (starting values)

| Id | Quantity | Start | Why |
|---|---|---|---|
| A1 | Rise: minds to farms | 3 Myr + Exp(6 Myr), median 7.2 | Hominins about 7 Myr to farming [r] |
| A2 | Farming age | 6 kyr + Exp(4 kyr) | Neolithic to industry about 10 kyr [r] |
| A3 | Industrial age; filter opens | 150 to 300 yr; filter 60 to 200 yr in | 1760 to 1957 [r] |
| A4 | Leap wait | 300 yr + Exp(2 kyr); x5 under ice [d slower] | A 0.01 c drive within centuries |
| A5 | Ship speed | 0.01 c | [d] |
| A6 | Parsecs per map unit | 50 | [d] 30 to 70 |
| A7 | Settle delay | 1 kyr | [a swarm audit] |
| A8 | Reach | 40 units (2 kpc) | 2.5 x the median spacing [m swarm audit] |
| A9 | Target weight; share growth | rich^1.5 x exp(-d / 16); logistic, e-fold 2 Myr | Rich systems first [d]; a 10^8-star region filled from inside |
| A10 | Settle rate | 0.05 x R x (1 + min(lights, 8) / 8) per Myr | One light per 10 to 18 Myr at baseline, 10 to 20 per 50-Myr boom; leader at 50% by 45 to 60 min |
| A11 | Richness | (1 + 0.5 belts + 0.3 giants + 0.2 icy moons) x clamp(Z/Zsun, 0.3, 2) x (1.2 above 1 Msun) | [d list] |
| A12 | Home pattern rates per kyr; lengths as in 2.3 | famine 0.5(1-P), plague 0.3C, war 1T, uprising 1(1-K)T, golden 0.3PK, stagnation 0.2K(1-T), boom 0.2P | About 15 to 30 patterns per home arc |
| A13 | Star pattern rates per Gyr; lengths as in 2.3 | boom 4PK, golden 2PK(1-T), trade boom 2P(links/lights), civil war 2T(1-K/2), breakaway 3(1-K)T, stagnation 1.5K(1-T), dark age on P 0.15 or less | A change per civ every 30 to 90 s at the default |
| A14 | Production, use, storage, shortage | rich x c; 0.8 c per Myr; 50 Myr; under 2 Myr | Poor regions run short |
| A15 | Trade | K 4, flow 0.25 x gap, cadence from the curve | [m LB-29] |
| A16 | Shortage TP | 25% of lights for 20 Myr | Rare |
| A17 | Conflict | 0.002 per border update when short; x10 after Take | Mostly peaceful [d] |
| A18 | Ask deadline | 60 world-years | 60 s at 1 yr/s [a clock design] |
| A19 | Filter failure (the Fall) | Restraint 0.08, Race 0.25 | A Great Filter that knocks back, not out |
| A20 | Leap | Go 0.3 + 0.6 drive; x0.5 under ice | About 60% go [e] |
| A21 | Contact | Trade 0.65, border 0.25, union 0.10 | Mostly peaceful [d] |
| A22 | Crisis triggers | 20% share or the capital; 100 Myr warning; merger | Real sim events |
| A23 | Variable drifts | K: +0.1 per 100 Myr toward 0.8, -0.05 x log2(lights / 8); T: +shortShare, -0.2 per 100 Myr; P: mean stock / cap | C2 fits them |
| A24 | Fading (dusk brink) | Weibull scale 4 Gyr, shape 2 (median 3.3 Gyr) | L is unknown [r Drake]; early civs end in the late game |
| A25 | Brink weights | Dusk: endure 0.5, ascend 0.2, scatter 0.3; collapse: endure 0.5, fall 0.4, scatter 0.1 | Transcension [r Smart 2012] |
| A26 | Traits | drive, caution ~ U(0, 1) keyed at founding; a breakaway draws its own | Characters |
| A27 | Remnant hosts | White dwarf: share x0.3, richness x0.5; neutron star or black hole: lost; neighbours x0.8 | [d own system; regional rate] |
| A28 | Breakaway | 10 or more lights, beyond the median distance; 8 lights per step | Bounds civ count and split cost |
| A29 | Civ-tier stride | 32 steps; x ceil(live / 64) | Per-civ cost bound |
| A30 | Faster than light (C7) | 3% at leap or dusk; theft at contact 20%; hops x100 | [d rare] |
| A31 | Load weights | W_L, W_K refit in C3 (LB-29 typed 7, 1.5) | [m LB-29] |

**C2 targets** (seeds 1 to 3, 100 salts):
- First starfarers by 34 to 38 min; first contact at 40 to 55; a galaxy united at 45 to 60; first civ lost at 45 to 65.
- Alive 8 to 14 at 60 min and 25 to 45 at 90.
- Every ended civ has 3 to 6 TPs, except the two exceptions.
- A visible pattern change somewhere every 10 to 30 s through 37 to 55 min at the default.

## 3. Sim integration

### 3.1 The feature

- **Files.**
  - `src/features/civs/`, depending on `planetSystems`, `life` and `galaxyRecords`: `index`, `loop`, `heap`, `found` (minds hook, back-fill), `lights` (step tier), `civTier` (variables, patterns, settle and abandon counts), `split`, `turns` (TPs and asks), `hooks`, `frame`, `digest`. Each stays under 300 lines.
  - The pure model lives in `src/systems/civ/` (C1). The page imports its globe curves.
- **One `post` system at order 100**, after every other post system (today's highest is 70). It runs the step tier over lights first, accumulating per-civ sums, then the civ updates due this step.
- **Hooks.**
  - `lifeRose` to rung 7 queues FOUND at the step-landing year plus 1.
  - `lifeFell` on a home slot means home lost.
  - New event `hostMoved {sysId, from, to}`: one emit each in `noteStarDeath` and `noteStarStarMerger`. names-events checks only bodies and the feed, so this is safe.
  - Galaxy merges are read from `successor`.
  - At the halting step, every live civ ends (cause: the universe ended).
- **Events out**: `civFounded`, `civStage`, `civPattern`, `civTurn`, `civAsk`, `civContact`, `civSplit`, `civEnded`. They go to the dev log and CivWatch only, never the feed [d].

### 3.2 State, save, rules

| Part of `featureState.civs` | Shape |
|---|---|
| `origin`, `civYear`, `nextCivId`, `seq` (heap), `lightSeq` (own counter) | numbers |
| `lights` | Packed typed columns: `sys`, `host`, `idx` Int32; `civ` Uint16; `share`, `stock`, `rich`, `since` Float64; `seqKey` Uint32; `flags` Uint8 (short, faction, capital); `links` Int32 x4 |
| `heap` | Float64Array rows `[year, seq, kind, civ, a, b]` |
| `civs` | id, parent, home {sysId, slot or -1, run}, galaxy key, stage and year, K P R T C, pattern and its start and end, traits, TP mask and outcomes, `tpOpenAt`, carry, counters |
| `ended` | Epitaphs |
| `watch`, `asks` | World keys from `civWatch`; ask rows. Left out of the digest |

- **Rules.** `RULES_VERSION` goes 11 to 12; `migrations[11]` is the identity [m fits format.ts and migrate.ts]. `save-components` adds `civs`; no component or body column changes. Save cost is about +1.2 ms per 1,000 lights per save [m LB-29].
- **Back-fill.** When `bangEpoch` says the epoch is cosmos and `civs` is missing or unanchored:
  - set `origin = steps - round(epochElapsed / dt)`; this is exact [m rev-civ: drift 2.4e-5 steps after 2e6];
  - assert `|epochElapsed / dt - round| < 1e-3`, and cross-check against the bang's step in `commandLog` while it is still held;
  - found one civ per minds slot at the load year, at RISING. `LifeSlot` has no time of minds [d old saves: no polish].
- **Fixtures.**
  - The two existing fixtures have no minds: they load to an empty state, the same twice, and are never regenerated.
  - C3 gives `scripts/make-save-fixture.ts` `--seed` and `--seconds` (defaults unchanged: seed 2, 600 s). It then adds `save-<base>.minds.v8.gz` at about 2,200 s on a seed with minds, made by the tree before C3.

### 3.3 The CivLoop

- **Installed in `init`**; `anchor` is called by `startEpoch`. `runTo(to)` jumps and never walks years (`runYears` walks 92,593 per step). The new `runKeys` in `src/engine/civClock.ts`:

  ```
  while civYear < to:
    next = min(heap.head.year, region.nextCommandYear(), to)
    if next > civYear: civYear = next; continue
    region.applyCommandsAt(civYear); run heap keys at civYear in seq order; civYear += 1
  ```

- `holdYear()` and `runHeld(limit)` exist for SimHost only (1.4). `keyed(type)` is true for `civWatch` and `civChoice`.
- **Order at one year**: the physics step landing there (its post runs the civ pass last), then year-keyed commands, then heap keys.

### 3.4 Determinism

- **Draws** are `civDraw(seed, civId or sysId, year, salt)`, with one salt per purpose. Nothing uses `region.rng` or `Math.random`.
- **Ordering.**
  - Heap ties go by `seq`.
  - The light stagger is `(step + seqKey) % p`, from `lightSeq`, which watching never touches.
  - Civ ids are given in key order, with same-year ties by (birth kind: minds before breakaway, sysId, slot; a breakaway uses slot -1 and its capital's sysId).
- **p and c** come from counts [m LB-29 curve], and the civ stride from the live count.
- Rules read sim galaxy records only, never the page tracker or the pace.

### 3.5 Commands and messages

| Message | Payload | Effect |
|---|---|---|
| `civWatch` (command, year-keyed) | `{sysId, slot, on}` | Watches the civ born on that world, now or later. The page sends it on planet save and unsave [d] |
| `civChoice` (command, year-keyed) | `{civ, tp, option}` (-1 means let them decide) | Decides at its year; -1 only removes the ask row |
| `setPace` (worker message) | `{scale, player}` | `player` gates the hold and the ceiling. It defaults to false and never enters sim state |

### 3.6 Frame tables (cached by stamp)

| Field | Content | Bytes [e] |
|---|---|---|
| `civRows` | 19 Float64 per live civ: id, parent, home host, slot, capital sysId, galaxy key, stage, stage year, born, lights, peak, TP mask, flags, pattern, pattern start, K, P, cover start, cover target | 152 B each; 250 live = 38 KB |
| `civEpitaphs` | id, home, born, end, cause, peak | Sent only when they change |
| `civAsks` | civ, tp, kind, opened, deadline | 10 rows or fewer |
| `civLights` | sysId, host, civ, share, stock, since, flags, links (2 x 2 row indices) | 64 B each; 2,000 = 128 KB worst |
| `civShips` | civ, from, to, launch, arrive (256 soonest) | 10 KB |

The tables are copied per frame (about 10 to 20 us typical). Past 0.02 ms per step at 64x, they are sent only on a stamp change. Frame buffers go up by 5 (`worker.test`).

## 4. Budgets

Cells are from LB-29 on the 5,000-cap tree:
- 0 helpers: 0.22 to 0.27 / 0.40 to 0.48 / 0.48 to 0.50 ms at min 30 / 60 / 120.
- 6 helpers: 0.120 to 0.143 / 0.18 to 0.22 / 0.203 to 0.207 ms.
- The 6,000-cap tree runs at 0.90 to 0.94x, so the strictest cell is now about 0.11 ms [e]; C3b re-measures it.

| Item | Cost | Bound |
|---|---|---|
| Idle | Under 1 us per step: a heap peek, empty `pending`, an early return [e]; the stub measured 0.04 to 0.09 us [m LB-29] | 0.02 ms |
| Lights (step tier) | 0.04 to 0.07 us typed, 0.12 us ceiling per light update; links 0.011 to 0.03 us [m LB-29] | The curve: U = 0.08 ms |
| **Per civ** (civ tier) | About 1 us per update (variables, one `exp`, pattern draw) [e], one update per 32 steps per civ: about 0.03 us per civ per step | 64 civs or fewer per 32 steps (A29): 0.002 ms or less |
| Settle and abandon events | 1 to 2 us, plus a target scan up to 10 us per launch; up to about 1 per step in a late boom, 0.1 to 0.3 on average [e] | 0.01 ms peak, 0.003 average |
| Home fine band | About 50 keys or fewer per civ arc, 1 to 2 us each | Negligible |
| Splits | Relabel plus link rebuild 5 to 10 us per light; 8 lights per step | 0.08 ms in a split step, under the 0.3 ms per-step rule; negligible per window |
| Frame tables | 0.01 to 0.02 ms per frame, 0.3 frames per step at 64x | 0.02 ms |
| Save | +1.2 ms per 1,000 lights per save | Not per step |

- **By window** [e]:
  - 30 to 45 min (5 civs or fewer, 200 lights or fewer): about 0.02 ms, or 1% / 1.6%.
  - 60 min (8 to 14 civs, 800 lights or fewer): about 0.06 to 0.08 ms, 2% / 4%.
  - 90 min (25 to 45 civs, 1,000 to 2,000 lights, p/c 1/6 to 3/4 typed): about 0.1 to 0.12 ms, 2.5% / 6%.
  - That holds with about 2x margin late. LB-29 saw 2 to 4x slow chunks in its stub; the ceiling keeps them in view.
- **Measure.** Civs write no body column, so equal-state `speedLock` is valid. C3b runs windows at 30, 60, 90 and 120 min, at 0 and 6 helpers, with a noise pair.
  - It adds a forced-load arm whose state the script injects (every minds world founded at the mark, every civ booming). Never a `CIVS` flag or URL param.

## 5. Page

- **Cards** (true facts, no history rows [d]).
  - Homeworld: `THE KELANI · AMONG THE STARS · 34 LIGHTS` (or FARMS AND VILLAGES / CITIES COVER THE WORLD / IN SPACE / STAYED HOME), then the pattern line, for example `THE KELANI ARE PULLING BACK`. More shows `CIVILISATION FOR 1.2 GYR · TURNING POINTS 3`; after the end, `THE KELANI ENDED 300 MYR AGO · THEY FADED`.
  - Star (settled light): `SETTLED BY THE KELANI · 40%`, the civ's pattern line, `TRADES WITH 3 LIGHTS`, `SHORT OF METALS`, `RICH: BELTS, RINGS`.
  - Galaxy: `CIVILISATIONS 3 · THE KELANI HOLD 61% OF ITS LIGHTS`.
  - Breakaway: `BROKE AWAY FROM THE KELANI`. Under ice: `THE SALO · BENEATH THE ICE`.
  - Names come from the NameBook and can be renamed (LB-101).
- **The ask panel** (bottom centre, not modal): civ, TP, one question, 2 or 3 options with true odds in words, "Let them decide", `42 YEARS LEFT`, Show (FeedFocus). It lists every open ask, oldest first.
- **Toasts** (all of them):
  - Firsts: First starfarers, First contact, A galaxy united, First civilisation lost (later: First faster than light, First crossing of the void).
  - For a saved civ: each ask; a TP it decided itself; its ending.
  - Patterns, breakaways and settling never toast [d].
- **Codex.**
  - Saved rows gain the civ line.
  - Story: firsts, saved civs' TPs, one epitaph per ended civ [d done-when].
  - Timeline: firsts only.
  - The idle tour visits civs only with LB-12's setting.
- **HUD.** The rate line is LB-118's (`1 SEC = 2.8 MILLION YEARS`).
  - A held subject of a civ adds its pattern line: `· THE KELANI ARE SPREADING`.
  - During an ask: `TURNING POINT · THE KELANI · 42 YEARS LEFT`.
  - The tally `CIVILISATIONS n`; hover shows starfaring, lights settled and ended.
- **Map** (`src/render/territory.ts`; dim, desaturated 8-hue palette, alpha 0.2 x share or less, in the soft layer under stars [d dim]):
  - Tint discs (radius 8 units); a civil war's two shades alternate slowly.
  - Embers (alpha x0.4) in a dark age; trade lines that thicken in a trade boom and for the selected civ.
  - Ship dots (256 or fewer); the home ring.
  - Legend: tint, ship, home.
- **Globe** (`src/surface/civLayers.ts`, on LB-117's SurfaceState; pure functions of `civRows` and `worldYear`):
  - Farms and city night lights, at coverage C, ranked by coast, river and biome.
  - Day-side city paint (15% of land or less); orbit sprites, then an arc ring.
  - A dim cyan glow under ice.
  - Home patterns: blackouts, scars, flicker, brightening. After an ending: ruins.
- **Size rule.** `main.ts` (475), `cameraControl.ts` (496) and `closeUp.ts` (488) are near the limit, so every hook goes through new modules. `__lifeborn.civs()` goes in a new `src/dev/civHooks.ts` (`hooks.ts` is 485).

## 6. Build plan (one sim build at a time: C3, later C7)

| Patch | Contents | Tests | Pins and re-pin | Size |
|---|---|---|---|---|
| C1 pure | `src/systems/civ/`: variables, pattern table and hazards, TPs and the end rule, settle, abandon and split on a given graph, richness, share, stock and trade, p/c curve (weights passed in), globe coverage; `CIVS` in config; `runKeys` | `civ-model.test`: synthetic graph, model digest (no watch or asks); unanswered watched equals unwatched; grouping-free draws; p/c equals LB-29's table given LB-29's weights; every ended civ has 3 or more TPs except the two exceptions; `runKeys` equals `runYears` on the probe | New model digest only | M |
| C2 replay | `scripts/civTune.ts`: the model on real light graphs and minds times from saves at 33, 45, 60 and 90 min, seeds 1 to 3, 100 salts; checks the 2.9 targets; writes a per-light event file (settle, abandon, owner, pattern) for C2m | Exits 1 on a missed target | None; the advisor sets A1 to A29 | M |
| **C2m map mock** | Page only, throwaway: `lab=civmock` loads a bun save at 33 min and C2's event file and draws tint and home rings by body id (lights the browser has lost are skipped); `scripts/shoot` captures 33 to 60 game-min at the default, 16x and 32x picks | Visual only | None; shown to the owner **before C3**; removed in C4 | S |
| C3 sim | `src/features/civs/`, CivLoop, back-fill, the post pass at order 100, heap, hooks with `hostMoved`, commands, asks, `setPace {scale, player}`, `CivPacer.advanceTo` / `runHeld`, the ceiling over the ease, frame tables, `civHooks.ts`, RULES 12, fixture params and the minds fixture. W_L and W_K are refit by lockstep **before** any digest is pinned | `civ-sim.test` (test-only founding): paced equals unpaced under random chunking with holds, both host paths; resume mid-ask with a pending `civChoice` equals the uninterrupted run and a log replay (bodies plus the civ digest); split bound. `save-components`, `save-tolerant` (empty twice; minds fixture back-fills the same twice), `worker.test`, LONG_GOLDEN | RULES 11 to 12, feature state +`civs`, frame buffers +5, new civ digests; `resume-exact` and `galaxy-a-resume` gain the digest. Unchanged, and checked: `DEFAULT_GOLDEN`, LONG body pins, life digest, `determinism`, `names-events` | L |
| C3b speed | Equal-state `speedLock` acceptance (section 4), the strictest cell re-measured | Per window | None, unless a second weight refit moves p/c past c 4 (about 940 lights): then the civ digests, listed | S |
| C4 map | CivBook decoder, territory, embers, civil-war shades, ships, trade lines, home ring, HUD phrase and tally, legend; removes C2m | Territory and HUD units; trace base twice, then the tree | Help and legend FNV, `help-dialog` counts | M |
| C5 cards, asks, Codex | CivWatch, ask panel, `player` flag (with LB-118), card and pattern lines, Saved rows, calendar firsts | Toast policy, ask list and deadline, `civWatch` on save | `messages` and calendar pins, listed | M |
| C6 globe | `civLayers` with home patterns | Globe crops per stage and pattern | New globe pins | M |
| C7 later | Faster than light (A30); void crossing (deferred [d]) | civ-sim extensions | Civ digest re-pin | M |

Order: C1, C2, C2m (owner look), C3, C3b, then C4 and C5 (after LB-118), then C6 (after LB-117). Every patch runs typecheck, the comment check and the size check.

## 7. Owner question

1. **The two exceptions to "3 to 6 turning points".** A world destroyed before its civ leaves (est. about 1 in 100 civs) and a universe that ends (freeze, crunch, rip) end a civ with fewer than three.
   - Recommended: accept both, since physics ends them and every other ending goes through a third turning point.
   - Alternative: always open a last turning point (one with no real escape) to keep the count.

## 8. Risks and stale docs

- **Census.** The census and the pattern rates are estimates; C2 must hit the 2.9 targets before C3 freezes a digest. C2m shows the owner the rhythm before any sim code.
- **Breakaways** raise the civ count. A28 and A29 bound the count and the per-step cost; C3b's forced arm checks the split steps.
- **The hold and the ceiling** are new SimHost code. The paced-equals-unpaced test covers both host paths.
- **Old saves.** Back-fill gives every minds world a fresh RISING civ at the load year.
- **Frame bytes** reach about 180 KB at 2,000 lights and 250 civs; fall back to sending on a stamp change.
- **Dependencies.** LB-118 (the rate control, the `player` flag) and LB-117 (SurfaceState) gate C5 and C6.
- **Stale.**
  - Revision 1's sections 1.5 and 2.3 (waves) and its Q2 to Q6.
  - The civ-clock doc's rungs and focus rule (superseded [d]) and its "1 yr fine tier, about 20,000 yr per civ".
  - The colonies doc's per-body columns and `civs=1`.
  - LB-91 civ-8 is answered by patterns; civ-10 by C6.
  - CLAUDE.md gets RULES 12 in C3.
