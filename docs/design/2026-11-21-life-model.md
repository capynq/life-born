> Advisory report (2026-11-21): life mapped onto the sim's mechanics, with timings and odds. Its figures are advisor estimates that need checking in the game. Paths like `tmp/...` name job scratch files that are not in the repo.

# Life-Born: a LIFE model proposal

Read-only advisory, 2026-11-21. No sim, test or server was run; the code facts come from `src/systems`, `src/features/planetSystems`, `src/save` and `src/ui/timeScale.ts`, plus the earlier `2026-11-20-civilisation-gaps.md` (HEAD c0d5e2c). Science is from memory and web knowledge: every citation below is a pointer to verify before it goes into the game's codex. Tags: **[m]** measured in the game, **[c]** computed from the clock, **[e]** estimate, **[r]** reality (from literature, not re-checked here).

## 0. Summary

- Life belongs in the **deterministic worker sim**, as a per-world record keyed by `(sysId, planetIndex)`, not page-side.
- The record needs a **continuous habitability history**. This is civ-gaps gap #1, and it is the socket life plugs into.
- Abiogenesis is a **per-world Poisson hazard** that starts after a 0.3 Gyr habitable gate. The median first life is about 0.9 Gyr after the first habitable world, about 5 real minutes at 1×.
- Later stages run on **Earth-median lags in Gyr**, with wide lognormal spread, and each complex transition has a **pass chance**. Setbacks come from real sim events (stars dying, supernovae, strips, impacts) plus climate hazards from host light.
- The bends for play are: a higher abiogenesis rate than a single Earth sample would justify, much higher pass chances for the hard steps (eukaryotes, multicellularity, land), and a shorter gate. Each is marked in §2.4.
- One reset. Life is gated behind `UniverseOptions.life`, left out of `universeKey` while off, so `?cosmos=0` and the default save stay bit-identical until the planned re-pin.

## 1. The science, compact

### 1.1 Abiogenesis

- **Unknown mechanism.** Candidates: an RNA world (Gilbert 1986), warm little ponds, alkaline hydrothermal vents (Martin et al. 2008; Russell et al.). Nobody has made a self-replicating system from chemistry in a lab. Treat the mechanism as unknown; the game models only the rate.
- **Earliest evidence on Earth.**
  - Zircons with ~4.4 Gyr age record liquid water (Wilde et al. 2001).
  - Graphite with isotopic carbon signals at ~3.7 Gyr is disputed (Ueno et al. 2015).
  - Stromatolites at ~3.43 Gyr (Strelley Pool, Allwood et al. 2006) and microfossils at ~3.46 Gyr (Apex, Schopf 1993) are the firmest early biology. Dresser (~3.48 Gyr) is contested.
  - The last universal common ancestor is estimated at ~3.5–4.2 Gyr. Molecular-clock figures vary widely.
- **Timescale.** Earth had liquid water from ~4.4 Gyr and a biosphere by ~3.5–3.8 Gyr. That is a lag of 0.1–0.9 Gyr after habitability. The late heavy bombardment (4.1–3.8 Gyr, Boehnke & Harrison 2016) is disputed. Sterilising impacts may have reset the clock.
- **What this means.** One observed origin, with a lag of order 0.5 Gyr, is weak evidence for a per-Gyr hazard. Lineweaver & Davis (2002) argue that quick origin implies a high rate. That argument has a selection bias: we are here only because life came early enough to be observed. Treat λ_abio as a dial with a broad prior, from ~0.1 to ~3 per Gyr of stable habitability.

### 1.2 Earth's transitions (median dates, Gyr before present)

| Transition | Date (Gyr) | Lag from previous (Gyr) | Note |
|---|---|---|---|
| Liquid water, oceans | ~4.4 | – | Zircons (Wilde 2001). |
| First life, prokaryotes | ~3.5–3.8 | ~0.1–0.9 | Disputed below ~3.5 (§1.1). |
| Oxygenic photosynthesis (cyanobacteria) | ~2.7–3.0 | ~0.8–1.0 | Biomarker and molecular evidence. |
| Great Oxidation Event | ~2.4–2.1 | ~0.3–0.5 | Lyons, Reinhard & Planavsky (2014). |
| Eukaryotes (nucleated cells) | ~1.9–2.0 (molecular); fossils ~1.6–1.9 | ~0.5 after oxygen | Fossil dating disputed (Javaux et al. 2001). |
| Multicellular, reliable | ~0.6 | ~1.2–1.3 after eukaryotes | Ediacaran, e.g. *Dickinsonia* ~0.56. Earlier candidates ~2.1 are contested. |
| Snowball Earths | ~0.72–0.63 | – | Hoffman et al. (1998). Happened during the multicellular window. |
| Cambrian explosion | ~0.54 | ~0.05–0.1 after Ediacaran | Erwin et al. (2011). |
| Land: microbial mats, then plants | ~0.47 | ~0.05–0.1 after Cambrian | Plants and fungi first. |
| Vertebrates on land | ~0.37 | ~0.1 | Tetrapods. |
| Mammals | ~0.2 | ~0.15 | After the end-Permian and end-Triassic extinctions. |
| Homo sapiens | ~0.0003 | ~0.2 after mammals | Hard step: tool use is far older. |

Earth total, first life to animals: about 3.3–3.5 Gyr. At 2.78 Myr per game second that is ~1,200 game-s, about 20 game minutes. That matches civ-gaps's "animals at ~24 min" [c].

### 1.3 Requirements, by factor

- **Liquid water for a long time.** Needs an orbit inside the habitable zone (Kasting et al. 1993; Kopparapu et al. 2013) and a carbonate-silicate thermostat (Walker, Hays & Kasting 1981). The host's luminosity rises about 1% per 100 Myr for a Sun-like star (Gough 1981), which ends habitability over ~1–2 Gyr on the hot side. A runaway greenhouse closes the inner edge (Kasting 1988).
- **Stellar type.**
  - O/B stars live under ~0.01–0.5 Gyr: too short and too UV-hot.
  - F stars live ~2–3 Gyr: marginal for complex life.
  - G and K stars live 5–15 Gyr: the classic choice.
  - M dwarfs live 10–100 Gyr. Their habitable zones are close, so planets tidally lock within ~0.1–1 Gyr (Barnes 2017). Young M dwarfs flare hard for ~1 Gyr (Tarter et al. 2007; Shields et al. 2016). Atmospheric erosion is the open question.
- **Metallicity.** Rocky planets need enough heavy elements. Giant-planet frequency rises with [Fe/H] (Fischer & Valenti 2005). Rocky planets need roughly [Fe/H] > −1 (civ-gaps, from Buchhave et al. 2012 [r]). Early stars and early galaxies are often too metal-poor for rocky worlds.
- **Galactic habitable zone.** Life needs enough metals (inner disc) and few sterilising events (away from the core). Gonzalez, Brownlee & Ward (2001) and Lineweaver, Fenner & Gibson (2004) put the Milky Way's habitable ring at ~7–9 kpc.
- **Supernovae and gamma-ray bursts.** A supernova within ~8–10 pc damages the ozone layer enough to be lethal (Ellis & Schramm 1995; Gehrels et al. 2003). Gamma-ray bursts are likelier early and where metals are low (Dar et al. 1998; Melott & Thomas 2011).
- **Impacts.** A 10 km impactor every ~100 Myr on average (Chapman & Morrison 1994). Chicxulub (66 Myr) is the best-known case.
- **Snowball and runaway greenhouse.** Snowball when ice-albedo runaway takes over, from a faint young Sun or a low CO₂ state (Hoffman et al. 1998). Runaway greenhouse when the sun brightens or water feedback runs out of control (Kasting 1988).

### 1.4 Extinctions

- **Big five** (Raup & Sepkoski 1982): end-Ordovician ~445 Myr, Late Devonian ~372, end-Permian ~252 (~90% of species, Siberian traps, Burgess et al. 2014), end-Triassic ~201, K–Pg ~66 (Chicxulub).
- **Causes:** volcanism (large igneous provinces), impacts, anoxia, climate swings (Snowball, greenhouse), and sea-level and carbon-cycle shocks.
- **Survivors:** microbes and deep-sea life survive most of them. Complex and land life suffer most.

## 2. Mapping to Life-Born

### 2.1 What the sim already supplies

| Need | Supplied now? | Source |
|---|---|---|
| Per-star age and lifetime | Yes [m] | `stellarEvolution.ts` (`lifetimeOf`, giant at 90% fuel). |
| Death of a host, and its remnant | Yes [m] | White dwarf, neutron star or black hole. The planet record moves to the remnant (`planetSystems/events.ts`). |
| Strips, mergers, swallowing | Yes [m] | `planetSystems/events.ts` and `release.ts`, with causes `pass`, `supernova`, `merger`, `swallowed`. |
| Supernovae | Partly [m] | Only the host's own planets are hit (`events.ts:41`). No radius. |
| Binary companions | Yes [m] | `features/binaries.ts`. Light is combined page-side (`systems/binary.ts`). |
| Planet positions and classes | Page-side only [m] | `systems/generate.ts` (pure, seeded), `systems/classify.ts`. |
| Host mass to light | Page-side [m] | `(m/12)^3.5`. Ignores giant phase and white dwarf fading (civ-gaps #5). |
| Metallicity | No | Planned (civ-gaps #4). |
| Comets and impacts | No | `Kind.Comet` is never spawned (civ-gaps #10). |
| Galactic neighbours | Partly | r50 neighbour distances exist [e]. No neighbour graph (civ-gaps #9). |

### 2.2 What needs new data

1. **Habitability history per world** (civ-gaps #1). Every planet gets `bornAt` (from the host's birth), `habitableSince`, and `breaks: {at, cause}[]`. Continuous habitability resets on each break, and the total is kept as `habitableGyr`.
2. **Host light over time** (civ-gaps #5): L(mass, age, kind). This drives both the habitable zone over time (for the runaway-greenhouse and luminosity-creep hazards) and the giant-phase engulfing check.
3. **Metallicity tracer** (civ-gaps #4). A per-galaxy `[Fe/H]` from supernova yields. Gates rocky-planet generation, and gates life odds at a fraction of today's rate.
4. **Event ledger with a radius** (civ-gaps #8). Supernovae and GRBs carry a radius and a kind. Impacts (civ-gaps #10) come from a seeded ledger, not per frame.
5. **Locking and flare flags** on M-dwarf hosts (civ-gaps #6). Lock time is a function of host mass and orbit; flare activity decays over ~1 Gyr.

### 2.3 Mechanics

**Per-world habitability record.** Each planet in `systems/generate` has a stable key `(sysId, planetIndex)`. The sim stores:

```
LifeRecord {
  sysId, planetIndex,
  habitableSince: number,   // game-s, or -1 when not habitable
  stage: Stage,              // 0 none, then ladder index
  stageSince: number,        // game-s when the stage began
  alive: boolean,
  breaks: {at, cause}[],     // capped at the last 16 entries
}
```

The record lives in the worker, keyed by sysId. It follows the host on remnant transfer, as `planetSystems` already does for `setRecord`.

**Abiogenesis.** A world can start life only when:
- class is `temperate` or `ocean` (liquid water, in the zone now);
- `habitableGyr ≥ GATE`, with `GATE = 0.3 Gyr` (≈108 game-s, about 1.8 min at 1×);
- it is not a rogue (§2.3, rogues freeze their record).

The hazard is Poisson per Gyr of qualifying time: `λ = 1.2 /Gyr` for `temperate`, `0.8` for `ocean`, and 0 otherwise. Metallicity and host type multiply λ in §2.4. The median wait after the gate is ln2/1.2 ≈ 0.58 Gyr.

**Stage ladder.** Each stage has a median lag from the previous stage (Gyr), a lognormal σ, and a play pass chance (the chance the world reaches this stage at all; a failed world stalls there unless a later rule lets it retry):

| # | Stage | Median lag | σ | Pass (play) | Earth check |
|---|---|---|---|---|---|
| 1 | Microbes | the abiogenesis draw | – | – | first life 3.5–3.8 Gyr |
| 2 | Oxygenic photosynthesis | 0.9 | 0.4 | 0.7 | ~0.9 |
| 3 | Oxygen atmosphere | 0.5 | 0.3 | 0.8 | GOE ~0.5 after |
| 4 | Eukaryotes | 0.5 | 0.4 | 0.7 | ~0.5 after oxygen |
| 5 | Multicellular | 1.3 | 0.4 | 0.6 | ~1.3 after eukaryotes |
| 6 | Cambrian diversification | 0.06 | 0.5 | 0.8 | ~0.06 |
| 7 | Land | 0.07 | 0.5 | 0.8 | ~0.07 |
| 8 | Intelligence (not a stage) | 0.3 after land | – | 0.2 | not a real rate: see §2.4 |

Pass chances for stages 2–7 multiply to about 0.15 for a world that reaches land. Intelligence (stage 8) is a Bernoulli draw at land entry, p = 0.2, so about 3% of life worlds get there.

Lags and pass draws are made once, at stage entry, from hashed randomness keyed by `(worldSeed, sysId, planetIndex, stageSalt)`. The draw does not depend on how many steps the sim took, so resume and speed changes cannot shift it.

**Setbacks and extinctions, from real events:**

| Cause | Source in sim | Effect (play values) |
|---|---|---|
| Host dies and the world is stripped | `planetSystems` strip events | Life record is marked `dormant` when the planet leaves its host, then `alive: false` if it becomes a rogue. Dormant life resumes if the planet is re-captured (rare). |
| Host enters giant phase and engulfs the world | stellar evolution, planet radius vs. giant radius | Life dies (`alive: false`). |
| Supernova within lethal radius R_sn | new ledger, radius in game units (§2.4) | Microbes survive with 0.5; complex stages go to 0. |
| GRB | seeded ledger, rate higher early and where [Fe/H] is low | As supernova, with a radius of ~2 R_sn. |
| Impact, 10 km class | seeded ledger, rate 1 per 0.5 Gyr (game) | Complex life dies with 0.3; microbes are unaffected. |
| Snowball | host luminosity low, or CO₂-cycle proxy | 0.05–0.1 Gyr pause; complex life dies with 0.3. |
| Runaway greenhouse | host luminosity crosses the inner edge | Habitability ends for the world (`habitableSince = -1`). |
| Locked M-dwarf world | lock time vs. age | Stage lags ×1.5; habitability is kept but is "eyeball". |
| Flares (young M dwarf) | host age vs. 1 Gyr | Lag ×2 before microbes get past stage 2. |

**Break handling.** A break always writes `{at, cause}` into `breaks`, and resets `habitableSince` only if the zone was lost. A snowball keeps `habitableSince`.

### 2.4 Numbers, and where the play bends realism

**Clock.** 1 game-s = 2.78 Myr, so 1 Gyr = 360 game-s. At 1× one real second is one game second; at 15× it is 1/15 of that.

**Timeline for a typical run.** Cumulative medians from the first habitable world, computed from the lags above. A real run spreads around these.

| Event | Cumulative Gyr | Game-s (= real s at 1×) | Real s at 15× | civ-gaps / Earth check |
|---|---|---|---|---|
| First habitable world | 0 | ~10–30 (first light) | < 2 | civ-gaps: ~9 per 100 stars |
| Abiogenesis (gate 0.3 + median 0.58) | 0.88 | ~317 (≈5.3 min) | ~21 | Earth ~0.1–0.9 after habitable |
| Photosynthesis | 1.78 | ~641 (≈10.7 min) | ~43 | – |
| Oxygen | 2.28 | ~821 (≈13.7 min) | ~55 | civ-gaps: oxygen ~13 min |
| Eukaryotes | 2.78 | ~1,000 (≈16.7 min) | ~67 | – |
| Multicellular | 4.08 | ~1,469 (≈24.5 min) | ~98 | civ-gaps: animals ~24 min |

These match the "first few real minutes" goal at 1×: first life at about five minutes, and at 15× it lands in about 20 seconds.

**Why it is not trivial.**
- λ_temperate = 1.2/Gyr gives P(no life 2 Gyr after the gate) = e^(−1.2×1.7) ≈ 13%. A single world can stay barren, and the player will see that often.
- A galaxy with 9–55 habitable worlds (civ-gaps census [c]) almost always has life somewhere. The player may still watch a barren planet. That is why §4 needs a galaxy-level signal.

**Bends from realism, and why:**

1. **Abiogenesis faster than Earth-like.** Earth gives one sample with a selection bias (§1.1), so the broad prior allows λ = 0.1–3. Play picks the high end (1.2) so the first life lands in minutes. Honest realism: λ = 0.1 would push first life past 10 Gyr in most worlds, which makes the game look dead.
2. **Hard steps more likely than real.** Carter's hard steps say eukaryotes and multicellularity may have been rare. Play sets their pass chances to 0.6–0.7 (table), and the intelligence chance to p = 0.2 per land world. Realistic odds could be far lower, perhaps 1 in 1,000 life worlds or fewer. Play gives about 3% of life worlds an intelligent biosphere, so with ~20–30 life worlds in a galaxy, roughly one galaxy in two has one. This is the bend that matters most for civilisations, and it is the owner's call.
3. **Impacts every 0.5 Gyr, not every 0.1.** Realism gives an impact every ~36 game-s, which would sterilise any complex world within a minute. Play uses 0.5 Gyr (180 game-s) and marks the bend in the codex.
4. **Gate of 0.3 Gyr**, against Earth's 0.1–0.9 Gyr lag. Shorter means first life arrives in minutes.
5. **Supernova radius scaled to galaxy spacing.** A real 8–10 pc radius has no fixed meaning in the game's units. Use `R_sn = 0.5 × (median neighbour spacing in the galaxy)`, so the lethal zone is about a neighbour's distance (civ-gaps #9). This makes a supernova a local story, not a galaxy-wide one.

**Calibration.** Run `bun run tune` with `SEEDS=1..3`, `DURATION=600`, and read the first-life time distribution from the new `breaks` and `stage` records. Target: median first life 3–6 real min at 1×, P90 under 12 min. If the first-life median is under 1 min or the P10 under 30 s, lower λ. If P90 is over 15 min, raise λ.

## 3. Determinism and placement

### 3.1 Worker or page?

**Worker (sim).** Life must live in the worker, for four reasons:

- Its inputs are sim events: host death, supernovae, strips, mergers, luminosity (from host age), and impacts. The page sees these only as frames.
- It must be reproducible from the seed. Only the worker's fixed-dt sim guarantees that across speeds, pauses and resumes.
- Any rule that reads metallicity or galactic neighbours must read sim state.
- The page holds no state that a save or resume could restore.

**Page (render).** Planet colour, close-up textures, the calendar, the codex and the log read a small per-system `LifeView` derived from the worker's records. That mirrors the existing `SystemRecord` path.

### 3.2 Save and resume

- **Important finding.** `src/save` has no mention of `SYSTEM_COMPONENT` or `planetSystems` [m]. Persistence of region components and `region.state(...)` was not confirmed in this review. Before life is added, verify how planet-system ledgers and records survive save and resume, and check `tests/resume-exact`. If they are not in the save format, life state must be added to it explicitly.
- Life state is small: about 40 bytes per habitable world [e], and only habitable worlds have a record. A galaxy of 600 bodies has at most a few hundred records.
- The `SIM_FINGERPRINT` (`src/save/format.ts`) changes with any sim output change. Life must go behind a `UniverseOptions.life` switch, left out of `universeKey` while off.

### 3.3 Reproducibility

- Every life draw uses `hash32(worldSeed, sysId, planetIndex, salt, binIndex)`, never a shared sequential `Rng`. Shared streams would make life depend on event order.
- Hazards are drawn per fixed time bin (e.g. 10 Myr), so a changed `rateHz` or a resume gives the same outcome.
- Life must not read wall-clock time, `Math.random`, or galaxy uids (which depend on speed, per civ-gaps #7).

### 3.4 Where it fits in the engine

- A new feature, `features/life/`, with a system at `rateHz ≈ 1` (per game second) for the hazard checks and an event listener for strips, supernovae and deaths.
- It is one feature with three files at most, so it stays inside the 500-line rule.
- `main.ts` only wires the feature in, if at all.

### 3.5 The reset

- civ-gaps asks for one reset. Life fits there: its switch goes into `UniverseOptions`, and the default flips to on in the same re-pin as galaxy option A and the durable hosts.
- Until then, `?life=1` is a lab switch. It must not change `?cosmos=0`.

## 4. Observability

The player must see life, and must not miss it at high speed.

### 4.1 Seeing it

- **Planet colour.** Stage drives the palette: barren (grey), microbial mats (dull green-brown), oxygen (ocean-blue haze), vegetation (green), land (ochre and green). These are real bodies, not decorative visuals, so they can be brighter than the "dim" rule. Keep them distinct from decorative haze (`ui/` memory rule).
- **Close-up.** Stage shows in the surface: microbial mats along the shore, forests with the Cambrian, and so on. Surfaces already draw forests from climate; gate that on the record, so temperate worlds stop looking alive from day one (civ-gaps §1).
- **Card.** Each world card gets a "habitable for X Gyr" line, the stage ladder with the current step highlighted, and the last break cause.
- **Calendar** (`ui/calendar.ts`). Add the mark "first possible life" from the earliest habitable world, plus "first life" (the first record reaching stage 1), "oxygen" and "animals" for the first world to get there.
- **Log and feed** (`worker/feed.ts`). Emit a feed record for each milestone and each break, with a click-to-focus link (`FeedFocus`). Breaks go in red, milestones in gold, in the same dim style as other feed lines.

### 4.2 Not missing it at high speed

- **Auto slow-motion.** On a milestone, drop to 0.25× for ~4 real seconds and show a toast. Use the existing speed control, not a sim change. Respect the user's chosen speed afterwards.
- **Hold.** Let the player turn off auto slow-motion in settings (`src/ui/settings.ts`: an optional field, a default, and a panel control).
- **Per-world history.** The card shows the full ladder with dates, the breaks and their causes. This is the record of truth.
- **Rewind through determinism.** Keep rolling checkpoints in the worker every ~10 game minutes (bounded to the last few). Rewinding to a checkpoint and stepping forward reproduces the same run, which the existing resume tests already check [m: `tests/resume-exact`]. Cost is one snapshot per checkpoint, roughly the size of a save. Keep the number small.
- **Galaxy-level signal.** When a galaxy has life somewhere, show a small mark on its card and a "life seen" entry. This solves the barren-planet problem (§2.4).

### 4.3 What not to build yet

- Civilisations, spreading and the Fermi-style clock (civ-gaps §2.0). Life stages end at "land" and "intelligence chance", so the rest waits.
- Per-species detail. A stage is enough.

## 5. Build order

1. **Verify persistence** of planet-system records in save and resume (§3.2). Blocking.
2. **Habitability history** (civ-gaps #1), page-free, behind `UniverseOptions.life`.
3. **Life feature**: abiogenesis, ladder, setbacks, with the hashed draws and feed records. Tune with `bun run tune` against the targets in §2.4.
4. **Observability**: planet colour and close-up, card, calendar, feed. Then auto slow-motion.
5. **Rewind**: checkpoints and a "return to" action, after the save path is verified.
6. **Reset**: flip the default, re-pin, and rerun `LONG_GOLDEN=1` goldens.

## 6. Sources (verify before citing in game)

- Abiogenesis, RNA world: Gilbert (1986); Martin et al. (2008) on vents.
- Zircons: Wilde et al. (2001, *Nature*). Graphite: Ueno et al. (2015). Strelley Pool stromatolites: Allwood et al. (2006). Apex chert: Schopf (1993).
- Late heavy bombardment: Boehnke & Harrison (2016).
- GOE: Lyons, Reinhard & Planavsky (2014, *Nature*). Eukaryote dating: Javaux et al. (2001).
- Ediacaran and Cambrian: Erwin et al. (2011, *Science*).
- Snowball: Hoffman et al. (1998, *Science*).
- Habitable zone: Kasting, Whitmire & Reynolds (1993); Kopparapu et al. (2013). Runaway greenhouse: Kasting (1988). Carbonate-silicate cycle: Walker, Hays & Kasting (1981). Solar luminosity: Gough (1981).
- M dwarfs: Barnes (2017, tidal locking); Shields et al. (2016, habitability); Tarter et al. (2007, flares).
- Metallicity: Fischer & Valenti (2005). Rocky-planet threshold: Buchhave et al. (2012).
- Galactic habitable zone: Gonzalez, Brownlee & Ward (2001); Lineweaver, Fenner & Gibson (2004).
- Supernovae: Ellis & Schramm (1995); Gehrels et al. (2003). GRBs: Dar et al. (1998); Melott & Thomas (2011).
- Impacts: Chapman & Morrison (1994). Chicxulub: Alvarez et al. (1980).
- Extinctions: Raup & Sepkoski (1982). Siberian traps: Burgess et al. (2014).
- Hard steps: Carter (2008).
- Abiogenesis rate priors: Lineweaver & Davis (2002).

## 7. Open questions for the owner

1. Is it acceptable that a typical galaxy has life somewhere, but a given watched planet often does not? (§2.4, §4.2)
2. Do you want life to persist into the late-universe fate (civ-gaps #13), or end at the crunch?
3. Should the impact bend (every 0.5 Gyr, not 0.1) be shown in the codex as a play choice?
4. Does the intelligence chance (p = 0.05 per complex world) feed civilisations, or stay a flavour outcome?
