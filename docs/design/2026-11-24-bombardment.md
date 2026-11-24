> Advisory design (2026-11-24, designer lb65, read-only, HEAD 875131f) for LB-65. Real-astronomy figures are from memory, tagged [r] and to be verified before they reach the codex. Measured numbers come from one headless run, seed 1, 600 sim-s, and are tagged [m].

# Bombardment and planet change

## 0. Summary

- **One pure schedule.** Each rocky or icy planet is hit by ocean-boiling impacts (impactor 100 km and up, "tier 3") and sterilising impacts (500 km and up, "tier 4") at a rate set by its own age: heavy for the first billion years, then a floor. Every draw is `hash32(seed, sysId, bin, ...)`, so the schedule needs no history list and no Rng stream.
- **Nothing is spawned.** No comet bodies. The sim keeps four optional numbers on the existing `SystemRecord`, so the body cap and the body-state goldens are not touched.
- **Impacts change worlds.** Water delivery, ocean stripping and atmosphere loss flip two bits per planet slot. The classifier reads the bits, so a desert in the zone can become a temperate world, and an ocean world can be stripped.
- **Life reads it through one call.** `noteImpact(region, hit)` (the style of `noteStarDeath`) hands LB-7 each tier 3 or 4 hit. The page shows the result from three new frame columns and computes nothing.
- **Pins.** Expected body-golden moves: none. Moves: `RULES_VERSION` 8 to 9 (and its pin), the frame-buffer list in `tests/worker.test.ts`. Zero re-pins of sim goldens is the target; any golden that moves is a bug in the patch.

## 1. Impact rate per system

Clock: 1 game-s is 2.78 Myr; 1 game-hour is 10 Gyr. Time is cut into bins of 1 game-s, about the length of a real comet shower (2 to 3 Myr [r]).

For a target planet p (rocky or icy; giants and sub-Neptunes are not targets) the expected number of tier 3 or bigger hits per bin is

`mu_p = F3 * w_p * ( 1 + A * exp(-a_p / TAU) )`

- `a_p` = (bin time) - `bornAt` - `formsAt(p)`: the planet's own age, so each world's bombardment starts when it forms. A negative `a_p` means no hit.
- `w_p` = clamp(sqrt(1 AU / orbit), 0.5, 2): the star's gravity focuses impactors on inner orbits, scaling with 1/a.
- Planet size does not enter the rate. A bigger planet is a bigger target, but the same impact is a smaller insult to it; with a size slope of -2 the two cancel.

| Constant | Value | Reason |
|---|---|---|
| `F2` (10 km class, per planet) | 0.023 per game-s | One per 120 Myr on Earth: about 5 craters of 100 km or more in 600 Myr (Chicxulub, Popigai, Manicouagan, Woodleigh, Acraman) [r]. Chapman and Morrison (1994) give about 100 Myr. |
| Size slope | cumulative N(>D) ~ D^-2 | Near-Earth object and main-belt slope [r]. |
| `F3` (100 km and up) | `F2 / 100` = 2.3e-4 per game-s | One per 12 Gyr. Earth has none since 3.8 Gyr ago, which fits. 0.83 per game-hour. |
| Tier 4 share (500 km and up) | 1 in 25 of tier 3 hits | `(500/100)^-2`. Floor 0.033 per game-hour. The Moon-forming and ocean-vaporising class [r]. |
| `A` (young amplitude) | 1000 | Lunar crater counts put the flux 3 to 4 Gyr ago at tens of times today's and the accretion tail at 10^3 or more [r]. This is the Late Heavy Bombardment and the accretion tail as one decay. |
| `TAU` | 54 game-s (150 Myr) | Flux falls to 2.2 times the floor 1.0 Gyr after the world forms (360 game-s), to 1.1 times at 1.4 Gyr. |
| Shower factor `S` | 3 | Comets are about a quarter of the flux and a shower multiplies them by about 10: 1 + 0.25 x 9 [r]. |

**Expected counts per Earth-like planet** (computed, not simulated):

| Era | Tier 3 or 4 hits | Tier 4 hits |
|---|---|---|
| Heavy bombardment, total | 12.5 | 0.5 |
| Floor, per game-hour | 0.83 | 0.033 |

Tier 2 (10 km, "Chicxulub", about 83 per game-hour) is not a sim event. Its totals are analytic (1,250 in the heavy era) and feed only globe crater density and wording. LB-7 can ask for tier 2 pulses from the same pure function later.

**Showers from passing neighbours (the regional hazard).** `stripSystem` already scans neighbours at 2 Hz. A massive neighbour inside 5 map units, with no shower in the last 3 bins, sets `record.showerBin`. The next bombardment tick adds an extra stream for that bin with mean `(S - 1) * F3 * sum(w)`. These are real sim passes: [m] seed 1 at 600 s had 10,474 passes inside 5 units over 137,851 established-star seconds, 0.076 per star-s, one per 13 game-s (37 Myr). That matches the 1 per 10 to 50 Myr strong-shower rate [r] without a tuned constant. It adds about 15% to the floor for a star that lives in a cluster. A cooldown of 3 bins caps the boost at 1.67 times, so dense late cores cannot run away.
- The 0.076 comes from one seed and 600 s; late cores are denser. Re-measure in patch 4.
- Birth density was tried and rejected: [m] only 0.25 massive bodies within 5 units at a star's birth on average, against 0.076 passes per star-s later.
- Overlap: LB-35 (galactic habitable zone) will want a neighbouring-supernova hazard for LB-7. Keep it a separate term; showers are comets only.

## 2. What an impact does

Effects key on spec traits (composition, mass, wet, in the zone), never on class strings, so LB-85's new classes need no new branches. `RESPONSE` is a `Record<Composition, ...>`, so the type check forces LB-85 to declare a response for each new composition.

| Tier | Life (LB-7 ladder, by rung: 1 microbes, 2 photosynthesis, 3 oxygen, 4 eukaryotes, 5 many cells, 6 Cambrian, 7 land) | Water and air (the planet's two bits) |
|---|---|---|
| 2 (10 km), analytic only | No rung is lost. Real extinctions cut diversity, not complexity. LB-7 may restart the current step's timer. | Craters only. |
| 3 (100 km and up) | Surface and sea life die. The ladder drops to rung 1 with chance 0.85, else to 0. Deep microbes survive. | Dry world with mass of 0.2 or more: gains water with chance 0.03 per hit (the 12.5 hits of the heavy era make this about 0.32 in all). Delivery also clears `bare`. A world under 0.5 Earth masses gets `bare` (atmosphere eroded) with chance 0.3 [Melosh and Vickery 1989, r]. |
| 4 (500 km and up) | Everything dies: rung 0. | Mass under 2.5: loses its water with chance 0.6 (0.3 if icy). Mass under 1: becomes `bare` with chance 0.6. |
| Shower hits | Tier 3 and 4 as above, for life only. | None. Showers sterilise and crater; they do not change class. |

- Icy ocean worlds (LB-85) have an ice shell: for life, a tier 3 hit does nothing and a tier 4 hit acts as tier 3.
- Giants, hot Jupiters and sub-Neptunes: no effect and no hit (a thick envelope absorbs it).
- Tidally locked worlds: no change here.
- **Class changes** come from the existing classifier, with one new rule: `bare` rocky worlds are `lava` if hot, else `barren`. A dry zone world with water becomes `temperate` (mass of 2.5 or less) or `ocean`. A dry world just inside the inner zone edge that is delivered water becomes `greenhouse`. A stripped ocean world reads `desert`.
- Heavy-era flips happen mostly in the first 3 to 5 game-minutes of a world's life, so the player sees them at 1x only on young systems; later flips are rare.
- **Metals.** The 2026-11-21 decision says "life and metals can be lost". No sim quantity exists for a world's metals. I read it as the world's mineral ore for the later economy (LB-29, LB-9): a pure number of the same hits (iron impactors add, giant impacts scatter). Nothing is built now (question 4).
- **Deliberate simplification:** class bits change only on the base schedule, so they can be replayed from (seed, star, bornAt). Showers and the player's comet nudge are the only things that are not replayable.

**What the player sees (page only).**
- Card: the system history line gains "heavy bombardment, ends in about N Myr" for young systems, "last ocean-boiling impact N Myr ago", and per planet "oceans delivered by impacts" or "oceans stripped by an impact", read from the bits. No log rows.
- Strip: the dot colour follows the class, so flips show without text.
- Globe: crater density on barren and bare worlds scales with the analytic flux (today a fixed 70). The last tier 3 or 4 hit of the focused world is drawn with the existing `applyImpacts` (rim, ejecta, molten glow) at a location from `hash32(sysId, bin)`. At 1x a young world shows a flash every few seconds; at cosmic speeds nothing is drawn.
- Toast: only when a saved world is hit (the page sees `sysHit` change). No Story first and no per-world rows (the 2026-11-24 decision: logic first).

## 3. Where the state lives

**Pure functions** (new `src/systems/bombardment.ts`, shared by sim and page, no imports from either): the constants, `hazardRow(seed, sysId)` (planet weights and `formsAt`, memoised per star because `generateSystem`'s LRU of 512 would thrash with 2,000 hosts), `hitsInBin(seed, sysId, bin, shower)`, `applyHit(traits, spec, tier, u)`, `effectiveSpec(spec, traits)` and the `RESPONSE` table. Counts per bin are Poisson by inverse CDF from one hash, capped at 4. The planet, tier and effect draws are separate hashes with their own salts. Never `draw(region)`: it advances the ledger Rng that feeds rogue kicks.

**Sim state: four optional fields on `SystemRecord`** (a record field, not a component, so the spreads in `events.ts` carry them to white dwarf and merger remnants):

| Field | Meaning | Written by |
|---|---|---|
| `bin` | next bin to process (the cursor) | the bombardment system |
| `traits` | 16 bits: bit s = slot s wet state flipped (low byte), bit 8+s = `bare` (high byte). Slots 0 to 7 (the generator makes at most 8) | the same system; later the nudge |
| `hit` | last tier 3 or 4 hit, packed `(bin+1)<<4 | tier4<<3 | slot`; 0 for none | the same system |
| `showerBin` | bin of the last close pass | `stripSystem` |

**The system** (`src/features/planetSystems/bombard.ts`, post phase, order 28, 1 Hz): per host with a record, process each closed bin from `bin`. One gate hash per host-bin finds the empty bins, so a floor host costs about 20 ns; a young host adds one `exp` per planet. Backfill for old saves is the same loop starting at `bornAt`, limited to about 40,000 bin steps per tick so a load does not stall. A record with no `bornAt` gets the floor rate only, from the current bin, and no migration.

**The page** gets three frame columns, protocol only, not save state: `sysTraits` (Uint16), `sysHit` (Uint32) and `sysBornAt` (Float32), about 10 bytes per body. `sysBornAt` is needed because `frame.age` resets on white-dwarf and merger copies; it also fixes the LB-64 follow-up where a remnant's "Myr to go" reads a reset age. `tests/worker.test.ts` lists the transferable buffers and must add all three.
- **One choke point for class:** `effectiveSpec(spec, traits)`, memoised by (sysId, traits), and a `hostTraits(columns, i)` next to `hostMask` in `src/systems/lost.ts`. About 12 classification readers call `planetStateFor`, `habitabilityOf` or `summarize*` (`main.ts`, `galaxies/measure.ts`, `app/worldLookup.ts`, three `render/close*`, `render/planetSystem.ts`, `render/planetOverlay.ts`, `surface/samples.ts`, `save/persist.ts`) and take the effective spec. Name, orbit and slot readers keep `specFor`. The habitable cache key in `render/planetOverlay.ts` gains `traits`. The surface cache key already holds `wet` and `cls`; a `bare` world is class `barren`, so it needs no change.
- **LB-7** takes the same effective spec for its sim predicate and listens through `noteImpact`. Its habitability history records "break: impact" from that call. For old saves, LB-7's backfill replays `hitsInBin` from `bornAt` (base stream only): the pure schedule answers L12-civ-4 for impacts. `scorchedAt` (written by `binaries.ts` on a type Ia, never read) stays dead in LB-65; LB-7 may read it as an own-system break.

**Cost.** Sim: about 2,000 gate hashes plus a few thousand `exp` per game-s, under 0.1 ms per game-s against about 30 steps. Memory: one hazard row per star, capped at 8,192. Frame: 3 columns. Page: none beyond reading bits. Body cap: no bodies, no pressure on the 4,940 effective cap (`LIMITS.maxBodies` 5,000 less `COSMOS.bodyMargin`) or the rogue limit of 64.

## 4. Climate drift, atmosphere loss, orbit shuffles

| Change | Status |
|---|---|
| Climate drift | Covered. `hostLight` brightens a main-sequence star by 93% over its life and the classifier moves the zone, so oceans become greenhouse worlds with no new rule. LB-7 turns it into a break. The abrupt ocean drain (L05-10) is a render item in LB-85. |
| Atmosphere loss by impact | New here: the `bare` bit. |
| Atmosphere loss to a young red dwarf's flares | Not now. It would reuse the `bare` bit through a pure rule of (seed, host mass, age); say so in LB-85 if the owner wants it. |
| Orbit shuffles | Dropped for now. A slot's orbit drives 16 direct readers, strip and release. The traits layer could later hold a per-slot shift, but that is a spec patch layer, not a bit. Losses by close passes, mergers and host death already exist. |
| Tidal locking | LB-85. |

## 5. The player's comet nudge (LB-8)

- The nudge is a sim command `cometNudge { sysId, index, tier }`. Its handler calls the same `applyHit` and `noteImpact` as a base hit. It is the one writer of `traits` outside the base schedule, so a run with no power used stays bit-identical.
- Exact preview: the draws are `hash32(seed, sysId, index, nudgeCount)` and the count lives in `record.nudges`, so the page can show the outcome before the player commits.
- Shield: `record.shield = { until, factor }`. A base hit in the window survives only if `hash32(seed, sysId, bin, k, SHIELD_SALT)` is under `factor`. The coin is independent of the schedule, so the pure replay stays valid outside the window.

## 6. Build plan

| Patch | Files | Moves |
|---|---|---|
| 1. Pure module | `src/systems/bombardment.ts` (about 200 lines), `types.ts` (`bare?`), `classify.ts` (one early return), `tests/bombardment.test.ts` | Nothing. |
| 2. Sim | `planetSystems/types.ts`, `bombard.ts` (about 130), `strip.ts` (nearest distance and the shower mark, about 10 lines), `events.ts` (`noteImpact`), `report.ts` and ledger counters, `worker/protocol.ts`, `frameData.ts`, `save/format.ts` (`RULES_VERSION` 9, `migrations[8]` identity), `dev/hooks.ts` | `RULES_VERSION` pin in `tests/save-components.test.ts`; the buffer list in `tests/worker.test.ts`. Expected: no golden. Check `default-universe-golden`, `LONG_GOLDEN=1` and `resume-exact` unchanged, and `save-tolerant` on both fixtures (stepping them runs the staged backfill). |
| 3. Page | `systems/lost.ts` (`hostTraits`), the 12 readers, `ui/systemHistory.ts`, `render` globe flash and crater density, saved-body toast | No pixel pin if traits are 0, which is the case in every existing scene. Help and legend text are not edited, so the FNV pins hold. |
| 4. Measure and tune | `scripts/tune` line `bombard` | Constants only; no pin. |

Tests: determinism and replay (incremental sim traits equal the pure fold for hosts with no shower or nudge); mean hit count against the analytic integral over 10,000 draws; tier-4 share; effect table; the rule that giants and sub-Neptunes are never hit; backfill of the 0d09c47 fixture is staged and reaches the same traits as a replay; `noteImpact` is called once per hit; resume mid-bin gives identical records.

**Measurement plan** (`SEEDS=1..3 DURATION=1800`, one seed at a time, `nice -n 15`). Count hits only during habitable spells (zone and class habitable at the hit, from `habitabilityOf` with `hostTimeOf`), split by planet age under 360 game-s (heavy era) and over.

| Metric | Expect |
|---|---|
| Tier 3 or 4 hits per habitable world per game-hour, old worlds | 0.8 to 1.2 (floor 0.83, showers about +15%) |
| Same, young worlds, total over the heavy era | about 12 (tier 4: 0.5) |
| Share of ladders with no tier 3 or 4 over 1,469 game-s after the heavy era | 0.66 to 0.72 |
| Wet share of rocky planets before and after the heavy era | 0.50 to 0.53 (+/- 0.05) |
| Habitable worlds at 600 s (seed 1: 49 today, [m]) | within +/- 15% |
| Class flips per 100 zone worlds | count and direction, no target |
| Shower pass rate per established star-s | re-measure; cap holds |
| Step time per window, with 0 and 6 helpers | within 1 to 2% of the build before |

Effect on life (to hand to LB-7): a tier 3 hit lands every 4 s on a new planet and falls to one in 100 s at about 170 game-s of age. Survival of a 300 s window is 0.24 at 120 s, 0.60 at 180 s and 0.89 at 300 s of age. First life can appear early and die; a life that lasts (rung 2 and up) starts about 150 to 250 game-s after the world forms (0.4 to 0.7 Gyr). That shifts the rung 2 median by well under a game-minute and the rung 1 median not at all (the hazard is memoryless). A ladder that must run 1,469 game-s is reset at least once in about 30% of worlds, and 15% of those resets are total.

## 7. Owner questions

1. **Permanent class changes from impacts?** A dry rocky world gains oceans about a third of the time in its first minutes, and about a quarter of wet worlds lose them, shown on cards. Recommended: yes. The wet share stays near one half, so the planet mix is not tuned away.
2. **Setback depth: tier 3 back to first life (15% total loss), tier 4 total, 10 km hits none?** At real rates about 30% of ladders reset once. Recommended: yes; "life is common" is kept by the memoryless first-life draw.
3. **Showers from the sim's real close passes (about +15% for cluster stars), not a pure per-star rate?** They are the same passes that already strip orbits, so a player can follow the cause. Recommended: yes.
4. **"Metals lost to impacts": read as a later economy ore number, nothing now?** Recommended: yes.
