> Design (2026-11-22) for LB-63, emergent metals. It rests on a prototype in a job copy (`tmp/metals/copy`, patch `tmp/metals/metals-prototype.patch`, probe `scripts/metals-probe.ts` in that copy). Paths under `tmp/` are job scratch files that are not in the repo. Base: 907c69f plus the LB-61 patch (galaxy A is the default). Figures marked (est.) are estimates, not measurements.

# Emergent metals: one tracer, four channels, planets that need metals

## Summary

| Question | Answer |
|---|---|
| Storage | One Float64 body column of metal mass (`metal`), plus a metal entry beside every mass ledger. Merges add it, and Z = metal / mass when read. |
| Hash-neutral? | Yes. Seeds 1, 2 and 3 with the tracer on match base hashes every 300 s to 40 sim-min. With the tracer forced on, every golden passes; only the `save-components` column pins fail (section 7). |
| Conserved? | Yes. Metal in bodies plus ledgers equals metal made to within 8e-12 over 40 min, through all 24 paths below. |
| Emergent? | Yes. The first star is born at 27–34 game-s with Z = 0. With the recommended yields (run directly, 4f) the first star past 0.1 Z☉ is born at 0.6–0.9 min and the first past 1 Z☉ at 1.5–2.9 min. The new-star median is 0.26 Z☉ at 5–10 min and 1.16 Z☉ at 30–40 min. |
| Gradient | Negative but mild: about −0.1 dex per stellar half-mass radius (r50) in gas at 30–40 min, and −0.3 to −0.5 in stars, measured on the 9 largest galaxies. |
| Speed | +0.7 to +1.0% per 10-min window with 5 prototype tracer columns. The noise pair moved less than 0.3%, and the budget is 10%. |
| Planets | At `starBorn`, a pure rule marks the slots that never form from the host's birth Z. Slot indices never move, and an old save keeps every planet. |
| Found on the way | Pair deaths duplicate deposited envelope mass, and pair supernovae and binary Type Ia skip galaxy A's wind (section 10). |

## 1. Every baryon path, and how metals ride on it

The line numbers are in the base. "Rule" is what the prototype does, and every row closed the metal audit (section 4e).

| # | Path | Where (file:line) | Mass today | Metal rule |
|---|---|---|---|---|
| 1 | Initial gas and the cosmic pool | `cosmosInitial.ts:117`, `:146`; legacy `bang/cosmic.ts:199`, `inflow.ts:216`, `:250` | grains of 2.5; the pool holds the rest of the baryon budget | Z = 0 (primordial); the pool starts with no metal |
| 2 | Pool to a halo's hot gas | `cosmosFeed.ts:38-89` (`accrete`) | `feedGain` × dark growth, taken from the pool | owed metal += amount × pool Z |
| 3 | Halo merges or dissolves | `cosmosFeed.ts:49-66` | owed and due go to the heir, or back to the pool | metal follows the same way |
| 4 | Hot gas cools | `cosmosFeed.ts:96-112` (`cool`) | owed moves to due at 1 − e^(−dt/300), capped box-wide | due metal += cooled × owed Z |
| 5 | Cooled gas becomes a grain | `cosmosFeed.ts:114-170` (`spawn`) | one 2.5 grain per 2.5 due | grain Z = due Z |
| 6 | Merges: grains, stars and remnants eating gas, hole meals, remnant mergers | `accretion.ts:82-144` (`absorb`), `sim/merge.ts:3-15` (`mergeInto`, the one merge choke point) | masses add | metal masses add (one line in `mergeInto`) |
| 7 | Star born in place (pair, sweep, dust pair) | `accretion.ts:201-211` (`ignite`), calls at `:221`, `:319`; `starFormation/index.ts:60` | the grain becomes the star | the star keeps the grain's metal, so it inherits for free |
| 8 | Star born by assembly (disc, grid, Jeans) | `starFormation/assembly.ts:118-137` | gathered grains are removed and one star is added | star metal = the sum of the members' metal |
| 9 | Single-star death | `stellarEvolution.ts:150-209` (`collapse`); envelope deposits `:86-121`, `:129-141` | m − m_rem leaves as grains, gas deposits or A's vent, or stays on the remnant | remnant Z = star Z; every ejecta path gets Z_ej = star Z + yield (AGB for a white dwarf, core collapse otherwise) |
| 10 | Galaxy A's escaping wind | `remnantLimits.ts:135-142` (`windOff`), called from `stellarEvolution.ts:174`, `accretion.ts:301`, `remnantLimits.ts:81` | 50% of the ejecta leave the box | that metal goes to the `escaped` ledger |
| 11 | Mass the box cannot hold | `remnantLimits.ts:36-67` (`ventToHalo`) | to the nearest halo's owed gas, else the pool | metal goes with it (new optional argument) |
| 12 | A pair component goes supernova | `stellarEvolution.ts:239-318`; no `windOff` | ejecta `:251-262`, deposit `:267`, body `-=` `:281` | as row 9, taken from the pair body |
| 13 | A pair component becomes a white dwarf | `stellarEvolution.ts:320-371` | ejecta `:327-340`, body `-=` `:341`, deposit `:343` | as row 9 (AGB) |
| 14 | Owed binary envelope drains | `binaries.ts:222-238` (`drainOwed`) | owed mass leaves the pair body as grains | grains at the body's Z, with no yield |
| 15 | Binary Type Ia | `binaries.ts:240-286` (`typeIa`); no `windOff` | dwarf mass leaves as grains; the rest is owed | Type Ia ejecta (section 3) |
| 16 | Mass transfer and novae | `binaries.ts:288-308` | inside the pair record; the body mass is unchanged | nothing to do, since one body has one Z |
| 17 | Galaxy A's white-dwarf cap | `remnantLimits.ts:69-84` (`explode`) | the dwarf leaves as grains, wind and vent | Type Ia ejecta |
| 18 | Galaxy A's neutron-star cap | `remnantLimits.ts:86-100` | the NS is replaced by a hole of the same mass | metal copied |
| 19 | Star–star collision | `accretion.ts:268-309`; remnant via `dustCap.ts:139-163` | ejecta, wind and a new remnant | mass-weighted Z of the two, with no yield |
| 20 | Hole jets | `blackHoleJets/absorb.ts:45-59`, `jet.ts:13-41` | half of each meal leaves as jet grains | grains at the hole's Z |
| 21 | Quasar surplus | `blackHoleJets/absorb.ts:124-162` (`ventSurplus`) | the hole is trimmed to its cap; the surplus goes to the hot halo, or to the void | the hole's metal goes to the hot-halo ledger (or `escaped`) |
| 22 | Hot halo merges and rain | `blackHoleJets/state.ts:145-168`, `absorb.ts:25-35`, `quasar.ts:100-151` | held gas rains back as 2.5 grains | rain Z = held metal / held mass |
| 23 | Halo census | `halos/census.ts:190-215`, `:320-345` | dark grains only | none |
| 24 | Rogue planets and halo anchors | `planetSystems/release.ts:48`, `halos/census.ts:114` | mass 0 | none |

Two notes on the table:

- **Prompt enrichment** is metal with no mass: at each `starBorn` it lands on the nearest gas (section 3).
- **The ejecta rule.** The source keeps its own Z. Ejecta carry the source Z plus the yield, and only (Z_ej − Z_src) × mass counts as made. The remnant keeps the source Z. So a metal-rich star never makes metal twice.

## 2. Storage

| Item | Type | Old save | Hashed? | Save rules |
|---|---|---|---|---|
| Body column `metal` (metal mass) | Float64, swapped by `namedColumns` and grown with the others | optional in `importState`, default 0 | no: `bodyStateHash` reads 16 fixed columns | new column: RULES_VERSION 2 → 3 |
| Feature state `metals`: `pool`, `owed[uid]`, `due[uid]`, `hot[holeId]`, `escaped`, `lost`, `made` | plain JSON numbers beside the matching mass ledgers | missing, so a tolerant restore makes it fresh (`missingFeatureState: ['metals']`) | no | new key: same bump |
| `SystemRecord.bornZ` and `barren` (planet stage) | number and bit mask, copied by the existing record spreads | absent: every slot forms | no | field added: bump at the planet flip |
| Frame `z` (Z/Z☉) and `sysBarren` | Float32 and Uint32 columns next to `sysMask` | protocol only | no | none |

- **Prototype or product.** The prototype has 5 tracer columns: prompt, core collapse, AGB and Type Ia, all mixed, plus every channel unmixed. They exist only to measure channels and mixing, and they make the speed figure an upper bound. The product keeps one column.
- **Hash-neutral by construction.** No sim code reads the column or the ledger. Every ledger write and every yield is guarded by `metalsOn(region)` (feature state present), so with the feature not installed `traceOf` returns null and the hooks do nothing; the only unguarded writes (`mergeInto`, assembly, the NS-to-hole copy) move zeros. The probe confirmed it: hashes every 300 s were equal for seeds 1–3 to 2,400 s, with the tracer on against the base (s1 `1d231133cfcb307f`, s2 `5c2282ac73becac0`, s3 `a489aac7beacd15b` at 2,400 s). Every in-process speed pair also had equal hashes.
- **Never calls `toNearestImage`.** Neighbour searches use `wrapDelta` only, because `toNearestImage` moves bodies.

## 3. Physics and yields

**Mass scale.** Yields use m_phys = m × 8/35, anchored on the supernova threshold (35 game mass is 8 M☉). The labels show m/12 (LB-22), which is 2.7–2.9× too low, so a supernova progenitor reads as 2.9 M☉. The yield code uses its own mapping, so relabelling LB-22 later changes no yield.

| Fact | Value |
|---|---|
| Game births | 2.5–40, so 0.57–9.1 M☉ physical; mean birth 6.1; 0.48% of births are ≥ 35, holding 2.9% of the mass |
| Kroupa IMF share | the 0.57–9.1 M☉ slice holds 49% of the mass formed; > 9.1 M☉ holds 19.4%; the whole population is 2.04× each game birth |
| Lifetime of a 35-mass star | 248 game-s (0.69 Gyr), against about 40 Myr for a real 8 M☉ star |
| Real IMF-integrated metal yield (est.) | y_Z ≈ 0.01–0.02 of the mass formed: core collapse about 85%, Type Ia about 10%, AGB about 5% |
| Real Type Ia rate | 1.3e-3 per M☉ formed (Maoz & Mannucci 2012), which is 6.0e-4 per unit of game birth mass |
| Game Type Ia rate (measured) | 1.6–2.6e-3 per unit formed, 2.6–4.3× real (binaries plus A's dwarf cap) |
| Z☉ | 0.0134 (Asplund 2009) |

| Channel | Trigger | Prototype rule | Recommended |
|---|---|---|---|
| Prompt (unresolved > 9.1 M☉) | `starBorn` | metal 0.032 × birth mass (y_Z ≈ 0.02). A's wind share (0.5) escapes; the rest goes to the 6 nearest gas within 60, or to the nearest halo's hot gas | **0.016** (y_Z ≈ 0.01) |
| Core collapse (resolved, ≥ 35) | `collapse`, pair supernova | Z_ej = Z + min(0.15, 0.04 + 0.01 (m_phys − 8)) | same |
| AGB (white-dwarf deaths) | `collapse`, pair white dwarf | Z_ej = Z + 0.008 | same |
| Type Ia | binary Type Ia, A's dwarf cap | Z_ej = 1 (all metal) | **Z_ej = Z + 0.35 (1 − Z)**, which offsets the 2.6–4.3× rate |
| No yield | collisions, jets, drains, rain | carry the source Z | same |
| Ejecta share | every yield | the yield stays on the ejecta grains | **half the fresh yield goes to the 6 nearest older gas grains** (the ejecta stand for ejecta plus swept-up gas) |

- **Why a prompt channel.** The game's IMF stops at 9.1 M☉, and its massive stars live about 17× longer than real ones. Without the prompt channel the first resolved metals appear only at 4.5–6.6 min, and 92% of the stars born in the first 10 min stay below 0.03 Z☉. Each game star stands for a population whose massive members explode within 1–13 game-s, so making their metals at birth is the physical choice, not a shortcut.
- **Mixing.** Gas diffuses metal pairwise within radius 20, on a 60 s timescale, at 1 Hz (`metals.mix`, conservative Jacobi steps). It raises the new-star p10 by 16–50% and the median by 4–10%, and moves gradients by no more than 0.04 dex. It costs 0.33–0.46% of the step. Keep it: it is cheap and it stops single-grain spikes from sitting on their own.
- **Spikes.** As run, a star born from a Type Ia grain reaches up to 71 Z☉, because the grain is pure metal. The recommended set caps the worst at 14 Z☉ (4f).

## 4. Prototype results (seeds 1, 2, 3; 40 sim-min; galaxy A; tune-harness region)

The run used the prototype rules (prompt 0.032, Ia Z_ej = 1, no ejecta share). "Recommended" re-weights its tracer columns by channel (prompt ×0.5, Ia ×0.35). That is exact because metals are passive and every rule is linear per column, apart from about 3% in the Type Ia term. Run 2 checks the recommended set directly (4f).

**4a. New-star Z (Z☉), median / p90, pooled over 3 seeds**

| Window (min) | 0–5 | 5–10 | 10–20 | 20–30 | 30–40 |
|---|---|---|---|---|---|
| Births | 1,021 | 735 | 1,293 | 1,331 | 1,573 |
| As run | 0.07 / 1.20 | 0.49 / 1.91 | 0.67 / 2.89 | 1.48 / 3.72 | 2.21 / 4.76 |
| Recommended (re-weighted) | 0.04 / 0.60 | 0.27 / 1.08 | 0.35 / 1.60 | 0.80 / 1.92 | 1.17 / 2.29 |
| Resolved deaths only (no prompt) | 0.00 / 0.00 | 0.00 / 0.25 | 0.00 / 1.09 | 0.22 / 1.72 | 0.69 / 2.36 |
| Unmixed (as run) | 0.01 / 1.21 | 0.47 / 1.96 | 0.61 / 2.99 | 1.35 / 3.82 | 2.07 / 4.87 |

**4b. First new star past 0.1 / 0.3 / 1 Z☉ (sim-min; the first star is born at 0.45–0.57)**

| | Seed 1 | Seed 2 | Seed 3 |
|---|---|---|---|
| As run | 0.9 / 1.0 / 1.3 | 0.6 / 0.6 / 1.1 | 0.9 / 1.1 / 1.2 |
| Recommended | 0.9 / 1.1 / 1.5 | 0.6 / 1.0 / 2.9 | 0.9 / 1.1 / 1.7 |
| Resolved only | 4.5 / 4.5 / 4.7 | 6.6 / 6.6 / 8.9 | 4.8 / 4.8 / 4.8 |

**4c. Radial gradient of the 3 largest galaxies per seed (9 galaxies; at 40 min they hold 86–322 stars, r50 71–176)**

The slope is in dex per r50 over R < 3 r50. "Negative" counts the galaxies with a negative slope.

| Time | Gas (mixed) | Gas (unmixed) | Young stars (< 600 s) | All stars (birth Z) | Gas: centre minus 2–3 r50 |
|---|---|---|---|---|---|
| 20 min | −0.27 (8/9 negative) | −0.26 | −0.45 (7/7) | −0.49 (9/9) | +0.54 dex median |
| 30 min | −0.11 (9/9) | −0.12 | −0.18 (7/9) | −0.48 (8/9) | +0.27 |
| 40 min | −0.10 (8/9) | −0.08 | −0.05 (5/8) | −0.31 (9/9) | +0.19 |

The gradient is real but flattens as galaxies merge and mix. For comparison, the Milky Way disc is about −0.06 dex/kpc, roughly −0.35 dex per r_e (est.). Mixing does not cause the flattening: the unmixed column is the same.

**4d. Share of new stars that could host rocky worlds, Z ≥ 0.03 / 0.1 / 0.3 Z☉ (%)**

| Window (min) | 0–10 | 10–20 | 20–30 | 30–40 |
|---|---|---|---|---|
| As run | 64 / 56 / 47 | 96 / 70 / 60 | 100 / 86 / 77 | 100 / 96 / 88 |
| Recommended | 58 / 51 / 37 | 80 / 64 / 52 | 97 / 80 / 70 | 99 / 90 / 83 |
| Resolved only | 8 / 7 / 4 | 40 / 32 / 21 | 67 / 60 / 45 | 83 / 78 / 66 |

Of the stars still alive at 40 min (1,116–1,402 per seed), 86–88%, 68–76% and 57–67% were born at or above each threshold (as run).

**4e. Budget at 40 min (as run)**

| | Seed 1 | Seed 2 | Seed 3 |
|---|---|---|---|
| Mass formed | 19,245 | 18,804 | 19,733 |
| Made / formed: prompt, CC, AGB, Ia | .032 .0023 .0015 .0138 | .032 .0025 .0016 .0179 | .032 .0026 .0013 .0102 |
| Escaped / made | 64% | 67% | 59% |
| Gas Z, mixed (Z☉) | 2.20 | 2.66 | 2.09 |
| Gas mass / star mass | 2,134 / 12,191 | 2,497 / 11,392 | 2,619 / 12,646 |
| Audit residual, max | 3.8e-12 | 8.3e-12 | 3.1e-12 |
| Deaths: WD / NS+BH / Ia / collisions | 200 / 17 / 40 / 177 | 217 / 18 / 49 / 199 | 187 / 21 / 31 / 163 |
| `pairDeposited` (section 10) | 0 | 0 | 0 |

As run, the gas reaches 2.1–2.7 Z☉ at 6.7 Gyr equivalent, about 3–4× the Milky Way disc at that age (est.). A closed box with the game's gas fraction (about 15%) and a 60% escape predicts the same, so the yields need lowering. That is where the recommended set comes from.

**4f. Run 2: the recommended set, run directly (prompt 0.016, Ia 0.35, ejecta share 0.5)**

| | 0–5 | 5–10 | 10–20 | 20–30 | 30–40 |
|---|---|---|---|---|---|
| New-star Z (Z☉), median / p90 | 0.04 / 0.60 | 0.26 / 1.11 | 0.36 / 1.68 | 0.80 / 1.97 | 1.16 / 2.31 |
| Resolved channels only | 0.00 / 0.00 | 0.00 / 0.31 | 0.00 / 0.83 | 0.17 / 1.00 | 0.39 / 1.20 |
| New stars above 3 Z☉ (as run) | 0.2% (0.4%) | 1.5% (3.4%) | 3.6% (9.2%) | 2.6% (17%) | 4.4% (31%) |
| Highest new star (as run) | 4.3 (4.6) | 7.2 (14.3) | 14.4 (71.1) | 9.2 (22.4) | 11.0 (57.8) |

- The run matches the re-weighted row of 4a to within 0.08 in every cell, and its first-pass times equal 4b's recommended row.
- The ejecta share and the lower Type Ia yield cut the spikes: the highest new star in a window falls from up to 71 Z☉ to at most 14 Z☉.
- At 40 min, gas Z is 1.07–1.30 Z☉ and star Z (mass-weighted) is 0.59–0.68 Z☉. Made per unit formed is 0.024–0.026, and 58–67% of it escapes.
- The audit residual is at most 5.3e-12, and the hashes equal the base at seeds 1–3.
- The gradients are those of 4c to within 0.04 dex. The gas slope is −0.27, −0.07 and −0.08 dex per r50 at 20, 30 and 40 min, and centre minus 2–3 r50 is +0.47, +0.22 and +0.11 dex.
- The rocky shares are those of 4d's recommended row (30–40 min: 99 / 90 / 84). Of the stars alive at 40 min, 76–83%, 63–69% and 50–62% were born above each threshold.

## 5. Planets (design only)

- **The rule is pure** and lives in `src/systems/formation.ts`, beside LB-64's `formsAt`: `formsWith(worldSeed, sysId, planet, zRel): boolean`, with `feh = log10(zRel)` and a per-slot draw `u = hash32(worldSeed, sysId, planet.index, SALT_METALS)`.
  - **Rocky and icy slots:** they form when `feh ≥ −1.5 + log10(min(a, 2.7 AU)/1 AU) + jitter`, the critical metallicity for planetesimals (Johnson & Li 2012), with a ±0.25 dex jitter drawn from `u`. Here a = `planet.x` × `AU_PER_X` (2.7). The clamp sits at the generator's rocky edge (x = 1); without it, slots at 30 AU would need solar Z and the radial term would swamp the giant rule. So rocky slots (0.08–2.7 AU) need [Fe/H] −2.6 to −1.07, and every icy or giant slot needs −1.07 (0.085 Z☉).
  - **Gas and ice giants:** they form when `u < min(1, 10^(β·feh))` and the clamped core condition holds, because a giant needs a solid core. At solar Z every slot forms, so the generator's systems are the solar case. The task asks for about ×10 per dex, so β = 1; Fischer & Valenti 2005 fit β = 2. The generator's own giant rate counts as the solar rate, so super-solar hosts gain no giants: slots cannot be added.
- **Where it plugs in.** The `starBorn` listener in `planetSystems/index.ts:23` writes the record at `events.ts:10`. Under the switch it also writes `bornZ` (the star's Z/Z☉) and `barren`, a bit mask of the slots for which `formsWith` is false. It ORs `barren` into `record.hidden`, so the sim's strip and release already skip those slots through `planetsOf` (`record.ts:75-82`), as binary-hidden orbits do (`binaries.ts:181`). It does not OR `barren` into `mask`, so the page never calls those slots "stripped".
- **Slot indices never move.** The generator (`systems/generate.ts:42`) is untouched. Names, bookmarks, the feed, close-up and resume keep their keys; a barren slot is just a status.
- **Page.** A new frame column `sysBarren` sits beside `sysMask`. LB-64's `slotStatus` gains `'unformed'`, and `visibleSpec` drops it as it drops lost slots. The card strip shows nothing for such a slot, and the card adds one line: "Metal-poor at birth ([Fe/H] −1.6): no rocky worlds".
- **Heirs.** White dwarfs and merger remnants take the record by spread (`events.ts:25`, `:49`), so `bornZ` and `barren` carry over.
- **Old saves.** A record without `bornZ` reads as fully formed, so every existing system keeps its planets with no migration. Gas loads at Z = 0, so stars born in the first game-minutes after the load are barren until the prompt channel re-enriches the gas. At the late-run formation rate that takes about 1–2 game-min (est.: about 0.15 Z☉ per game-min with the recommended yields). The owner accepts rough first loads.
- **Effect (from 4d, recommended).** Under this rule a slot at 1 AU needs 0.03 Z☉, and the outermost rocky slot and every icy or giant core need 0.085 Z☉, so the 0.03 and 0.1 columns of 4d bracket it; the 0.3 column is a stricter alternative. Among stars born in the first 10 min, 37–58% can keep some rocky worlds; at 30–40 min, 83–99% can. Population III-like stars (Z = 0) get none. That meets the done-when condition "early stars get no rocky worlds".

## 6. GHZ readout on the page (design only)

- **Star card:** "Metals 0.42 Z☉ · [Fe/H] −0.38", taken from `bornZ` (birth, not today). Tiers: pristine (< 0.03), metal-poor (< 0.3), Sun-like (< 2), metal-rich. It sits next to the LB-64 history line.
- **Galaxy card:** a 4-bin strip of the median member birth Z at 0–0.5, 0.5–1, 1–2 and 2–3 r50, and a "habitable band" line, "rocky worlds likely from 0.6 to 2.1 r50". It is computed page-side in `GalaxyWatch` from the frame `z` column at each tracker pass (about every 2 s, O(members)).
- **System view of a galaxy:** with the card open, a dim ring at the band's inner and outer radius. It is decorative and dim, distinct from real bodies, and the legend explains it.
- **Story firsts:** "The first metal-rich star" and "The first rocky world" (the latter goes with the planet flip).
- **Without metals** (switch off, or an old save before the tracer), the card hides the metals rows instead of showing 0.

## 7. Switch, pins and saves

- **Switch:** `UniverseOptions.metals: 'off' | 'trace' | 'planets'`, with `?metals=trace|planets`, parsed in `ui/params.ts`. It stays out of `universeKey` while it is `'off'`. `GameRegionOptions.metals` installs `metalsFeature` after the cap features (prototype: `worker/gameRegion.ts`).
- **The off path is bit-identical.** The feature is not installed, so no hook writes anything. The column itself is always allocated, and it changes nothing that is hashed.

| Step | Goldens and hashes | Other pins | Saves |
|---|---|---|---|
| Land the tracer (`'off'` default) | none move: with the switch off, a 19-file golden and pin suite (LONG_GOLDEN=1, including `save-boot` and `universe-file`) gave 132 pass, 3 fail, the 3 being the `save-components` column pins | `save-components` body columns (+`metal`) and `PINNED_RULES_VERSION` 2 → 3; check the literal `rules: 2` at `save-boot.test.ts:106-107` and `universe-file.test.ts:84` | RULES_VERSION 3, `migrations[2]` is the identity. Old saves load with metal 0 |
| Flip the default to `'trace'` | none move. With the tracer forced on, a 21-file golden and pin suite (LONG_GOLDEN=1) gave 168 pass, 3 fail; the 3 fails are the `save-components` column pins of step 1 | none: `save-components` pins components and columns, not feature-state keys. `save-tolerant` passes: the old fixtures skip the exact-report checks (`:60-63`), and `:89` builds its save under the same rules | default saves gain the `metals` feature-state key, so +1 RULES_VERSION with an identity migration, unless the flip lands together with step 1 under its single bump |
| Flip to `'planets'` | the default goldens move (barren slots change strip, release and the planet rng draws): `DEFAULT_GOLDEN`, `SIM_FINGERPRINT`, `default-universe-golden`, `golden-universe`, `names-events-golden`, `seed2-baseline` with `seed2-checkpoints.json`. The two save fixtures are never regenerated. `HALOS_OFF_GOLDEN` is the `?cosmos=0` universe, so it stays put while `'planets'` is off there | planet counts in `planet-resume` | the record gains `bornZ` and `barren`: +1 RULES_VERSION, identity migration. Old records read as fully formed |

- **Group the re-pins.** The planet flip should be the same re-pin as LB-64's forming flip and the two fixes in section 10. The tracer is hash-neutral in every universe, but `'planets'` is not: `?cosmos=0` and `?galaxy=classic` stay bit-identical only if `'planets'` stays off for them, or if they are re-pinned in that same batch. Default: `'planets'` is off under `?cosmos=0`, which must stay bit-identical.

## 8. Speed

These are in-process pairs from the bang on seed 1, 10-min windows of 300-step chunks, run in both orders, with a base-against-base noise pair. Other jobs held the load average at 13–24 per window; in-process pairs share the load evenly between sides.

| Window (min) | Metals / base | Noise | Base ms/step | `metals.mix` share |
|---|---|---|---|---|
| 0–10 | 1.0098 | 1.0021 | 2.64 | 0.33% |
| 10–20 | 1.0097 | 0.9984 | 1.86 | 0.46% |
| 20–30 | 1.0088 | 0.9974 | 2.40 | 0.39% |
| 30–40 | 1.0065 | 0.9985 | 4.05 | 0.40% |

The cost is +0.7 to +1.0% with 5 tracer columns, against a 10% budget. The pairs ran the as-run rules, before the ejecta share existed; the share adds one O(N) dust scan per death, about 250 per 40 min. Hashes were equal between the sides in every window of all four pairs. One column will cost less. The neighbour searches at births and deaths are O(N) per event, about 2,000 births and 250 deaths in 40 min. A cell grid can replace them if a late crowded run shows them.

## 9. Build order

1. **Tracer.** The column, `mergeInto`, the ledgers and every hook in section 1 behind `?metals=trace`. Add an audit test (residual < 1e-9 over 300 s on one seed), a hash-neutrality test (on and off give equal hashes at 120 s) and a resume test that compares the metal column and the `metals` ledger directly after save and resume, since `bodyStateHash` covers neither. The prototype patch is a starting point: it adds 897 lines with the probe, and it needs folding to one column and adopting the recommended yields.
2. **Frame `z` and the page readout** (section 6). Page only.
3. **Planet rule** behind `?metals=planets`: `formsWith` with tests, `bornZ` and `barren` at `starBorn`, `sysBarren`, `'unformed'` in `slotStatus`. It waits for LB-64's `slotStatus`.
4. **Owner look, then the flips** (section 7).

## 10. Findings outside metals

- **Pair deaths duplicate envelope mass.** `pairSupernova` and `pairWhiteDwarf` deposit their leftover envelope on nearby gas through `settleEnvelope` (`stellarEvolution.ts:267`, `:343`), but take only the emitted part off the pair body (`:281`, `:341`). The body ends up `deposited` heavier than its record. This happens only when the dust cap or the body room limits `emitEjecta`. It did not fire in these three 40-min runs (`pairDeposited` = 0), but it will under crunch or near the dust cap. The prototype takes the deposited metal off the body, so metals stay conserved. Fixing the mass moves goldens.
- **Pair supernovae and binary Type Ia skip A's wind.** Single deaths, collisions and A's dwarf cap call `windOff` (row 10), but `stellarEvolution.ts:251` and `binaries.ts:255` do not. That is a galaxy A rule gap, and it moves goldens.

## 11. Questions for the owner (defaults in use)

1. **Prompt channel:** make the metals of the unresolved massive stars at each birth. Without it, metals start only at 4.5–6.6 min. Default: yes.
2. **Yield level.** The prototype yields make gas about 2.2 Z☉ at 40 min, which is too rich. Default: the recommended set (prompt 0.016, Type Ia 0.35, ejecta share 0.5), so the new-star median is near 1 Z☉ at 30–40 min.
3. **Type Ia rate.** It runs 2.6–4.3× real. Default: offset it with the lower Ia yield; fixing the rate in binaries is a later sim re-pin.
4. **Rocky rule:** the Johnson & Li critical [Fe/H] (−1.5 at 1 AU, rising outward) with a ±0.25 dex jitter. Default: yes.
5. **Giant frequency.** Default: β = 1 (×10 per dex), as the task says; Fischer & Valenti's β = 2 is the alternative.
6. **Old saves.** Default: gas starts at Z = 0, and existing systems keep all their planets. The alternative is a seeded guess from age, about 20 lines.
7. **Default on.** Flip `'trace'` on as soon as it lands, since it is hash-neutral and about +1%. Default: yes. `'planets'` waits for the owner's look.
8. **The two fixes in section 10** go into the planet re-pin batch. Default: yes.
9. **The GHZ ring on the galaxy card.** Default: yes, dim, and shown only with the card open.
