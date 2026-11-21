> Advisory report (2026-11-20): what the sim is missing before civilisations can work, ranked as must-haves. Its figures are advisor estimates that need checking in the game. Paths like `tmp/...` name job scratch files that are not in the repo.

# What the universe still lacks before civilizations (star and galaxy scale)

2026-11-20, read-only, HEAD c0d5e2c. No sim, test or server was run. Scratch scripts called pure functions only.

Tags: **[m]** measured (with its source), **[c]** computed from game code, **[e]** estimate, **[r]** reality, from memory.

## 0. Headline

- **Civilizations are history, and today's worlds have none.** A planet is a pure function of (seed, host id) plus its host's *current* mass. It has no birth date of its own, no ageing light, no birth chemistry, and no record of what hit it.
- **Star lifetimes are not the limit.** 97% of habitable worlds orbit stars that live longer than 4.5 Gyr [c]. The risk is whether a world keeps its star, orbit and galaxy for the ~24 game minutes Earth needed to reach animals. Older data suggest a real risk; it is unmeasured on today's build.
- **One reset only.** Metal-aware planets, durable hosts and galaxies kept in the sim all change sim output, so they belong in the one planned reset. After civilizations ship, a re-pin would wipe players' civilizations, not just star names.

## 1. What exists today

**Stars**
- Salpeter masses of 2.5–40 game mass (0.21–3.3 M☉ as labelled), with birth mass kept (`config.ts`).
- Lifetime is 3,600·(m/12)^-2.5 s (`stellarEvolution.ts lifetimeOf`): 60 min for the Sun, 50 h at 0.21 M☉ [c].
- A star becomes a giant at 90% of its fuel. It ends as a white dwarf (mass < 35), a neutron star (35–60) or a black hole.
- Binaries include Type Ia (`binaries.ts`).
- Remnants accrete without limit (review fault 5).

**Planets**
- **Generator.** A pure generator keyed by (seed, sysId) (`systems/generate.ts`) makes 0–8 planets.
  - The first orbit is at 0.03–0.25 x (1 x = 2.7 AU), and each next one ×1.4–2.2.
  - A planet is rocky if x < 1, whatever the host. Half are wet. There are moons and belts.
  - Host mass, age and chemistry never enter.
- **Habitable zone (page only).** L = (m/12)^3.5, and the zone is 0.95–1.37 AU·√L (`systems/star.ts`, `classify.ts`, `render/planetOverlay.ts habitabilityLight`).
- **Sim side** (`features/planetSystems.ts`):
  - passes, supernovae, mergers and swallowing strip planets;
  - a white dwarf's birth engulfs its inner planets;
  - stripped planets become rogues (at most 64), or are deleted.
- **Census [c, single stars, upper bound].** 9.1 habitable worlds per 100 stars:
  - 49% of them orbit M dwarfs (< 0.45 M☉), 35% K, 9% G, 4% F and 2% hotter;
  - so a galaxy of 100–600 bodies has at most 9–55 habitable worlds, and about half that with binaries [e]. In the legacy log, binaries cut the count from 27 to 11 (`tmp/hab/logs/A_seed1.log`) [m].

**Life**
- None. Phases 17 and 18 have not started.
- Surfaces draw forests from climate from the star's birth, so temperate worlds look alive from day one.
- `applyImpacts` has no runtime caller.

## 2. Gaps

### 2.0 The clock

- **Units.** 1 game second is 2.78 Myr (`ui/timeScale.ts`), so 1 minute is about 167 Myr and one step (1/30 s) about 93 kyr. At the slowest speed (0.25×), one real second is 0.7 Myr [c].
- **Earth's pace in game time** [r→c]: first life at 4–5 min, oxygen at ~13 min, animals at ~24 min, us at ~27 min. That fits a session.
- **Spreading between stars fits.** A hop at 0.1c is under one step. A settling wave with ~1 Myr pauses crosses a galaxy in 5–40 Myr, which is 2–15 game seconds [e].
- **Home-planet history does not fit.** 10 kyr from farms to rockets is 0.004 s, a tenth of a step.
- **So, two clocks.** Life stages, civ eras and spreading waves run on the cosmic clock. A history clock in close-up, with the cosmos paused, tells the planet-bound story. Drawn orbits already run on a display clock: one at 1 AU takes 195 s (`systems/kepler.ts`).

### 2.1 Gap table

The "Sim out" column says whether a gap changes sim output:
- **Reset:** a re-pin.
- **No:** page-only or hash-neutral.
- **Later:** no re-pin now, but it becomes an input once Life runs in the worker.

| # | Gap | Reality [r] | Game today | Why civs need it | Minimal version | Size | Sim out | A/B/C |
|---|---|---|---|---|---|---|---|---|
| 1 | **Habitability history per world** | Earth stayed habitable ~4 Gyr before animals; impacts punctuated it | A page snapshot from current mass. `SystemRecord` has no birth time. A white dwarf is a new body, so its age restarts at 0 (`stellarEvolution.ts:164`, `bodies.ts:153`) | Life stages and civ odds depend on *continuous* habitable time | Per world: `bornAt`, `habitableSince`, `lastBreak{cause}`. Card line: "habitable for 2.1 Gyr" | M | Later | any |
| 2 | **Durable hosts and rogue planets** | Field stars almost never collide or get ejected | Collisions per 10 min take 9% of a galaxy's inner stars and 3% of its outer stars at 30–40 min, and 26% / 15% early. Escapes add 4–7% (spin plan §13, G2 box, before G2e/G3b; newborns included; the old-star rate is unmeasured) [m]. Legacy ledger: mergers were the top planet killer (762 of 1,698 strips), and the rogue cap or lack of body room deleted 349 worlds [m] | A civ lost to an unphysical collision or a cap is noise, not story | A probe first (§3). Then rarer old-star contacts, and an inhabited world always becomes a rogue (exempt from the caps) | S probe, M fix | Reset | A cuts heaters; C ends granular heating |
| 3 | **Galaxies that last** | Deeply bound stars stay bound for Gyr | At 290 min (48 Gyr), 3.6% of stellar bodies are within 2 r_t, a 6,995-mass "white dwarf" sits in a core, and holes wander to 0.4–0.7 r_t (review §2.3, seed 1) [m] | A stable neighbour map. M-dwarf civs could last hours | Option A with its 290-min gate | M | Reset | A; C if heating |
| 4 | **Birth chemistry** | Giant planets ∝ 10^(2[Fe/H]); rocky planets need [Fe/H] ≳ −1; the first such hosts come ~1–2 Gyr after the bang | No metallicity. ~9 habitable worlds per 100 stars from first light (~30 s) on, so the first habitable world very likely appears in minute one [e] | "When and where" emerge: early galaxies barren, cores rich, dwarfs poor; a "first possible life" date | B4 tracer plus B5 birth mask. Game core-collapse stars live ≥ 0.5 Gyr [c] against 3–40 Myr [r], so use per-galaxy yields at birth, or tune for the lag | M+M | Reset (the worker reads the generator: `planetSystems.ts`, `binaries.ts`) | B's record is the natural owner; A works with tracers |
| 5 | **Host light that ages** | The Sun goes 0.7 → 2 L☉; giants reach 10³ L☉; white dwarfs fade | Light is (m/12)^3.5 for life. The giant flag is ignored. A white dwarf uses the main-sequence law, so a 769-mass one would read 1.6×10⁶ L☉ [c] | Deadlines and motives ("our star brightens, move out") | One page function L(mass, fuel, kind) | S | Later | any |
| 6 | **M-dwarf hosts** | Zone planets lock within ~1 Gyr; flares and a hot youth last Gyr | 49% of habitable worlds orbit M dwarfs, and 63% sit within 0.4 AU of a < 0.6 M☉ host [c]. Day length is a seed roll (`surface/rotation.ts`) | Half of all civs: "eyeball" worlds, slow starts, 505-Gyr futures [c] | A locked flag (terminator surface and lights) plus an early-activity delay on #1 | S–M | Later | any |
| 7 | **Galaxy identity and names** | – | The galaxy uid is a page counter, and membership is throttled on wall-clock time, so it depends on speed. Star names survive remnants, but any re-pin wipes them (`src/names`, `galaxies/tracker.ts`) | Civ state lives in the worker and cannot point at page galaxies | B's sim-side record; under A alone, key civs by sysId plus halo uid | L | Reset | B |
| 8 | **Sterilising events that reach neighbours; galactic habitable zone** | A supernova is lethal within ~8–10 pc. Gamma-ray bursts are likelier early and where metals are low. Quasars strip within ~1 kpc. The Milky Way's habitable ring is ~7–9 kpc | A supernova touches only its own planets (`planetSystems.ts:288`). No gamma-ray burst. Nothing reaches neighbours. No habitable ring (B5 plans a readout) | Setbacks with warnings; a geography of safety. A habitable ring falls out of #4 and this row | An event ledger with a radius per kind, feeding breaks into #1; the ring drawn on the galaxy card | M | No, if it uses its own seeded stream | any; the quasar part needs A's sticky centre |
| 9 | **Distances, neighbours, ship budget** | The nearest star is ~1.3 pc | The nearest neighbour inside r50 is ~4–14 units [e]: 0.25–1 kpc in the galaxy reading, 0.35–1.3 pc in the game's own (review §4.1). No unit is shown. Bodies sit near the 5,000 cap late (4,751 at 290 min; crunch peak 4,941) [m] | Travel times, signal delays, "in reach" lists | One labelled ruler, a neighbour graph per galaxy, and ships as tracers outside `LIMITS` | S–M | No | any |
| 10 | **Comets and impacts** | A ~10 km impactor every ~100 Myr (≈ 36 game s) | `Kind.Comet` is never spawned. 15b designed a seeded ledger | Mass extinctions are life's plot beats | The 15b ledger with an extinction tier, feeding #1 | M | No | any |
| 11 | **Planet architecture** | The frost line scales with √L; hot Jupiters orbit ~1% of Sun-like stars; zone giants have moons | Rocky iff x < 1 for every host (`pickComposition`). No migration. Moons are never classified | Variety of homeworlds, and stories ("a giant migrated in") | Frost line by √L, giant odds by metallicity, a hot-Jupiter rule, and classified moons | S–M | Reset (generator) | any; bundle with B5 |
| 12 | **Birth clusters, siblings, kilonovae** | Clusters disperse in 10–100 Myr; neutron-star mergers make gold and uranium | The census found 2.5–7.7 clumps per seed [m], but there is no birth-group id and no NS–NS channel. Neutron stars reach 6,083 mass | "Sister worlds"; heavy-element flavour | A hash-neutral `birthGroup` column; kilonovae as a per-galaxy rate after A's cap | M (B6) | Tag: No. B6 star formation: Reset | B |
| 13 | **Late-universe fate** | Under Λ the sky empties; red dwarfs last 10¹² years | The Crunch turns at 30.0 min and ends at 60.0. Rip at 65.0 [c]. Λ never ends, but galaxies dissolve from ~2–3 h (seed 1) [m] | First civs arrive at ~30–40 min [e], already inside the contraction, with 20–30 min left | Fate hooks in #1: a sky that heats as the afterglow blueshifts, rip warnings, "the last galaxy left the sky" | S | No | any |

**Exists, enough:**
- **Binaries.** Stable planet ranges plus combined light (`systems/binary.ts`). Only the swing in starlight on eccentric pairs is missing.
- **Calendar of firsts** (`ui/calendar.ts`). It needs a "first possible life" mark (#4), a "you are here" mark (Earth formed at 9.2 Gyr ≈ 55 min; today is 13.8 Gyr ≈ 83 min [c]) and era bands.

## 3. Ranked list

**Must-have before civilizations**
1. **A survival probe, then the habitability history (#1, #2).**
   - The probe tags every habitable world on today's default and follows it for 24 min over 3 seeds, plus one 290-min run.
   - It records host death by cause, strips, rogue or deleted, host leaving its galaxy, and zone change.
2. **Durable hosts and lasting galaxies (#2, #3).** Old-star collision and ejection rates, remnant caps, central holes that stick, and inhabited worlds never deleted. *In the reset.*
3. **Birth chemistry (#4 plus the generator part of #11).** B4 then B5. *In the reset.*
4. **Galaxies as sim objects (#7).** B's record, or halo-keyed homes under A. *In the reset.*
5. **Host light that ages and knows its host (#5, #6).** Page-only now; it must be final before Life reads it.
6. **The two-clock decision (§2.0).** Design only.

**Should-have**

7. Sterilising events and the habitable ring (#8).
8. The impact ledger (#10).
9. A ruler, a neighbour graph and a ship store (#9).
10. Fate hooks (#13).

**Nice-to-have**

11. Birth groups and kilonovae (#12).
12. Calendar marks.
13. Binary starlight swings and habitable moons.
14. A field-star population, only if a few dozen worlds per galaxy feel too few.
15. Mass labels: a "2.9 M☉" star going supernova reads wrong [c].

**What fits the one save reset:** items 2, 3 and 4, the generator half of #11, and B6's star-formation changes. Everything else is page-side, a pure ledger or a hash-neutral column. Land the reset before any Life or civ state exists in saves.

## 4. The single most important missing piece

**A per-world habitability history: each world knows when it formed, how long it has been continuously habitable, and what broke that and why.**

- **What it enables.** On the cosmic clock, the one thing a civilization needs from the universe is a world that stays livable for ~24 game minutes, on a host and in a galaxy that stay put. Today the game can only say "in the zone now, for the star's current mass".
- **Why it comes first.** It is the socket every other astro feature plugs into: chemistry sets the start, aging light sets the end, and events and host loss set the breaks. Building it first shows which gaps actually matter, measured rather than guessed.
- **What goes with it.** The survival probe is step 0. Birth chemistry is the part with a deadline, because it can only land in the one reset.
