# Rare worlds and objects within real physics (LB-144): study

No repo files changed. Paths are under `/Users/capynq/github/life-born/src`. Task card: `tasks/LB-144-rare-worlds-and-objects-within-real-physics.md` (empty backlog card).

## Summary

- Much of the "rare" list already happens in the sim but is not named or shown: brown-dwarf-mass "stars" (drawn and called red dwarfs), worlds with two suns (95 planets in the late save), worlds of dead suns (34), lava and ultra-short-period worlds (43 and 79), runaway stars, wandering holes, novae. Showing them is the cheapest win and moves no golden.
- The hard walls today: planet eccentricity 0.4, rings 2.35 planet radii, no backward orbits, no massive stars (largest birth ever in the late save is 23.8 game mass, about 2 Suns), and star mergers leave no star (0 merged stars from 53 mergers in the late save).
- One physics fault found: a moon can outweigh its planet (167 of 4,796 moons in the late save). Fix it in the same wave.
- J1407 b is honestly not a confirmed planet: the best current reading is a free-floating substellar object with a disc. "Even bigger" is allowed by physics on a wide orbit: a stable ring of 2 AU around a 10 Jupiter-mass world at 30 AU, three times J1407 b.
- Giant planets are already very rare in the game (21 to 46 gas giants among about 4,700 planets), so ring rules can be generous to giants and still be rare.
- Recommended rule of thumb: about 1 host in 100 carries something rare, about 1 in 1,000 something great. In the saves (1,300 to 2,800 hosts) that is 13 to 28 rare and 1 to 3 great per universe.
- Rare things need a way to be found (a "Rare" list in the finder, one toast per kind per universe), or the player will not meet them.

Source marks used below: **[w]** checked by web search this session; **[r]** from my own knowledge, not re-checked. Check [r] numbers before they go into card text.

---

## 1. What generation can make today

Limit type: **P** real physics, **C** a choice, **D** drawing limit, **S** speed limit.

### 1.1 Planets, moons, rings, belts

| Thing | Today | Where | Type |
|---|---|---|---|
| Planets per star | 15% none, else 1 to 8 (weights 2,4,8,12,12,8,4,2) | `systems/generate.ts:11-12,69-81` | C |
| Distance | first 0.03 to 0.25 x, each next x1.4 to 2.2; 1 x = 2.7 AU; widest about 62 x (170 AU) | `generate.ts:13-14`, `constants.ts:2` | C |
| Eccentricity | 0 to 0.15; 5% 0.15 to 0.4; hot Jupiter x0.15, ultra-short x0.1 | `generate.ts:15-17`, `variety.ts:20,25` | C |
| Orbit direction | all the same way | `systems/kepler.ts:44-66` | C |
| Orbit changes after birth | none: a slot is present, stripped, engulfed or never formed | `systems/lost.ts:62-69` | C |
| Kinds | rocky, icy, gas giant, ice giant, sub-Neptune, hot Jupiter; 13 classes from light | `systems/types.ts`, `classify.ts:80-127` | C/P |
| Mass (Earths) | rocky 0.05-8, icy 0.1-5, gas 30-3000, ice 8-30, sub-N 2-15, hot J 100-1000 | `generate.ts:23-30` | C; top 9.4 Jupiters, under 13 (P) |
| Radius (Earths) | rocky m^0.27 (max 1.75), sub-N 2 to 4.05, gas max 12.3, hot J x1.3 (max 16) | `generate.ts:132-148` | C; no puffs, no iron worlds |
| Hot Jupiter | 2% of slot 0, thinned by metals and host mass to about 0.7% of Suns; clears inside 0.15 x | `variety.ts:16-23`, `formation.ts:19-21,57-63` | P |
| Ultra-short period | 5% of rocky slot 0, x 0.003-0.03 (0.008-0.08 AU) | `variety.ts:24-25` | P |
| Metals gate | no solids below the Johnson & Li threshold; giant chance falls 10x per dex | `formation.ts:10-64` | P |
| Formation time | giants 0.36-3.6 game-s after birth, rocks 3.6-36 (1 Gyr = 360 s) | `formation.ts:6-7` | P |
| Tilt | 0 to 40 degrees | `surface/season.ts:3-9` | C |
| Day | free 30-240 game-s rocky, 18-32 gas; locked or 3:2 near the star | `surface/rotation.ts`, `classify.ts:66-71` | P/C |
| Moons | giants 0-6, others 0-2; radius 0.1-0.6 Earth; e up to 0.05; hot J none | `generate.ts:36-41,101-107,117-130` | C. **A moon may outweigh its planet (not P)** |
| Moon distance | xm 0.02-0.15 is drawing spacing, not a Hill radius; capped at 0.35 of the orbit gap | `generate.ts:39`, `render/planetGeometry.ts` | D |
| Rings | gas 55%, ice giant 35%, others 2%, hot J and sub-N none; inner 1.25-1.5, outer at most 2.35 radii; one gap; view tilt 0.7-1.2 rad | `surface/rings.ts:18-60` | C/D (inside Roche is P) |
| Drawn size | 1 to 6 art px on the map, x1.5 where there is room | `render/planetGeometry.ts`, `planetSize.ts` | D |
| Belts | asteroid 20-45 dots only if the spec has a gas giant at x 1-2; Kuiper 24-48 dots at 1.3-2 x outer | `generate.ts:43-48,153-176` | C/D |

### 1.2 Small bodies, wandering worlds, gas

| Thing | Today | Where | Type |
|---|---|---|---|
| Comets | `Kind.Comet` exists but nothing spawns it; comets are the impact schedule and a drawn parabola, prograde or backward, perihelion 0.05-0.9 of the target distance | `systems/bombardment.ts`, `systems/comet.ts:4-10` | C |
| Wandering worlds | a stripped planet becomes a body; at most 160; 4,841 spawned and 4,805 absorbed in the late save | `features/planetSystems/release.ts`, `config.ts:261-273` | S/C |
| Gas clouds | dust bodies (cap 2,500, ejecta 0.25-2 mass each); death clouds in 7 shapes, at most 40 lingering | `config.ts:19,110-116`, `render/deathShape.ts` | S/D |

### 1.3 Stars, pairs, remnants, galaxies

12 game mass = 1 Sun.

| Thing | Today | Where | Type |
|---|---|---|---|
| Birth mass | ignition at 12; assembled stars draw 2.5-40 (0.2-3.3 Suns), Salpeter 2.35 | `config.ts:23-34,166-182` | C |
| Under-gathered clumps | a short assembly still becomes a "star", down to 0.25 mass (0.02 Sun): 42 single ones in the late save | `starFormation/assembly.ts:70-103`, `disc.ts:128-144` | **not P: below 0.075 Sun nothing fuses hydrogen** |
| Size and colour | clamped 0.1-3 Suns; light clamped 0.08-60; disc 2.5-5.5 px | `systems/star.ts:13-19,34-52`, `render/star.constants.ts` | D |
| Lifetime and giant | 3600 x (m/12)^-2.5 game-s, min 20; giant from 90% of fuel | `config.ts:130-151` | P/C |
| Fate | under 35: white dwarf; 35-60: neutron star; 60+: hole of 0.35 m | `stellarEvolution.ts:59-73` | C (compressed masses) |
| Remnant limits | white dwarf over 4.2 explodes; neutron star over 7 collapses | `remnantLimits.ts:122-150` | P idea, game scale |
| Star-star merger | only nearly at rest; 50% leaves as wind and the rest as dust, so no merged star | `accretion.ts:256-310` | **C; real mergers keep most of the mass** |
| Star + remnant contact | no rule for star with white dwarf or neutron star | `accretion.ts:335-358` | C |
| Metals | per body; tiers pristine to metal-rich | `features/metals`, `systems/metallicity.ts` | P |
| Rotation | cool 1-10 days; hot 10-60% of break-up; meals spin up to break-up; close-up flattens by spin | `systems/spin.ts`, `render/closeStarLook.ts:68` | P |
| Pairs | 25-70% by mass; mass ratio 0.2-1; close 0.02-0.12 x (no eccentricity), mid 1-30, wide 60-400; e to 0.6 | `config.ts:201-225`, `systems/binary.ts` | P/C |
| Pair life | common envelope, mass transfer, nova, type Ia, runaway | `features/binaries.ts` | P |
| Planets in pairs | round one star inside 0.3 a(1-e), round both beyond 3 a(1+e) | `binary.ts:147-156` | P |
| Brown dwarfs | no kind, no name | - | missing |
| Neutron stars | newborn, pulsar, spun up, magnetar (progenitor 50+), old | `render/remnantBook.ts` | done |
| Black holes | quiet, sipping, feeding, jets, torn star; quasar; merging holes | `remnantBook.ts`, `features/blackHoleJets`, `smbh.ts` | done; no hole with a companion |
| Galaxies | disc, spiral, barred, elliptical, irregular; dwarf under 20 stars, giant over 80; tides; at most 16 halos | `galaxies/morphology.ts`, `render/galaxyForm.constants.ts`, `config.ts:227-237` | C/S |

---

## 2. Measured counts (four of the saves, plus space-age which matches city-age)

Read from the save files with `scratchpad/rare/count.ts`, `extra.ts`, `bd.ts`, `led.ts`. The saves are rules 20 (the tree is 21) and have synthetic early history, so treat them as scale, not as pins.

| Count | settled-war (37 min) | resettled (75 min) | city-age (98 min) | late (98 min) |
|---|---|---|---|---|
| Stars | 1,274 | 2,227 | 2,669 | 2,668 |
| Hosts with a system record | 1,336 | 2,407 | 2,831 | 2,830 |
| Hosts with a planet | 897 | 1,608 | 1,829 | 1,829 |
| Planets | 2,820 | 4,674 | 4,776 | 4,773 |
| of them rocky / sub-Neptune | 1,964 / 761 | 3,221 / 1,375 | 3,349 / 1,376 | 3,346 / 1,376 |
| gas giants / hot Jupiters / ice giants | 46 / 4 / 1 | 39 / 8 / 1 | 21 / 8 / 0 | 21 / 8 / 0 |
| Moons (heavier than planet) | 2,892 (79) | 4,724 (150) | 4,796 (167) | 4,791 (167) |
| Ringed planets (gas giants) | 58 (24) | 87 (20) | 77 (10) | 77 (10) |
| Planets with e over 0.3 | 66 | 90 | 101 | 101 |
| Lava / ultra-short rocky | 92 / 43 | 60 / 73 | 43 / 79 | 43 / 79 |
| Pairs (close) | 530 (85) | 894 (141) | 1,042 (125) | 1,042 (125) |
| Planets round both stars | 105 | 129 | 95 | 95 |
| Single stars under 0.075 Sun | 2 | 10 | 42 | 42 |
| Pair members under 0.075 Sun | 23 | 82 | 102 | 102 |
| Heaviest star now (Suns) | 4.98 | 2.24 | 1.63 | 1.63 |
| White dwarfs (hosts with planets left: planets) | 62 (18) | 180 (32) | 162 (34) | 162 (34) |
| Neutron stars / black holes | 1 / 6 | 1 / 3 | 0 / 5 | 0 / 5 |
| Wandering worlds now | 63 | 48 | 37 | 36 |
| Star mergers / supernovae so far | 31 / 24 | 52 / 43 | 53 / 31 | 53 / 31 |
| Planets stripped by a passing star so far | 946 | 3,142 | 4,543 | 4,542 |

Late save also: 994 novae, 38 common envelopes, 7 type Ia, 14 runaways; largest birth ever 23.8 mass.

Note: "a normal universe of some hundred systems" is the first quarter hour or so; by 37 minutes there are already 1,300 hosts.

---

## 3. What physics allows at most (the fences)

| Rule | Limit | Use in game |
|---|---|---|
| Hill radius | R_H = a(1-e)(m/3M)^(1/3) | largest moon or ring orbit |
| Ring stability | forward-turning discs lose what is beyond 0.45 R_H **[w]**; backward discs survive further (about 0.9 R_H **[r]**) | ring outer = 0.45 R_H, or 0.9 if backward |
| Roche limit | about 2.4 planet radii for icy debris **[r]** | old permanent rings live inside; a wider disc is young and turns into moons |
| Spin break-up | omega^2 = 8GM/27R^3 (in `spin.ts`); equator at most 1.5 x the pole **[w]** | oblate stars and planets |
| Deuterium limit | about 13 Jupiter masses (4,100 Earths) **[r]** | above it: brown dwarf, not planet |
| Hydrogen limit | about 0.075 Sun (0.9 game mass) **[r]** | below it: brown dwarf, not star |
| Eddington | caps a star near 150-300 Suns and a hole's feeding rate **[r]** | top of any massive tail |
| White dwarf / neutron star | 1.4 / about 2.3 Suns **[r]** | game has its own compressed scale |
| Orbit packing | neighbours need about 3.5 mutual Hill radii, chains about 10 **[r]** | a very eccentric world must have cleared its neighbours |
| Trojans | stable only if the big pair's mass ratio exceeds 25 **[r]** | only round giants of stars |
| Pair zones | already in `binary.ts` | keep |
| Tidal locking | already in `classify.ts` | keep |

---

## 4. J1407 b, honestly

- 2012 to 2015: a 56-day deep and structured dimming of the young star V1400 Centauri was read as a companion with at least 37 rings out to about 0.6 AU (90 million km), about 100 lunar masses of material, with a gap possibly swept by a moon under 0.8 Earth masses **[w]**.
- No second eclipse has been seen, neither since nor on old photographic plates **[w]**.
- If bound, the fitted orbit is 14-17 years with e about 0.72-0.78 **[w]**. A forward-turning disc that wide cannot survive the closest approach: beyond 0.45 R_H it is stripped. A backward disc survives only with a companion of 60-100 Jupiter masses, which is a brown dwarf **[w]** (Rieder & Kenworthy 2016).
- Mass estimates were narrowed to 5-20 Jupiter masses, and the leading reading now is a free-floating substellar object with a protoplanetary-like disc that happened to cross the star; an ALMA source seen once was not found again **[w]**. It is not settled.
- So the game may show both, and say which: "a wandering giant with a disc" (best reading) and "a young giant with a great ring system" (the original idea, which physics allows).

What "even bigger" can mean (stable forward ring = 0.45 R_H, circular orbit, Sun-like star):

| World | Orbit | Hill radius | Stable ring radius | Against J1407 b (0.6 AU) |
|---|---|---|---|---|
| Saturn (real main rings 0.0009 AU) | 9.5 AU | 0.44 AU | 0.2 AU | 1/3 |
| 10 Jupiters | 8 AU | 1.2 AU | 0.5 AU | about the same |
| 10 Jupiters | 30 AU | 4.4 AU | 2.0 AU | 3x |
| 60 Jupiters (brown dwarf) | 100 AU | 27 AU | 12 AU | 20x |
| Wandering giant | none | set only by passing stars | 1 AU and more (brown-dwarf discs reach tens of AU **[r]**) | 2x and up |

In the game 1 AU is far bigger than a drawn planet, so the drawn ring is capped by the room to the next orbit (as moons are, 0.35 of the gap). The card states the true width.

---

## 5. Catalogue

Status: **seen**, **inferred**, **candidate**, **theory**. Real frequency is rough.

### Planets, moons, wandering worlds

| # | Thing | Real numbers | How rare | Status |
|---|---|---|---|---|
| 1 | Great ring systems (J1407 b) | section 4 | one case | candidate |
| 2 | Super-puff (Kepler-51 d) | 0.046 g/cm3 **[w]**, about 9 Earth radii **[r]**; rings tilted to us are one explanation **[r]** | a handful known | seen |
| 3 | Ultra-hot Jupiter (KELT-9 b) | dayside about 4,000-4,600 K **[w]**, hotter than many stars | under 1 in 1,000 stars **[r]** | seen |
| 4 | Lava and ultra-short-period worlds | period under 1 day; about 1 in 200 Sun-like stars, 1.1% of red dwarfs **[w]** | uncommon | seen |
| 5 | Stripped giant core (TOI-849 b) | 39 Earth masses, smaller than Neptune, 18.4 h **[w]** | very rare | seen; origin inferred |
| 6 | World losing its air as a tail (WASP-107 b) | helium tail seen to about 7 planet radii **[w]** | several known | seen |
| 7 | Crumbling rock world with a dust tail (KIC 12557548 b) **[r]** | period 16 h | about 3 known | seen |
| 8 | Egg-shaped world near Roche (WASP-12 b) | tidally stretched, spiralling in **[w]** | few | seen |
| 9 | Very eccentric world (HD 80606 b) | e 0.93, 112 days, 3.9 Jupiters **[w]** | e over 0.8: well under 1% **[r]** | seen |
| 10 | Backward orbit (WASP-17 b, HAT-P-7 b) **[r]** | a good share of hot Jupiters are tilted, some backward | among hot Jupiters | seen |
| 11 | Resonant chain (TOI-178, TRAPPIST-1) **[r]** | 5-7 worlds in simple period ratios | about 1% of multi-planet systems | seen |
| 12 | Trojans | Jupiter has thousands **[r]**; no Trojan planet confirmed | swarms common, planet never | swarm seen; planet candidate |
| 13 | Planets round both stars (Kepler-16) **[r]** | dozens known | rare | seen |
| 14 | Pulsar planets (PSR B1257+12) | 0.02, 4 and 4 Earth masses **[w]** | a handful **[w]** | seen |
| 15 | Giant round a white dwarf (WD 1856+534 b) **[r]** | 1.4 days, planet 7x wider than its star | very rare | seen |
| 16 | Shredded world round a white dwarf (WD 1145+017) **[r]**; dust on 25-50% of white dwarfs' spectra | debris transits | discs uncommon | seen |
| 17 | Diamond world (PSR J1719-1438 b) **[r]** | a stripped white dwarf of about 1 Jupiter mass, 2.2 h | one-off | inferred |
| 18 | Iron world (GJ 367 b) **[r]** | about 10 g/cm3 | rare | seen |
| 19 | Ocean world / carbon world | water-rich sub-Neptunes; carbon needs C/O over 0.8 **[r]** | unknown | candidate / theory |
| 20 | Double planet; binary wandering worlds | Pluto-Charon 8:1 by mass; JWST Orion pairs disputed **[r]** | unknown | candidate |
| 21 | Wandering worlds | upper limit 0.25 Jupiter-mass per star (2017); about 2 Neptune-mass per star claimed (2025) **[w]** | common | seen (microlensing) |

### Stars and gas

| # | Thing | Real numbers | How rare | Status |
|---|---|---|---|---|
| 22 | Brown dwarf | 13-75 Jupiters; 1 per 2 to 5 stars **[w]** | common | seen |
| 23 | Flattened fast star, Be disc (Achernar) | axis ratio about 1.4-1.56 **[w]** | many hot stars spin fast | seen |
| 24 | Hypergiant (UY Scuti) | about 1,700 Sun radii **[r]** | a few dozen per galaxy | seen |
| 25 | Wolf-Rayet | 20+ Suns born, losing its outer layers; about 700 known here **[r]** | 1 in 100 million | seen |
| 26 | Carbon star | cool red giant with soot | common among late giants **[r]** | seen |
| 27 | Contact pair (W UMa) | periods under 1 day; about 1 in 500 stars **[r]** | uncommon | seen |
| 28 | Blue straggler (merged or fed star) | in most old clusters **[r]** | few per cluster | seen |
| 29 | Runaway and hypervelocity star | S5-HVS1 about 1,700 km/s **[r]** | runaways common among heavy stars | seen |
| 30 | Dimming star (Tabby's, KIC 8462852) | irregular dips up to 22% **[r]**, dust | one famous case | seen; cause inferred (dust) |
| 31 | Dust-shrouded giant; bow shock of a runaway (zeta Oph) **[r]** | | uncommon | seen |
| 32 | Thorne-Zytkow object (neutron star inside a giant) | HV 2112, disputed **[w]** | unknown | theory, weak candidate |
| 33 | Quark or strange star | no confirmed case **[r]** | unknown | theory |

### Holes and galaxies

| # | Thing | Real numbers | How rare | Status |
|---|---|---|---|---|
| 34 | Quiet hole with a star (Gaia BH1) | about 9.6 Suns, 186 days **[r]** | few known | seen |
| 35 | Intermediate hole (Omega Centauri) | at least 8,200 Suns **[w]** | very few | inferred, strong |
| 36 | Lone wandering hole (OGLE-2011-BLG-0462) | about 7 Suns **[r]** | many expected, 1 found | seen (lensing) |
| 37 | Quasar, jets, torn star | | | already in game |
| 38 | Ring galaxy (Cartwheel) | head-on pass | under 1 in 1,000 **[r]** | seen |
| 39 | Polar-ring galaxy | ring over the poles | about 0.5% of lens-shaped galaxies **[r]** | seen |
| 40 | Jellyfish galaxy | gas tails; up to about 30% of star-forming members in rich clusters **[w]** | common in clusters only | seen |

---

## 6. Fit with the game

Speed: "none" = page or generator only. Cost words: S small, M medium, L large.

| Thing | Cause already in the sim | Needs | Drawing with existing parts | Speed | Life or civs | Size |
|---|---|---|---|---|---|---|
| Brown dwarf | under-gathered clump (real formation story), drained donors | name, look, card; no hydrogen glow; rule for light | star disc + gas-giant bands (`deck*`) | none | its planets are cold: under-ice life round a "failed star" | S |
| Great ring, young disc | giant's age since `formsAt` | salted disc size from Hill radius; fade age (lightened: 100-300 game-s, real life is under 30 Myr = 11 s); or lasting salted | `ringLook`, `ringPass`; needs a wide flat-ellipse path past about 5 radii | none | moons under the disc; a sky that civs would read (card line) | M |
| Wandering giant with disc | wandering worlds | salted draw on a rogue giant, plus a rare born-alone one (almost all rogues here are rock or sub-Neptune) | rogue + ring; dims a star it passes | none | under-ice life on its moon later | M |
| Super-puff | young sub-Neptune far from its star | radius draw only; fades with age | deck globe, pale | none | no | S |
| World with a tail | sub-Neptune or hot J close in, star age and light | page rule: flux x age | `cometTails.ts` | none | no | S-M |
| Stripped core | same, finished | spec or age rule; heavy bare rock | barren/lava surface | none | no air; mining outpost flavour | S |
| Ultra-hot, lava, crumbling rock | hot J and ultra-short already there | temperature looks, night glow, dust tail | lava surface, deck, comet tail | none | no | S |
| Egg-shaped world | distance to Roche | stretched globe sprite | new globe path | none | no | M |
| Very eccentric orbit | **near-miss flyby** (strip pass just under the cutoff) or born salted | record field per slot; clear crossed neighbours | Kepler solver handles e over 0.8 already | tiny (same pass) | wild seasons; life stalls or goes under ice | M |
| Backward orbit | same | a direction bit | orbit maths, sign of period | none | flavour | S once above exists |
| Resonant chain | born | salted system: set periods and spacing | orbit paths, a chord flash when they line up | none | stable, good for life | S |
| Trojan swarm | giant present | new belt kind at +/-60 degrees | `systemBelts.ts` | none | civ mining flavour | S |
| Two suns, dead sun, wandering hole, runaway | all already there | card line, finder filter, one toast | sunset with two suns on close-up | none | yes, two-sun home worlds | S |
| Double planet; moon mass fix | born | cap moon mass under planet; rare equal pair | `moonLayout`, two globes | none | moon life already works | S-M |
| Debris disc, dimming star | 572 destroyed and 1,281 engulfed planets | page effect with a time stamp on the host | dust ring, slow dip (never flashing) | none | civs: "megastructure?" mystery | S-M |
| White dwarf debris | white dwarf hosts with engulfed worlds | same | same | none | no | S |
| Pulsar planets | neutron star that has fed | NS becomes a host; rare second birth | system view | tiny | no (radiation) | M; neutron stars are 0-1 per universe, so seldom seen |
| Contact pair | close pairs | rare tight separation | `pairEnvelope.ts` | none to tiny | no planets close; round-both planets fine | S-M |
| Flattened and Be star | spin, meals | disc above 0.8 of break-up; stronger flattening | `closeStarLook` already flattens | none | no | S |
| Carbon / shrouded giant | giant flag and mass | palette and soot shell | giant cells | none | last days of its worlds | S |
| Stripped helium star | common envelope | pair-record look | star ball, hot | none | no | S |
| Blue straggler | **star mergers** | keep about 90% of the mass as a star (real) | exists | a few % more stars: speed-gate | merged star's worlds already handled (`mergedLife`) | M |
| Hypergiant, Wolf-Rayet, more supernovae | rare massive births or mergers | raise the top of the mass draw for about 1 in 1,000; size above 3 Suns | new large-star look | more dust, supernovae and remnants: must measure | supernova hazard drama | L |
| Bow shock | runaway flag | page effect | death haze arcs | none | no | S |
| Hole with a quiet star | pair supernova (today always breaks) | new pair stage | `pairs.ts` + lens | tiny | planets round both, dim | M-L |
| Lone or intermediate hole card | holes from collapse and merges | names and lens | `closeHoleLens.ts` | none | no | S |
| Ring, polar ring, jellyfish galaxy | halo encounters and mergers, hot gas | new painted forms with an event trigger | `galaxyPainter` family | none (page) | no | M each |
| Interstellar visitor, great comet | wandering bodies, showers | a comet with a hyperbolic path | `cometScene` | none | panic or wonder for civs | S-M |

### Must stay forbidden

- A ring or moon beyond the Hill radius (0.45 R_H for a forward ring that lasts).
- A permanent solid ring far outside the Roche limit (there it must be young and thinning).
- A moon heavier than its planet (true today; fix).
- A hydrogen-burning star under 0.075 Sun; a "planet" over 13 Jupiter masses.
- Spin above break-up, or an equator over 1.5 times the pole.
- A whole world inside its star or inside the Roche limit; long-lived crossing orbits in an old packed system.
- Surface life round a neutron star or black hole, or a surface under a sealed gas envelope.
- Planets in a pair's unstable zone; Trojans without the mass ratio.
- Quark stars or Thorne-Zytkow objects presented as fact.

---

## 7. How often

Target: rare about 1 host in 100, great about 1 in 1,000. That gives about 3-6 rare in 300-500 systems, and about 13-28 rare plus 1-3 great in the saves. The salted and caused rows below (rings, puffs, cores, tails, eccentric, chains, contact) add to about 25 at 37 minutes and 34 late, near that target; already existing rarities (two suns, dead suns, brown dwarfs) come on top and are not counted. To promise "one truly great one" early, give each universe one guaranteed great slot: the first gas giant that forms gets the great ring (a lightened rule, not against physics).

| Thing | Rate (salted draw or cause) | Expected settled-war | Expected late | Tier |
|---|---|---|---|---|
| Great ring (10-40 radii drawn) | 1 in 5 gas giants | 9 | 4 | rare |
| Giant of rings (fills its stable zone) | the guaranteed first + 1 in 100 gas giants | 1 | 1 | great |
| Wandering giant with disc | 1 per universe | 1 | 1 | great |
| Super-puff | 1 in 400 sub-Neptunes | 2 | 3 | rare |
| Stripped giant core | 1 in 200 sub-Neptunes inside 0.1 x | 1 | 1-2 | rare |
| Tailed world | close-in envelope worlds with high light x age, capped near 1 in 300 hosts | about 4 | about 8 | rare |
| Very eccentric orbit (e 0.6-0.93) | a small share of near-misses, tuned to about 1 in 300 hosts | about 4 | about 8 | rare |
| Backward orbit | 1 in 4 of the stirred | 1 | 2 | rare |
| Resonant chain | 1 in 150 of hosts with 4+ planets | 2 | 3 | rare |
| Trojan swarm | every second gas giant | 23 | 10 | background |
| Double planet | 1 in 3,000 rocky | 0-1 | 1 | great |
| Dimming star | for some minutes after a world is destroyed close in | 0-1 at a time | 0-1 at a time | great |
| Contact pair | 1 in 30 close pairs | 3 | 4 | rare |
| Brown dwarf (renamed) | as it happens | 2 single | 42 single | background |
| Merged star (if kept) | each merger | 31 ever | 53 ever | rare |
| Massive star (if added) | 1 in 1,000 births | 1 ever | 2-4 ever | great |
| Ring or polar-ring galaxy | some head-on mergers | 0-1 | 0-1 | great |

Cause-based rows are estimates from the ledger totals and need a probe run before pinning.

---

## 8. Ranking by delight per effort

### First wave

| Rank | Item | Why | Moves |
|---|---|---|---|
| 1 | Great rings, plus the wandering giant with a disc (J1407 b and bigger) | the owner's named wish; ring parts exist | no goldens, no RULES_VERSION; pixel pins |
| 2 | Name and show what already exists: two-sun worlds, dead-sun worlds, wandering holes, runaways; "Rare" list in the finder and one toast per kind | hundreds of rarities for card and finder work only | none (help or CONTROLS text pins if edited) |
| 3 | Brown dwarfs, as their own look and name | 2 to 42 already exist and are wrongly called red dwarfs: a truth fix | none if light is unchanged; setting them nearly dark changes life: names-events and world goldens, RULES_VERSION |
| 4 | Tailed worlds, ultra-hot and crumbling lava worlds | comet tails and hot worlds exist; strongest picture per line of code | none |
| 5 | Super-puffs and stripped giant cores | two striking sizes from one salted rule | puffs none (radius only); cores change mass and kind: names-events golden may move, RULES_VERSION |
| 6 | Very eccentric and backward orbits after near-miss flybys | best cause-and-effect story; 4,500 passes per universe to draw from | new record field: RULES_VERSION; `DEFAULT_GOLDEN` if rogue positions move, else names-events and long goldens |
| 7 | Debris disc and dimming star after a world dies; bow shock of a runaway | turns invisible ledger events into sights | none if kept page-side; a saved time stamp needs RULES_VERSION |
| 8 | Trojan swarms and resonant chains | cheap, calm, pretty | swarms none; chains change periods: `DEFAULT_GOLDEN`, RULES_VERSION |
| 9 | Moon mass fix with rare double planets | fixes a physics fault and adds a sight | moon life state: names-events golden likely, RULES_VERSION |
| 10 | Contact pairs, flattened Be stars, carbon giants | reuse the envelope, flattening and giant cells | looks none; tighter pair separations: RULES_VERSION, check goldens |

### Second wave

| Item | Why later |
|---|---|
| Merged stars survive (blue stragglers) | right physics, but all goldens, RULES_VERSION and a speed-gate run |
| Massive-star tail (hypergiant, Wolf-Rayet, more neutron stars and holes) | biggest spectacle, largest cost: all goldens, speed, new looks |
| Ring, polar-ring and jellyfish galaxies | lovely, but each needs its own painted form |
| Quiet black hole with a star | needs a new pair stage; the hole feeding on a companion is already deferred by the owner's decisions |
| Pulsar planets | only 0-1 neutron stars exist, so seldom met; better after the massive tail |
| White dwarf debris, interstellar visitor, egg-shaped worlds | nice, lower pull per effort |

### Leave

| Item | Why |
|---|---|
| Quark and strange stars | theory only |
| Thorne-Zytkow objects | unconfirmed, and no star-with-neutron-star rule to cause it |
| Carbon planets | theory; the sim has one metal number, no carbon ratio |
| Trojan planets | never confirmed |

### Goldens in one place

- `DEFAULT_GOLDEN` / `SIM_FINGERPRINT` hashes body columns only (`sim/stateHash.ts:3`). Planet radius, rings and looks do not touch it. Planet orbit (x, e, period) reaches it through wandering-world positions.
- Sim goldens: `default-universe-golden`, `names-events-golden`, `determinism`, `resume-exact`, long `galaxy-a-resume` and `impact-rows-game`.
- Generator changes should bump `RULES_VERSION` (now 21) even though specs are not saved, since a saved universe's planets would change.
- New salted draws must follow `variety.ts`: their own salt, no extra draws from the main stream, so other slots stay as they are.
- Render changes re-pin checksums in `cosmos-render`, `cosmos-opening`, `zoom-lod`, `cosmos-fate-ui`.
- Do all result-changing items (5, 6, 8, 9) as one batch with one re-pin.

## 9. Six examples for the morning sheet

1. "The ringed wanderer": a lone giant, no star, a disc about 1 AU wide with two moon gaps; a star behind it flickers as it passes.
2. "The great rings of LB-4711 d": a young 9-Jupiter world at 30 AU, rings 2 AU in radius (three times J1407 b), filling the room to its neighbour.
3. "The comet-planet": a puffed sub-Neptune hard by its star, trailing a long pale tail.
4. "Thrown wide": after a passing star, a world on an e 0.9 orbit, running backward: long winter, short furnace summer.
5. "The failed star": a dim banded brown dwarf with three small frozen worlds, one with an ocean under its ice.
6. "Two suns and a dead one": a home world with a double sunset, beside a white dwarf wearing the dust of the world it swallowed.

## Sources

- https://en.wikipedia.org/wiki/J1407b
- https://arxiv.org/pdf/1609.08485 and https://arxiv.org/abs/1609.08485 (Rieder & Kenworthy 2016)
- https://www.frontiersin.org/articles/10.3389/fspas.2022.819933 (Sutton et al. 2022)
- https://arxiv.org/pdf/1810.05171 (photographic plates); https://earthsky.org/space/exoplanet-j1407b-rings/; https://kenworthy.space/projects/j1407b/ (seen only through a search summary; the page fetch returned 404)
- https://www.wikipedia.org/wiki/List_of_hottest_exoplanets ; https://www.jpl.nasa.gov/news/astronomers-find-planet-hotter-than-most-stars/ ; https://www.wikipedia.com/wiki/List_of_exoplanet_extremes
- https://arxiv.org/pdf/2003.10314 (TOI-849 b); https://arxiv.org/html/2505.20588v1 (WASP-107 b)
- https://arxiv.org/pdf/1803.03303 (ultra-short periods); https://arxiv.org/pdf/2401.16451 ; https://arxiv.org/pdf/astro-ph/0106256 (HD 80606 b)
- https://en.wikipedia.org/wiki/PSR_B1257%2B12
- https://arxiv.org/pdf/2503.11597 (free-floating planets)
- https://news.st-andrews.ac.uk/archive/milky-way-could-have-100-billion-brown-dwarfs/ ; https://arxiv.org/pdf/2606.28532
- https://eso.org/public/news/eso0316/ (Achernar)
- https://www.wikipedia.org/wiki/HV_2112 ; https://arxiv.org/abs/1806.07399
- https://arxiv.org/abs/2405.06015 (Omega Centauri)
- https://arxiv.org/pdf/2106.06315 (jellyfish)
