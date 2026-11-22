> Design (2026-11-22) for LB-77, close-ups for every body the page draws, from real sim data. It rests on a prototype in a job copy at HEAD 90cf7fd (`tmp/lb77/copy`, patch `tmp/lb77/lb77-prototype.patch`, probe `scripts/lb77-probe.ts`, analysis `scripts/lb77-analyze.ts`, renders `scripts/lb77-render.ts`, pictures `tmp/lb77/shots/*.png`). Paths under `tmp/` are job scratch files that are not in the repo. Line numbers are at 90cf7fd. Figures marked (est.) are estimates, not measurements. Runs: galaxy A, seeds 1–3, 2,400 sim-s, tune-harness region (`createGameRegion`), on a machine at load 12–13.

# Close-ups for stars, remnants, holes and rogue planets

## Summary

| Question | Answer |
|---|---|
| Is `spin` hashed? | Yes. `bodyStateHash` reads 16 columns including `tilt` and `spin` (`src/sim/stateHash.ts:3`). Nothing passes either to `addBody` (`bodies.ts:155-156`), so both are zeros in every golden. Writing them moves every pin, with no change to any trajectory. |
| Storage | Two new unhashed Float64 body columns, `rot` (signed angular velocity at a reference, rad per real second; the sign is the sense) and `rotAge` (body age at that reference). One feature-state key, `holeFeed` (per-hole meal EMA, its time and its signed angular momentum). Do not name the column `spin`: the worker option `spin` is the gravity helper's spin-wait limit (`gravityPool.ts:88`). |
| Hash-neutral? | Yes. With the prototype installed in the default universe, the hashes equal a pristine extraction every 300 s to 2,400 s at seeds 1–3 (s1 `1d231133cfcb307f`, s2 `5c2282ac73becac0`, s3 `a489aac7beacd15b` at 2,400 s), in two separate runs. The golden subset is in section 7. |
| Real data | Birth spin from the parent gas, spin-down with age, giants by swelling, remnants from their progenitor, accretion spin-up, hole feeding from actual meals, disc phase from the sim's own formation rule. No seeded stand-in except where marked (spot placement, disc texture). |
| Sim cost | One O(N) gas scan per birth (about 0.8 births per sim-s per seed) and O(1) per meal: under 0.1% (est.). No per-step system: every value is evaluated from stored references plus age. |
| Frame cost | Three Float32 columns, `rot`, `rotAge`, `feed`: 12 bytes per body, about 20 µs per frame to fill (est.). The page evaluates the period only for bodies it shows. |
| Render cost | Star surface at close-up radius 151 px: 2.0–2.5 ms per re-rendered frame, against 3.4 ms for today's `CloseGlobe` at the same radius in the same process. Hole: 1.7–2.8 ms per frame at the recommended framing. |
| RULES_VERSION | +1 (two columns and one key). It is 4 if LB-63's tracer lands first with 3, or 3 if both land in one bump. |

## 1. Spin

### 1a. The rule (`src/systems/spin.ts`, pure, shared by sim and page)

Time: 1 game-s = 2.78 Myr = 8.77e13 s. Stored per body: `rot` = Ω_ref and `rotAge`. Now: P(age)² = P_ref² + β · (age − rotAge) · 8.77e13, so 1/Ω² grows linearly (Skumanich, dΩ/dt ∝ −Ω³). The pulsar dipole law has the same form, so one formula serves both. Every result is capped at breakup, Ω_crit = √(8GM / 27R³).

| Stage | Rule | Constants and source |
|---|---|---|
| Birth (every `starBorn`) | Sense = sign of the gas angular momentum L_z within `DISCS.starRadius` (40) about the new star, through `wrapDelta`. Coherence u = \|Σ m r v_t\| / Σ m r \|v\| ∈ [0, 1]. Cool star (T < 6,250 K, the Kraft break): disc-locked, P₀ = 10^u days (1–10 d; more coherent gas, a bigger disc, a longer lock, a slower start). Hot star: Ω₀ = (0.1 + 0.5u) Ω_crit. No gas within 40 (8.2% of births): u = 0.5. | T Tauri periods 1–10 d, median about 4 d (ONC). Measured: u p10/p50/p90 0.20/0.72/0.98; birth P 0.80/4.0/9.2 d (n = 5,962). |
| Main sequence | β(T) = β☉ (6250 − T)/(6250 − 5772) below the Kraft break, β☉ = 2.88e-5 s, so a Sun reaches 25 d at 4.6 Gyr (1,655 game-s) from 8 d. Above the break β = 0.002 β☉ (winds only). | Skumanich 1972; Barnes 2007 for the slower cool stars. |
| Protostar (age ≤ `STAR_GROWTH.protostarAge` = 5, `config.ts:71`) | Disc-locked: meals do not spin it up (the sim's own growth gate, `accretion.ts:52-66`). | |
| Giant (`Flag.Giant`, fuel ≥ 0.9) | Angular momentum kept over the swollen radius: P × S², S = 1 + 49 s², s = (fuel − 0.9)/0.1. Derived on read; nothing stored. | Red giants turn in hundreds of days. Measured: giant P p10/p50/p90 2.8/89/1,646 d. |
| White dwarf (collapse) | P = 1.5 d × (P_prog / 1 d)^0.2, capped at 20 d and at breakup. No spin-down. | Literal J conservation gives minutes (core and envelope decouple on the giant branch). Hermes et al. 2017: mean 35 h. Measured: 1.29/1.44/1.88 d (n = 453). |
| Neutron star (collapse) | P₀ = 0.2 s × (P_prog / 2 d)^0.5, from 1.4 ms to 1 s. B = 10^12.5 G / (1 + Δm / 0.01), Δm = mass − 4.2 (`STELLAR.nsMass`): accretion buries the field, so B is derived from mass, not stored. β = 2(B / 3.2e19 G)². On while P < √(B / 0.17e12) (Chen & Ruderman 1993 death line). | Faucher-Giguère & Kaspi 2006. Measured P₀: 0.097/0.11/0.27 s (n = 52). |
| Accretion and mergers (`absorb`, before `mergeInto`) | Star past its protostar window, white dwarf or neutron star: ΔΩ = (Δm / k²M) Ω_crit, with k² 0.1, 0.2 and 0.35, keeping the sign. A neutron star stops at its spin equilibrium, 1.9 ms × (B / 1e9 G)^(6/7): recycling. Re-anchors `rot` and `rotAge` at the current age. **Granularity:** a single 2.5 grain gives a 12-mass star ΔΩ = 1.7 Ω_crit, so it goes straight to breakup, and a 20-mass white dwarf 0.56 Ω_crit. A cool star brakes from breakup back to 0.6 d within 1 game-s; a hot star stays fast. | Measured: 135 white-dwarf and 37 neutron-star spin-ups in 3 × 40 min. 27–30% of stars were re-anchored by a meal after age 5. At breakup at any sample: 6–8 of 1,578–3,686 stars (under 0.5%) and 1 of 229 white dwarfs. |
| Star-star collision product | 0.5 Ω_crit, with the sense taken from the gas (`starCollision` listener). | Fired 0 times: no collision in these runs left a remnant body. |
| Pairs | One body holds both stars, so they share `rot`; each component brakes with its own temperature. A component in a pair below about 0.2 AU is tidally locked at the orbital period, derived from `pairSep`. The survivor of a pair supernova keeps the body's `rot`. A white-dwarf companion has no body, and its spin is not shown. | Measured at 2,400 s: 1,465 pairs; sep p10/p50/p90 0.059/9.7/233 x (0.16/26/630 AU). |
| Old saves (`rot` = 0) | Read as the default: a star at u = 0.5 born at age 0, a white dwarf at 1.5 d, a neutron star at 0.2 s. A rough first load, accepted. | |

### 1b. Periods now, by mass and age (days, median [p10–p90] (n); samples every 600 s, three seeds)

| Mass, m/12 scale (temperature) | 5–60 s | 60–300 s | 300–900 s | 900–2,400 s |
|---|---|---|---|---|
| 0–4 (red dwarfs) | 10.9 [7.5–12.7] (78) | 21.5 [15–26] (252) | 34.8 [28–44] (451) | 56.5 [47–70] (382) |
| 4–8 (3,100 K) | 9.5 [6.1–12] (129) | 17.7 [12–23] (513) | 29.4 [21–39] (835) | 45.8 [31–59] (792) |
| 8–12 (4,600 K) | 8.2 [4.4–11] (30) | 11.8 [7.4–16] (152) | 19.7 [11–26] (272) | 28.5 [14–39] (435) |
| 12–20 (5,800–6,900 K) | 4.2 [0.49–9.8] (162) | 5.8 [0.45–10] (663) | 6.9 [0.57–14] (1,701) | 8.4 [0.63–22] (2,532) |
| 20–40 (7,700 K) | 1.5 [0.42–8.9] (50) | 0.61 [0.39–5.5] (163) | 0.64 [0.42–3.6] (368) | 0.80 [0.41–119] (275) |

**The mass scale decides what most stars look like.** The page draws temperature, light and the habitable zone from m/12 (`starPortrait.ts:30-34`, `systems/star.ts:5`), and `STELLAR.massRef` 12 gives a 10 Gyr life at m = 12. The yields use m × 8/35. The birth median is m = 12.4. Under m/12, 12% of births are above the Kraft break; under m × 8/35, 72% are. In the second case most stars become fast, spotless A stars while the page draws them yellow (re-run of the same table: the 4–8 bin stays at 5–6 d for 6.7 Gyr). The rule keys on the drawn temperature, so whatever sets the colour also sets the spin (question 1).

### 1c. Pulsars over time (three seeds pooled)

| t (s) | 300 | 600 | 900 | 1,200 | 1,500 | 1,800 | 2,100 | 2,400 |
|---|---|---|---|---|---|---|---|---|
| Neutron stars | 3 | 17 | 13 | 9 | 9 | 7 | 5 | 4 |
| Beaming | 1 | 0 | 1 | 0 | 0 | 2 | 1 | 0 |
| Recycled (mass > 4.2) | 0 | 0 | 0 | 0 | 0 | 2 | 2 | 0 |

A pulsar born at 0.11 s with B = 10^12.5 G crosses its 4.3 s death line after (4.3² − 0.11²) / 2e-14 s = 29 Myr, which is 10.5 game-s. So 0 to 2 beam at a time across three seeds (5% of samples), and the only lasting ones are recycled. Today the system view beams every neutron star with a hashed period (`stars.ts:196-233`, `sceneBodies.ts:129-130`). The honest default follows the data: beams only while on, their strength falling with log Ė toward the death line, and a quiet neutron star drawn as a dim blue-white point (question 3).

## 2. Black-hole accretion

- **Where meals happen.** Every hole meal passes through `absorb` (`accretion.ts:85-144`) before `mergeInto` (`:139`), the only caller of `mergeInto`. Jets take `(1 − retain)` of each meal as owed mass (`blackHoleJets/absorb.ts:38-60`) and fire at 4 Hz (`jet.ts:44-66`). At its cap a central hole vents the surplus to its hot halo, which is the quasar wind (`absorb.ts:124-162`, `quasarWind` from `quasar.ts:94-103`). Jets stop at the cap (`owedShare`, `absorb.ts:38-44`). A collapse leftover (`stellarEvolution.ts:184`) and the neutron-star-to-hole cap (`remnantLimits.ts:86-100`) also add hole mass, but they are births, not meals.
- **The EMA.** `holeFeed.rate[id]` decays as e^(−Δt/τ) and gains meal/τ, keyed by hole id, with τ = 2 game-s (5.6 Myr). It is read decayed, so there is no per-step system. It uses the gross meal from `absorb`, not the mass change, because jets and `ventSurplus` trim the mass. Meals come in grains, so the signal is lumpy: one 2.5 gas grain into a median hole (mass 150) gives λ ≈ 0.14 on its own. Meals that light the disc are gas, planets, comets, and stars when the hole is below `TDE.hillsMass` (400, `config.ts:297`), which is a tidal disruption. A swallowed white dwarf or neutron star does not light it. A hole merger sums both decayed rates. `holeFeed.lz` holds the signed angular momentum of the meals, so its sign is the disc's sense.
- **Eddington ratio.** λ = (Ṁ / M) · t_S with the Salpeter time t_S = 45 Myr = 16.2 game-s. Mass units cancel, so λ needs no hole-mass scale.

| t (s) | 900 | 1,200 | 1,500 | 1,800 | 2,100 | 2,400 |
|---|---|---|---|---|---|---|
| Holes (three seeds) | 13 | 21 | 25 | 25 | 25 | 25 |
| Feeding, λ > 1e-3 | 7 | 13 | 10 | 16 | 13 | 13 |
| λ > 0.01 / 0.1 / 1 | 5 / 5 / 1 | 12 / 7 / 1 | 5 / 2 / 0 | 6 / 4 / 0 | 8 / 4 / 0 | 6 / 1 / 0 |
| λ p50 / p90 of the feeding holes | 0.26 / 0.66 | 0.10 / 0.15 | 0.004 / 0.56 | 0.006 / 0.15 | 0.013 / 0.14 | 0.009 / 0.074 |
| At cap (quasar wind possible) / jet owed | 3 / 2 | 12 / 3 | 16 / 1 | 16 / 4 | 15 / 1 | 12 / 2 |

Meals in 3 × 40 min: 2,104 gas (mass 7,167), 704 stars (12,544, all tidal), 122 planets (mass 0), 10 white dwarfs and 6 neutron stars. The share of hole samples with λ > 1e-3 is 34%, 51%, 70% and 79% for τ = 1, 2, 5 and 10 s (n = 634). At τ = 2 about half the holes feed at any moment.

| Data | What the close-up shows |
|---|---|
| λ < 1e-4 | Shadow, a dim pale-gold photon ring and lensed background only. |
| 1e-4 ≤ λ < 0.01 | A faint, puffed, reddish flow (radiatively inefficient). |
| λ ≥ 0.01 | A thin disc: brightness ∝ log λ, inner temperature ∝ λ^(1/4), Doppler-boosted by g⁴ on the side turning toward you (sense from `lz`). |
| `blackHoleJet` within the last second (page event, with its real angle) | Two dim, narrow blue beams along the spin axis. |
| `holeState` 2 (at cap) and λ ≥ 0.01 | A faint outflow haze, the quasar wind. |
| Disc axis | The sim's jet axis, `hash32(seed, id)` · 2π + `jetPrecess` · epochTime (`jet.ts:25`), exported as one pure function for page and sim. The jet lies in the sim plane, so the disc is seen almost edge-on: inclination 80°. |

## 3. The young-star disc

- `src/features/starFormation/disc.ts` is galactic-disc star formation: settled gas in a rotating disc forms stars by a Toomre-like test (`disc.ts:110-145`). It is not a protoplanetary disc. Confirmed.
- **No new sim state.** The disc phase is derived from LB-64's data: `sysForming` bits (a giant slot forming means a gas disc; only rocky slots forming means a debris belt), the star's age against `protostarAge` (the sim's own accretion window, during which the protostar really is still taking gas), and the slot orbits for gaps. A disc-mass ledger only pays off once LB-64 part 2 lets the disc decide how many slots form. Nearby gas grains are 2.5 game masses (about 0.2 M☉ each on the m/12 scale), the mass of a star-forming clump, not of a disc, so they cannot size one.
- **How many at a time (formsAt emulated as in LB-64: giants log-uniform 0.36–3.6 s, rocky 3.6–36 s; three seeds):**

| t (s) | Stars | Protostars (age ≤ 5) | Gas disc (a giant forming) | Debris belt only | Empty systems (age < 36) |
|---|---|---|---|---|---|
| 300 | 990 | 18 | 1 | 63 | 25 |
| 1,200 | 2,194 | 5 | 0 | 32 | 7 |
| 2,400 | 3,686 | 5 | 0 | 46 | 10 |

A gas disc lasts 0.4–3.6 s at 1x, so at most about one exists per seed at any moment. Debris belts (10–20 per seed) are easy to find. Question 7.

## 4. Frame, saves and switches

| Item | Kind | Cost | Old save | Hashed |
|---|---|---|---|---|
| `Bodies.rot`, `Bodies.rotAge` | Float64 body columns, optional in `importState` with default 0 | 16 B per body in memory | 0, read as the default rule | no |
| `holeFeed` {rate, at, lz} | feature-state key, keyed by hole id | tens of holes | missing: the tolerant restore makes it fresh (list it in `missingFeatureState`, as metals does) | no |
| `FrameData.rot`, `rotAge` | Float32 columns, `.set` from the body columns | 8 B per body | protocol only | no |
| `FrameData.feed` | Float32: signed λ for holes (sign = disc sense), 0 otherwise; filled in the `fillHoleStates` loop | 4 B per body | protocol only | no |
| `PageState.view.self?: true` | optional page field, as `view.planet` was added (`format.ts:129`) | none | absent means no self close-up | no |

- **Switch.** None needed: the whole sim side is hash-neutral, so it lands on by default with no golden moving, in both feature lists. `?cosmos=0` stays bit-identical (the 15-file golden subset in section 7 covers `halos-off-golden`).
- **RULES_VERSION.** +1 with an identity migration, for two columns and one key. If it lands with LB-63's tracer, one bump covers both.
- **Cost not measured.** Sim speed pairs were not run; the added work is one O(N) scan per birth (est. 30 µs, under 0.1% of a step budget of 60–120 ms per sim-s).

## 5. Page architecture

**Anchor and drawer are separate axes.** The anchor says where the focus is: an orbit slot of a host (today), or a frame body. The drawer says how it is drawn: globe (planets, moons, rogues), star, remnant or hole. A rogue planet is a body anchor with a globe drawer: its PlanetSpec is `systemOfStar(seed, sysId).planets[rogueIdx]` (`release.ts:59`).

| Piece | Change | Where |
|---|---|---|
| `CloseBody` | `planetIndex: number \| null`; null means the body itself, as `TipBody` already does (`closeup.ts:268-272`). `tsc` with the widened type reports 16 errors in 7 files: `nextWorld` 4, `closeTargets` 3, `selectionControl` 3, `worldLookup` 2, `closeUp` 2, `parentMarker` 1, `focusResolver` 1. That is the reader count, and every fix is a branch. | `src/render/closeup.ts:109-113` |
| Self choice | `SelectionControl.chooseSelf()`; `bodyOfSelection` (`:132-134`) returns the self body when chosen. `planet` stays null, so the planet card branch is untouched. `selectStar`, `selectPlanet` and `clear` reset it. | `src/app/selectionControl.ts` (171 lines) |
| Gates | `selector.planet !== null` becomes `bodyOfSelection() !== null` in `inLock` (`closeUp.ts:170-172`), `zoomBy` (`:327`) and the compose gate (`drawPhase.ts:87`). `canDive` (`hudPhase.ts:122`) also allows neutron stars, holes, rogues and system-less white dwarfs. | |
| Ladder | Hosts (any star; a white dwarf with `sysId` ≥ 0): Enter dives to the system stop as today (`cameraControl.ts:359-367`), then Enter, the card button or a double-click on the star goes to close. A self body has no family stop: `diveStop` and `backStop` (`closeup.ts:208-217`) take a `self` flag. Lone stars (no visible planets) keep both stops, so one rule covers every star and the system stop is where the card says "no planets". Non-hosts (neutron star, hole, rogue, white dwarf without a system): Enter glides straight to close from any zoom (`startClose` already sizes long glides, `closeUp.ts:233-248`). | `src/app/closeSelf.ts` (new, about 120 lines), called from `closeUp.ts` |
| Exit | Esc and Backspace: a host goes back to `systemFrameZoom(spec)`; a non-host goes to `systemViewZoom()` (`camera.ts:134-140`), then to the return point. The lost-body exit (`cameraPhase.ts:33-36`) is unchanged. | |
| Framing and fill | `CloseTargets.targetOf` (`closeTargets.ts:28-43`) returns a self target: basePx from the drawn size at Z0, and `ringOuter` from what must fit (`closeFillPx`, `closeup.ts:54-58`). Star: 0.42 of the short side (151 px at 640 × 360 art). Protostar: disc inner rim at 5 R*, so ringOuter 5 (33 px). Close pair (separation under 40 R*): both stars to scale. Wider pairs: the companion drawn as a bright disc at the frame edge in its orbital direction, scaled down. Hole: shadow 24 px, disc to 26 M. White dwarf: 10 px. Neutron star: a 2 px point with beams to the edge. | `closeTargets.ts` (68 lines) |
| Scene | `buildCloseScene` (`closeSceneBuild.ts:32`) dispatches on `planetIndex === null` to `buildSelfScene`. `CloseInput` gains `self?: SelfFocus` {kind, flags, mass, age, life, rot, rotAge, feed, pair, jetAt, jetAngle, forming}. `CloseActor.planetIndex` widens, and it gains `drawer`. `drawActor` (`closeSceneDraw.ts:154-174`) dispatches to `drawSelfActor`. | new `src/render/selfCloseBuild.ts` (about 150) and `selfCloseDraw.ts` (about 120) |
| Hide the focus body | In a self close-up, `drawBodies` skips the focused id, or the 5 px system-view core (`STAR_CORE_CAP_PX`, `stars.ts:47`) would draw over it. | `sceneBodies.ts` (150) |
| Hit-testing | `pickWithClose` (`pick.ts:116-153`): a self actor hits `{kind: 'body', index}`. Companion suns are not hittable. | `pick.ts` (248) |
| Resume | `view.self` is restored by a generalised `planetResume` (`planetResume.ts:44-58`), which falls back to the body unlocked if it is gone. | |
| Card | `card.setCloseUp` (`cardPhase.ts:108-110`) for the star branch, remnants, holes and rogues, with `closeButtonFor(stop)`. New lines: "Turns every 4.2 days (shown 43,200× faster)", "Young · spotted", "Forming planets · gas disc", "Pulsar · 0.31 s · fading", "Quiet neutron star", "Feeding · 3% of the Eddington limit · jets". | new `src/ui/selfCardLines.ts`; `cardPhase.ts` (182) gains about 20 lines |
| Help and legend | The Enter row (`helpData.ts:35`): "Dive in: the selected body, then its planet or moon, or the body itself". The close-up row (`:53`). The legend pulsar row (`legendData.ts:36`): "Neutron star · beams while young (pulsar)". | |
| Dev hooks | `closeSelf(id)`, `spinOf(id)` → {periodS, on}, `holeFeed(id)` → {lambda, sense}; `shownClose` includes self actors. | `devWiring.ts`, `dev/hooks.ts` |

File sizes: `closeUp.ts` is 382 and `cameraControl.ts` 405. All self logic goes into `closeSelf.ts`, so `closeUp.ts` gains about 25 lines and `cameraControl.ts` none. `bodies.ts` goes from 449 to 461 (467 with LB-63's `metal`).

## 6. Rendering per kind

Everything draws into the palette framebuffer with Bayer dither (`dither.ts`), at ART_SCALE 3, adding to `fb.emissive` for the bloom. Decorative parts (spot placement, cell texture, disc streaks, haze) stay dim and never look like bodies.

| Kind | Method | Data it reads | Cost (measured under load 12–13) |
|---|---|---|---|
| Star | Geometry table per radius (latitude, longitude, μ), built once. A 384 × 192 equirectangular map of convection cells and spots, rebuilt only when activity changes. Per frame: longitude + phase → map → linear limb darkening I = 1 − u(1 − μ), u from 0.85 (cool) to 0.3 (hot); gravity darkening and an oblate outline for fast rotators (R_eq/R_pole = 1 + ω²/2); a 4-colour ramp by temperature from `RAMP.star`; spots in `maroon` and `rust`. | Temperature (drawn scale), rotation phase from the period, spot cover from the Rossby number Ro = P / τ_c (f ≈ 0.003 (Ro☉/Ro)², saturating at 0.2 below Ro 0.1; none above the Kraft break), cell size ∝ H_p/R ∝ T R / M (dwarfs about 0.02 R; giants 0.25 R). | 2.0–2.5 ms per re-rendered frame at R = 151 (n = 50 frames), against 3.4 ms for `CloseGlobe` re-rendering at R = 151 and 0.15 ms for its cached blit, in the same process. Cache on the rotation quantum, as the globe does (`closeGlobeKey.ts`). |
| Giant | Same, with 3–4 large cells, strong limb darkening and a slow boil (map cross-fade every few seconds). | `Flag.Giant`, fuel for the swell | same |
| Protostar | Star at 33 px, plus a flared disc: an inclined ellipse from the inner rim at 5 R* outward, a dark midplane lane across the star, the lit upper surface, and dim gaps at each forming giant's slot (radius compressed). Debris phase: one or two thin, faint belts. | age, `sysForming`, slot orbits | est. under 1 ms (an ellipse fill) |
| Pair | Close pair: both stars to scale, the companion lit and lighting (`companionLightFor`, `closeSceneDraw.ts:35-41`). `accreting` stage: a stream to a small disc around the white dwarf. Common envelope: a shared orange haze. | pair columns | as the star, plus under 0.3 ms (est.) |
| White dwarf | A 10 px disc, colour by cooling age (the `hostLight` white-dwarf branch, `habitability.ts:60-63`), weak limb darkening, no spots. | age, mass | 0.01 ms |
| Neutron star | A 2 px blue-white point; while on, two beams sweeping at the real period when P ≥ 0.25 s, or a steady flickering double cone when faster. Beam strength from log Ė down to the death line. Quiet: point only, with a faint thermal glow. | `rot`, `rotAge`, mass | est. under 0.1 ms |
| Black hole | Photon orbits u'' = 3u² − u integrated once, 720 impact parameters: 7 ms at startup, done once. A per-pixel table in a disc-aligned frame, built per size, gives the first three disc-plane crossings (the Luminet 1979 method) with radius, azimuth and redshift g = √(1 − 3/r) / (1 + sense · Ω · b cos ψ sin i). Per frame: rotate into the table by the jet angle, shade the first crossing with F(r) g⁴ (F ∝ (1 − √(6/r)) / r³) and colour by g. **Background lensing (production method):** forward-map point sources, not pixels. Each starfield star and each drawn body core within the lens radius goes through the 1D radial map ρ_src(ρ) = ρ − sDα(ρ/s), with D = 25 M and a taper past the lens radius, and is plotted at both images (outer primary; inner secondary on the opposite side, dimmer). A source near the line of sight smears into an Einstein arc. Fills (dust, glows, haze) are not remapped, only cut by the shadow. The prototype gathers framebuffer pixels instead, and that scrambles ordered dither into a noisy disc with a visible edge (`hole-quiet.png`). It also cannot bend the soft RGBA cloud and haze layer, which `present.ts` composites later. Forward-mapping a few hundred points costs under 0.1 ms (est.) and removes the per-pixel gather. The photon ring is a 1 px pale-gold ring (decision 2026-11-19), brighter when feeding. | λ and sense (`feed`), jet events and angle, `holeState` | Shadow 24 px, table 261 px square: build 7 ms, frame 1.7 (quiet), 2.5 (feeding), 2.8 ms (jets). Shadow 32 px, 345 px square: 3.4–5.1 ms per frame, too dear. Precomputing the table in screen space per 1° of jet angle would drop the per-pixel rotation (est. −30%). |
| Rogue planet | The existing globe (`CloseGlobe`) with no host sun: a dim ambient light from the galaxy background, ice for any water (frozen within a fraction of a game-s of release), and no clouds. | spec via sysId and rogueIdx, age since release | as a planet |

Pictures: `tmp/lb77/shots/star-sunlike.png`, `star-young-k.png`, `star-giant.png`, `star-hot-fast.png`, `white-dwarf.png`, and `hole-quiet.png`, `hole-feeding.png` and `hole-quasar-jets.png` (hole framing as recommended: shadow 24 px, table 261 px, over a test starfield with a dithered haze). The disc table is exactly mirror-symmetric (0 of 68,121 pixels differ under x → −x; radius even, Doppler term odd). So the lopsided silhouette comes only from g⁴ and the jet-angle turn. Its large lower arch is the far side of the disc, lensed: weak-field u = sin φ / b + (1 − cos φ)² / b² puts far-side crossings inside 26 M out to b ≈ 12.5 M, which matches the arch.

Open render defects:
- The pixel-gather lens scrambles dither (replaced by the point method above).
- The receding side ends in a hard edge at the `lum < 0.04` cut, the notch in `hole-feeding.png`. Fix: dither the fade below the cut.
- The ring breaks where the table holds disc crossings while not feeding.
- The jet draws over the near side of the disc.
- The table is not yet checked against a direct ray trace (a test in section 7).

**Display clock.** The planet close-up already uses a display clock (days of 30–240 s, `surface/rotation.ts:4-13`). Stars use one linear factor, 43,200× (one day of rotation per 2 s on screen, the Sun 50 s), with a floor of 2 s per turn so the surface never strobes (about 20 px per frame at R = 151 would). The card always gives the real period and says when the floor applies. Pulsars run at real time: an on pulsar turns in 0.1–4 s, which is visible as it is.

## 7. Pins and tests

| Pin or test | Moves? | Why |
|---|---|---|
| `DEFAULT_GOLDEN`, `HALOS_OFF_GOLDEN`, `SIM_FINGERPRINT`, `default-universe-golden`, `golden-universe`, `names-events-golden`, `seed2-baseline`, `determinism`, `resume-exact` | no | hash-neutral (section 4) and measured: see the golden subset result below the table. |
| `save-components` (`BODY_COLUMNS`, `PINNED_RULES_VERSION`, `save-components.test.ts:7-8`) | yes, 3 cases (default cosmos, legacy, galaxy A) | + `rot`, `rotAge`; 2 → 3 (or 4). The `holeFeed` key moved no pin. |
| `rules: 2` literals (`save-boot.test.ts:106-107`, `universe-file.test.ts:84`) | yes | the bump |
| Help CONTROLS FNV 4188749451, LEGEND FNV 1270403003 (`cosmos-opening.test.ts:316-317`); `help-dialog` counts | yes | Enter, close-up and pulsar rows |
| `closeup-ui` help rows (`closeup-ui.test.ts:226-228`) | yes | close-up row text |
| `cosmos-render`, `zoom-lod`, `cosmos-fate-ui` pixel checksums | only if a neutron star is in view | the system-view pulsar follows its real period and state |
| `cosmos-opening` pixels | no | no neutron star before first light |
| Globe digests (`close-globe.test.ts:325`) | no | `CloseGlobe` unchanged; rogue light goes through a new option |
| Settings exact match | no | no new setting |

**Golden subset result, prototype installed (`LONG_GOLDEN=1`, 15 files, 91 tests, 700 s).** The files were `default-universe-golden`, `halos-off-golden`, `galaxy-a-resume`, `golden-universe`, `determinism`, `late-resume`, `names-events-golden`, `planet-resume`, `resume-exact`, `save-boot`, `save-components`, `save-startup`, `save-tolerant`, `seed2-baseline` and `universe-file`. 88 passed. The only 3 failures were the expected `save-components` body-column pins, one per feature list. No golden, determinism or resume test moved, and the legacy universe stayed bit-identical. The `rules: 2` literals pass because the prototype does not bump RULES_VERSION.

New tests:
- the spin rule: a Sun at 25 d at 1,655 s; white dwarfs at 1–2 d; a 0.11 s pulsar off after about 10.5 s; the breakup cap; recycling stops at equilibrium;
- hash neutrality: default against `disable: ['stellarSpin']`, equal at 120 s;
- resume of `rot`, `rotAge` and `holeFeed` (`bodyStateHash` covers none of them);
- the old fixtures (`save-tolerant`) load with the default rule;
- the ladder for host, lone star and non-host, Esc, resume and pick (`closeup-ui`, `resume-page`);
- the hole table against a direct geodesic integration at 20 pixels;
- star and hole timing at close-up size, rerun alone before a failure counts.

## 8. Build order

| # | Patch | Files (owner) | Waits for | Conflicts |
|---|---|---|---|---|
| 1 | Spin rule and hole feed (sim) | `bodies.ts`, new `systems/spin.ts`, new `features/stellarSpin.ts`, one line in `accretion.ts` (`absorb`), four lines in `stellarEvolution.ts` (`collapse`, `pairSupernova`), `gameRegion.ts`, `save/format.ts`, `save-components` pin | LB-63 tracer, LB-64 sim step | `bodies.ts` (metal column), `stellarEvolution.ts` and `absorb` (metal hooks on the same lines), `gameRegion.ts` installs: textual merges only |
| 2 | Frame columns | `worker/protocol.ts`, `worker/frameData.ts`, the jet-angle export | 1, LB-64 `sysForming`, LB-63 `z` | same column list and fill loop |
| 3 | Focus plumbing | `closeup.ts`, `selectionControl.ts`, new `closeSelf.ts`, `closeUp.ts`, `closeTargets.ts`, `drawPhase.ts`, `hudPhase.ts`, `pick.ts`, `sceneBodies.ts`, `planetResume.ts`, `format.ts` (page field), the 7 reader files | 2 (can start on stubs) | LB-64 card and close-up files: after LB-64 |
| 4a | Star, giant, pair, protostar drawers | new `closeStar.ts`, `closeDisc.ts`, `closePair.ts`, `selfCloseBuild.ts`, `selfCloseDraw.ts` | 3's scene dispatch | none |
| 4b | White dwarf and neutron star, plus the system-view pulsar | new `closeRemnant.ts`, `stars.ts`, `legendData.ts` | 3 | parallel with 4a and 4c |
| 4c | Hole | new `closeHoleLens.ts` and `closeHole.ts` (split the 292-line prototype) | 3 | parallel |
| 4d | Rogue | the light option in the globe path, `selfCloseBuild.ts` branch | 3 and 4a's dispatch file | parallel after 4a lands |
| 5 | Card, help, hooks and re-pins | new `selfCardLines.ts`, `cardPhase.ts`, `helpData.ts`, dev hooks, the pins in section 7 | 4 | none |
| 6 | Performance pass | | 5 | |

4a to 4c own separate files and can run in parallel.

## 9. Questions for the owner (defaults in use)

1. **Mass scale for spin and looks.** Default: key spin on the temperature the page already draws (m/12), so the close-up matches the dot. Under m × 8/35, 72% of births would be fast, spotless A stars drawn yellow.
2. **Visible rotation.** Default: one factor, 43,200× (one day per 2 s), a 2 s floor, and the real period on the card. Alternative: a square-root compression that keeps every star distinct, but is not linear.
3. **Pulsars fade honestly.** Each beams for about 10 game-s, so 0–2 beam at a time across three seeds. Default: yes, and the system view follows: a quiet neutron star is a dim point, and the legend row changes.
4. **Neutron-star field.** Default: one value, 10^12.5 G, with no seeded spread. A log-normal spread (σ 0.55 dex) would vary lifetimes from about 3 to 35 game-s.
5. **Birth spin from the parent gas's coherence.** Default: yes. It gives the observed 4-day median with no tuning.
6. **Disc memory.** Default: τ = 2 game-s, so about half the holes are lit at a time.
7. **Protostar discs are rare and short:** 0.4–3.6 s at 1x, at most about one per seed. Default: honest. The card offers "the youngest star", and the focus clock (decision 2026-11-21) slows young discs when it lands.
8. **Ladder.** Default: every star has two stops (system, then the star); bodies that host nothing go straight to close.
9. **Hole view.** Default: nearly edge-on (80°) from the in-plane jet, with the shadow framed at 24 px so the lensed field and disc fit.
10. **Spin cleanup.** The dead hashed `spin` and `tilt` columns could leave the hash at the next grouped re-pin. Default: leave them until then.
