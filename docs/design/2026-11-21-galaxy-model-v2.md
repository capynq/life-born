> Advisory report (2026-11-21): review of the galaxy model, with options A, B and C and the galaxy A gate. Its figures are advisor measurements that need checking. Paths like `tmp/...` name job scratch files that are not in the repo.

# Galaxy model v2: what is wrong with how galaxies form and attract, and three ways forward (2026-11-20)

Read-only review at HEAD 273e900. Nothing in the repo or the plan files was changed. The experiments ran on a copy (`tmp/review/stage`), one sim at a time (§7). This review builds on `tmp/census/2026-11-20-galaxy-census.md` (what counts as a galaxy), `tmp/arms/arms.md` (arms feasibility) and the perf agent's phase tables (`tmp/perf/tables-single-3seed.md`; no `perf.md` existed when this was written).

## 0. The decision in one screen

**What is right.** Gravity itself is sound.
- Halos and particles pull each other with equal and opposite forces, to round-off: a net impulse of about 1e-11 against 9.4e6 of total impulse.
- Total momentum drifts by at most 1.5% of Σm|v|, which is a centre-of-mass speed of about 0.06 against a v_c of 8–10. The drift comes from the periodic tree, the gas feed and collisions, not from the halos.
- In quiet times a halo and its stars move together within noise. Halos leave their stars behind only during halo mergers. Late on, it is the stars that leave the halos (fault 6), not the reverse.

**What is wrong**, in order of how much it matters to what the owner sees:

| # | fault | evidence | what it causes |
|---|---|---|---|
| 1 | **Galaxy formation is over by about 8 min; after that the count is set only by mergers.** Every halo forms in one early burst, from a minimum of 40 grains (about 4×10¹⁰ M☉, LMC class). The dark matter is then used up, and about a dozen near-equal halos in a box the size of a local group merge down to three. | Seed 1: halos 0 → 12 between 2 and 8 min, never more. Live sub-threshold dark clumps 32 → 2 by 12 min; free dark grains 2,250 → 185 (92% absorbed) by 40 min. Halo masses at 10 min span only ×3.4 (1,620–5,520). Halo counts are 12 / 11 / 10 / 7 / 5 / 4 at 10–60 min, and 3 from 120 min to 48 Gyr. **Not the cause:** the 16-halo cap never bound (peak 12); one candidate was eaten in 10 min; shrinking the merge radius ×3 left the halo count identical at every mark (§2.2). | Few galaxies, all of LMC class or larger; no dwarfs; no new galaxy after about 1.3 Gyr. |
| 2 | **Stellar dynamics is collisional.** A few hundred heavy bodies sit in a razor-thin sheet with a 3-D 1/r² kernel. | Toy bench (§4.3): r.m.s. angular-momentum change of 40% (N 200, ε 16) to 55% (N 100) of circular over 5 min. It scales as 1/N and about ×4 per halving of ε, far steeper than the 3-D logarithm. Heating scales as m², so holes (150–850 in seed 1) and bloated remnants (up to 6,995) dominate. | Discs are born hot and stay hot (v/σ about 0.5, §17–18 of the spin plan). Arms are impossible at this N (§21; `arms.md`). |
| 3 | **Halos are rigid, so black holes feel no dynamical friction from 92% of the dark matter.** The built hole friction is off (`SMBH.friction` 0) and would skip almost every box hole anyway: `frictionMass` is 300, while holes are 150–235 up to 60 min and only briefly reach 727–850 later. "Central" is a hard 0.25 r_t cut with no hysteresis. | Seed 1: 23 central-flag flips in 40 min, 102 by 60 min and 531 by 240 min. They go on at 40–70 per 10 min over 60–90 min, while the halo count holds at 4, so they are not only a merger effect. The heaviest hole inside a halo's r_t sits at a median of 0.015–0.04 r_t over 10–40 min. Over 50–100 min that becomes 0.06–0.16 r_t (q90 0.4–0.8), and over 170–250 min 0.4–0.7 r_t. After 240 min no hole is inside any r_t at all. | Holes wander far off-centre, so the sim's own "central" flag keeps flipping. Owner issue (b) has a sim-side root, not just a page one. |
| 4 | **Galaxy identity lives on the page.** It is wall-clock throttled, the uid is a page counter, and the name comes from a halo only if the centre is within r_s of an anchor. | Census: up to 64% of stars sit in hidden, not-yet-established galaxies at 4–6 min at fast speed. | Owner issue (a), the lagging label. Hidden forming galaxies. Behaviour depends on speed. |
| 5 | **Compact remnants accrete without limit.** White dwarfs and neutron stars absorb whatever hits them (`accretion.ts:136–138`, `STAR_GROWTH.compactAccretes` true). Nothing re-checks the game's own limits after birth. | The game's own limits: a white dwarf is born at ≤ `STELLAR.wdLimit` 4.2, a neutron star at `nsMass` 4.2, and a binary white dwarf explodes at a core of `BINARY.chandra` 5 (`binaries.ts:332`). Seed 1's heaviest white dwarf is 769 and heaviest neutron star 2,088 at 40 min; by 70 min they are 1,183 and **6,083**. That is ×280 and ×1,450 the game's own masses. Neutron stars outweigh every black hole (holes reach 150–850). | Unphysical bodies, extra disc heating (m²), and wrong inputs for a neutron-star-merger feature. |
| 6 | **At the owner's epoch the galaxies have mostly dissolved, and the counting has come loose.** From about 2 h, bound stars become unbound within an hour. The cause was not identified in the review; §8 finds it is mostly the heavy bodies. The gas sits at its cap far from the galaxies, and the tracker's link stretches with the box. | Seed 1 at 48 Gyr: only 50 of 2,076 stellar bodies are within any halo's r_t, and no group of 8 or more exists at link 90. Of the stars inside the big halo at 180 min, 67 of 138 *deeply* bound ones (E < −2 v_c²) are beyond 3 r_t an hour later, while the anchor stays on the core. The prime suspect is massive moving bodies: a central "white dwarf" of 3,918 → 6,995 whose softened well is deeper than the halo's, and wandering holes. 99% of the 2,500 gas grains sit far from every halo, at the cap. The tracker link is 10,702 units against galaxy r50 of 100–700. (§2.3) | Very likely the "groups of stars that aren't galaxies" at 48 Gyr, and "4 galaxies" that are stretched groupings of debris (inferred; seed 1, not the owner's seed). The census stopped at 40 min and could not see it. |

**The options** (§5 has every field):

| | A. Repair the seams | B. Galaxies as sim objects (**recommended**, built on A) | C. Smooth galaxies, star tracers |
|---|---|---|---|
| idea | Keep the model. Fix holes (friction, sticky central), cap remnants, recycle far gas, cap the tracker link, fix the name source. | A + a sim-side galaxy record that is the identity + dwarf halos (`minGrains` about 16) that become subhalos in big hosts, stripped and sinking | B + each galaxy carries a smooth, live disc field holding most of its stellar mass. Stars gravitate weakly, so discs can be cold and arms become a field pattern. |
| fixes, certain | (b); impossible remnants (the 6,995 "white dwarf"); the gas sitting at its cap; the stretched link at 48 Gyr | all of A + (a) and hidden forming galaxies at the cause; the same behaviour at every speed; merger trees; deterministic, saved names | all of B + hot discs and granular heating (heating falls about as f²) |
| fixes, unmeasured (gated) | whether galaxies survive to 48 Gyr once the giant remnants are gone and holes sink, which tests the prime suspect of fault 6 (gate: ≥ 50% of stellar bodies within 2 r_t at 290 min) | more galaxies: dwarfs and lasting satellites. First look (1 seed, `minGrains` 16): 6 against 4 halos and 15 against 7 groups ≥ 8 at 60 min. Gate: beat 11 / 7 / 4 halos at 20–60 min on 3 seeds | physical arms from cold gas on a density wave (gate: a §21.3-style bench) |
| does not fix | formation ending at 8 min, hot discs, arms; the late unbinding if its cause is heating | hot discs, arms; the late unbinding unless A's gate passes | – |
| speed | < 1% | +3–6% for the record and subhalos, **plus** the halo-field cost of more halos (O(N·H); unmeasured, a real risk at `maxHalos` 32) | +8–12%, at or over the gate |
| bodies | same (frees gas budget) | same | same |
| risk | low | medium | high: changes how stars attract; needs owner consent |
| save reset | yes (the one planned reset) | yes (the same one) | yes |
| size | M | L | XL, after a gating bench |

**Recommendation: B, built as A then B, inside the one planned save reset.**
- **A first.** It is cheap and removes the prime suspects behind the late-epoch damage the owner saw: giant remnants and wandering holes. It also fixes the gas cap, the stretched link and the hole-title flips. Its 48 Gyr gate tells whether that was enough.
- **Then B.** It makes "a galaxy" the simulation's own object, with one saved identity the page only reads, so labels cannot lag and names cannot flip. It adds dwarf halos as the measured route to more galaxies.
- **The gates.** If A's late-epoch gate fails, the next suspect is fault 2's granular heating, whose remedies are C or a bigger star softening. Find the cause before choosing. *(Superseded by §8: the gate was run, and the answer is below.)*
- **C.** It is the only route to cold discs and arms. It changes how stars attract, so it waits for the owner and for its bench.
- **Gate run (§8), added after the review.** A's existing knobs were run to 290 min at seed 1 and at the owner's seed. The knobs were compact accretion off, plus hole friction 1 with `frictionMass` 0. One run per configuration.
  - **The gate as written splits.**
    - Seed 1 passes: 61% of stellar bodies within 2 r_t, against 3.5% in the base.
    - The owner's seed fails narrowly: 43%, against 7.5%.
    - Star softening 32 alone fails at seed 1: 42%.
  - **Post hoc** (a retention measure added after seeing the results): under A, quiet galaxies keep their stars. Only 1–2.4% per hour go beyond 3 r_t, against 54–69% in the base.
    - The owner's shortfall is old debris from the first hours and from a 225-min halo merger.
    - So the dominant late heater is the heavy bodies, not granular heating, and C is not needed for the late collapse.
  - **What is left: merger loss.** Whether that is an A-level seam (halo friction brakes the anchor only) or needs B's subhalos is untested.

## 1. Who pulls whom (question 1)

### 1.1 The attraction graph (cosmos box, HEAD)

| source → target | stars, WD, NS, holes | gas grains | dark grains | halo anchors (mass 0, carry M) | how |
|---|---|---|---|---|---|
| stellar bodies | tree | tree | tree | exact reaction (below) | Barnes–Hut, periodic minimum image, θ 1.3, quadrupole. Softening is the max of the pair's: 16 for stellar kinds, 4 for gas and dark. `region.ts:200`, `gravity.ts` |
| gas, dark grains | tree | tree | tree | exact reaction | same |
| analytic halo (NFW, c 6) | analytic | analytic | analytic | pair force, symmetric | `field.ts pullAll`: every halo pulls every non-halo body. The force is G M μ(r/r_t)/(r² + 16)^{3/2}, unculled, O(N·H). Each anchor's tree acceleration is overwritten with −Σ m_i f_i / M (exact Newton 3) plus the halo–halo pair force. |
| halo ↔ halo friction | – | – | – | Chandrasekhar-like at 10 Hz | `friction.ts`, momentum-conserving by mass share |
| black-hole friction | none from analytic halos (`SMBH.friction` 0); only the live particles give some | | | | the missing link (§1.4) |
| reservoir (non-gravitating) | – | released as new gas at a dark grain's position and velocity within 2 r_t | – | – | `cosmos.ts spawn` (line 285): a momentum source |
| Hubble drag | u ← u e^{−H dt} on every body | | | | peculiar momentum decays as 1/a by design |

Non-gravitational momentum moves:
- census absorption of grains into anchors (momentum-conserving);
- collisions and merges;
- SMBH census and quasar rain;
- drain and capture (mass moves from grains to a halo, momentum kept).

### 1.2 Momentum check (seed 1, 0–10 min, every system wrapped)

Harness: `tmp/review/stage/harness/momentum.ts`. P counts the bodies plus each halo's M × anchor velocity.

| quantity | value |
|---|---|
| net impulse of the halo field (halos ↔ particles ↔ halos) | about **1e-11** against Σ\|F\|dt ≈ 9.4e6: exact |
| total \|P\| / Σm\|u\| | peaks at **1.45%** about 6 min in, **0.29%** at 10 min |
| centre-of-mass speed of the box | about 0.06 units/s against a v_c of 8–10 |
| net impulse by source (\|ΣΔP\|, 10 min) | periodic tree about 4,600–5,800 (1.5e-4 of its Σ\|F\|dt; node images, no straddle opening, §10 of the spin plan); **feed 2,640**; collisions 686; SMBH census and rain 261 |
| momentum exchanged between halos and bodies | about 18,000 each way: absorption moving momentum, not an error |
| anchor velocity kick per census (absorptions, merges) | 0.02–0.05 v_c |
| grains captured from beyond r_t | 71, about 5% of absorbed |

**Verdict.** Newton 3 holds between analytic halos and particles. The only real consistency gap is the feed, which creates gas mass with dark-grain velocities from a reservoir that never gravitated. It is small and physically arguable (cosmic infall arrives with the flow). Nothing in the attraction model leaks momentum in a way the owner would see.

### 1.3 Do halos and their stars move together? (seed 1, 0–40 min)

Harness: `tmp/review/stage/harness/diag.ts`.
- **Quiet times.** The anchor sits 0.01–0.11 r_t from the stars' centre. The inner stars' mean velocity differs from the anchor's by 0.05–0.56 v_c on 20–100 stars, which is about σ/√n, so noise.
- **During mergers.** At 28–30 min two halos (uids 7 and 9) show 1.0–2.0 v_c: when two rigid halos merge, the merged anchor takes the mass-weighted velocity at once, and the satellite's stars keep their own.
- **No orphaned groups up to 40 min.** The census found no unbound co-moving groups (cause d = 0 in 6 seeds). The owner's "groups that aren't galaxies" are then mostly forming galaxies the page hides (census a1), plus compact clumps orbiting inside hosts (census c).
- **So halo–star mismatch is not the main problem up to 40 min; it is a merger artefact.**
- **Later it is a problem, but not from the anchors.** The halos stay centred on what is left of their stars (0.01–0.05 r_t at 90–288 min). The stars themselves become unbound and leave, cause not identified; the prime suspects are massive moving bodies (§2.3). Unbound groups of 9–17 stars appear near hosts from about 180 min.

### 1.4 The structural gaps in the graph

- **A rigid halo has no internal degrees of freedom.**
  - It cannot be tidally stripped.
  - It does not respond to a passing satellite or hole: no wake, so no dynamical friction except the halo–halo formula.
  - Its dipole slosh, driven by random absorption kicks, is undamped (§17: 0.11–0.23 r50).
- **Holes ride the stars and gas only.** About 92% of the dark mass is analytic and gives no drag. "Central" is a hard rule: heaviest within 0.25 r_t, re-decided every 2 s (`smbh.ts isCentral`, line 59).
  - Seed 1's `centralHoleId` changes 8 times in the first 26 min, 31 by 32 min and 378 by 290 min.
  - The heaviest hole inside r_t sits at a median of 0.015–0.04 r_t over 10–40 min, 0.06–0.16 over 50–100 min and 0.4–0.7 over 170–250 min. After 240 min none is inside any r_t.
  - **What makes the flag flip is not pinned down.** Three paths are possible: a hole crossing the 0.25 r_t line (5–18% of late samples sit at 0.2–0.3 r_t), a mass-rank swap between two holes both inside it, and the separate friends-of-friends path for holes outside halos. A sticky rule (§5.1) covers all three.
- **The real central mass is often not a hole.** At 40 and 90 min the heaviest neutron star (2,088, then 6,777) sits at 0.00–0.01 r_t of the biggest halo. A 769–1,311 white dwarf sits at the centre of another halo, where it is 80–92% of that galaxy's stellar-body mass. Remnants grown by central gas accretion (fault 5) have become de facto central black holes that dodge the hole cap.

## 2. How a galaxy forms here, against reality (question 2)

### 2.1 Step by step

| stage | real universe (ΛCDM, rough) | Life-Born | departure that matters? |
|---|---|---|---|
| seeds | 3-D Gaussian field with CDM power. In the linear regime all scales grow together; small ones collapse first because they carry more power. | Thin-sheet modes (`drawModes`), growth ω² = 2πGΣk, so small scales grow fastest. Bottom-up as in reality; the growth term scales as a^-3 like 3-D. | No. A fair 2-D stand-in. |
| first stars | In atomic-cooling halos (about 10⁸ M☉, z ≈ 10–20). Reionisation then starves halos under about 10⁹ M☉. | Stars form wherever 15 mass of gas sits within 20 units at dispersion ≤ 2. There is no halo gate (`minDarkMass` 0). First light at about 30 s; analytic halos only from about 180 s. | Mild. In seed 1, 103 stars exist at 2 min with no halo and 231 at 4 min with 3 halos. They form in live dark clumps, which is fine physically. The analytic halo arrives late and must then catch them. |
| halo growth | Halos grow by smooth accretion and mergers until Λ freezes growth. **Subhalos survive many orbits**, losing mass to tides beyond their Jacobi radius, and sink by dynamical friction. | Live clumps of ≥ 40 grains (≥ 1,200 mass) are promoted after 3 censuses, into a rigid NFW with r_t = 12√(M/15). Grains within 1.5 r_t that are bound to it are captured, and 50% of them drain per census. **Promotion is blocked inside any halo's r_t** (`census.ts:145`). There are at most 16 halos. | **Yes, fault 1.** Seed 1: halos 3 / 10 / 12 at 4 / 6 / 8 min, then never more. Clumps of 8–39 grains: 32 → 17 → 8 → 2 at 2 / 6 / 10 / 12 min. Free grains 2,250 → 772 → 344 → 185 at 0 / 10 / 20 / 40 min. The block and the cap are not binding in practice (cap peak 12 of 16; 0–3 sub-clumps near hosts). The limits are the minimum mass and the supply. |
| satellites and mergers | A satellite keeps its halo for Gyr: stripped, sinking, leaving streams. Central black holes sink to a binary, then merge (or wander for Gyr in dwarfs). | Anchors that come within 0.25(r_s + r_s) while bound merge at once. Live sub-clumps near a host are captured grain by grain. Holes feel no halo drag. | **Partly.** The mergers here are near-equal and driven by halo friction. A ×3 smaller merge radius gives the same halo counts, so the instant merge is a detail, not a cause. Census: 0–1 satellites per seed, because no dwarf-sized halos exist to be satellites. **Fault 3:** holes do not sink. |
| gas | Shock-heated to T_vir in big halos, then cools: cold streams, pressure, feedback (supernovae, AGN). | Pressureless sticky grains (`soundSpeed` 0), line-of-centres cooling, a reservoir released at dark grains within 2 r_t, quasar rain. | Moderate. Gas is warm (v/σ 1.6–2.1, `arms.md`), so arms cannot shock. |
| stars in galaxies | Collisionless: t_relax ≫ the age of the universe. The Milky Way thin disc has v/σ ≈ 5–10. Stars essentially never collide. | 100–600 bodies a galaxy, relaxing within a few orbits (§4.3). Star–star collisions turn 5–17% of box stars into gas per 10 min (§13). Remnants keep accreting. | **Yes, faults 2 and 5.** |
| counting | Halo finders in 6-D phase space (SUBFIND, Rockstar): self-bound within the tidal radius, plus merger trees | A page-side binder: wall-clock cadence, a page uid, names from a halo only within r_s | **Yes, fault 4.** |

### 2.2 The departures that matter for what the owner sees

1. **"Few galaxies" is set by three things: the box, the minimum halo and the dark-matter supply. The merge rule does not set it.**
   - **The box is a local group.** About a dozen Milky-Way-class halos sit in a box about 1.8 Mpc across at 40 min (galaxy reading, §4.1). Near-equal halos in a bound group really do merge within a few Gyr; the Milky Way and Andromeda will. Here 12 become 4 by 60 min (about 10 Gyr) and 3 by 120 min. In the Λ era nothing new falls in. That much is physical.
   - **The merge rule is not what sets the count.** Probe `out/probe-mf.jsonl` reran seed 1 with `HALOS.mergeFraction` 0.08 instead of 0.25 (anchors must come ×3 closer to merge).
     - Halo counts are **identical** at 10 / 20 / 30 / 40 / 50 / 60 min: 12 / 11 / 10 / 7 / 5 / 4.
     - The halos reach each other's centres anyway. Whether halo–halo friction or plain orbits in a dense group drive that was not separated; a probe with `HALOS.friction` 0 would.
     - A "satellite phase" on contact would therefore delay these near-equal mergers by little.
   - **The minimum halo is LMC class.** 40 grains is 1,200 mass, about 4×10¹⁰ M☉ in the galaxy reading. A real local group has dozens of dwarfs in halos of 10⁹–10¹⁰ M☉. Here none can form a halo, and the census found no tracked dwarf left at 40 min.
   - **The dark matter is used up by about 12 min.** Only 1–2 sub-threshold clumps are left, so nothing new can be promoted anyway. In ΛCDM most dwarf halos also form early, but in far greater numbers, and they survive as satellites because they are small (sinking time ∝ M_host / M_sat).
   - **What would test "more galaxies"** is smaller and more numerous halos: `minGrains` 16, `maxHalos` 32 (§2.4). That needs no new mechanism.
2. **"Groups that aren't galaxies"** have two sources.
   - Up to 40 min, per the census, they are forming galaxies the page hides at speed and young clumps inside hosts. Neither is a failure of attraction.
   - At the owner's 48 Gyr they are, most likely, the debris of galaxies whose stars became unbound over the previous 2–3 h (§2.3). That *is* a model failure. Its prime suspects are faults 3 and 5 (wandering holes, giant remnants), possibly fault 2, plus the stretched link.
3. **"Galaxies without arms or discs"** come from the collisional stars (fault 2), not from the halos.
4. **"Wobbly identity and names"** come from the page tracker plus a hole rule with no hysteresis (faults 3 and 4).

### 2.3 The owner's epoch (48 Gyr, a ≈ 450)

Every gate in the plans, and the census, stops at 40 min (a ≤ 5). The owner was at 48 Gyr: 17,280 s, about 4.8 h of sim time, where a ≈ 450. One run was taken to 290 min (`out/long-s1.jsonl`; a = 479 at 17,400 s).
- It uses seed 1. The owner's seed (4103374828) was not run.
- It ends at 4,751 bodies, against the owner's 4,749.

| t (min) | a | bodies | gas / stars / WD / holes | halos (mass) | stellar bodies within 1 / 2 r_t of a halo | tracker link (units) | link groups ≥ 8 (largest) | heaviest WD / NS / hole | central flips (cumulative) |
|---|---|---|---|---|---|---|---|---|---|
| 40 | 5.0 | 3,091 | 1,474 / 1,304 / 50 / 5 | 7 (17,790 … 5,130) | 870 / 1,048 | 138 | 8 (303, 211, 185, 153, 126) | 769 / 2,088 / 187 | 23 |
| 60 | 7.5 | 3,365 | 1,545 / 1,504 / 86 / 4 | 4 (43,170, 8,220, 6,270, 5,190) | 671 / 893 | 190 | 7 (582, 180, 157) | 1,114 / 5,395 / 235 | 102 |
| 90 | 13 | 4,089 | 2,302 / 1,434 / 150 / 4 | 4 | 335 / 545 | 333 | 5 (494, 184, 46) | 1,311 / 6,777 / 150 | 262 |
| 120 | 22 | 4,933 | 2,303 / 2,233 / 197 / 4 | 3 (43,980, 11,520, 8,280) | 1,073 / 1,373 | 462 | 5 (1,147, 459) | 1,336 / 117 / 727 | 309 |
| 180 | 66 | 4,890 | 2,482 / 1,979 / 242 / 3 | 3 | 598 / 905 | 1,427 | 5 (1,391, 27, 25) | 3,918 / 102 / 150 | 435 |
| 240 | 195 | 4,770 | 2,500 / 1,732 / 353 / 3 | 3 | 141 / 225 | 4,336 | 4 (1,290, 22) | 6,845 / 102 / 150 | 531 |
| **290 (≈ 48 Gyr)** | **479** | **4,751** | **2,499 / 1,646 / 424 / 3** | **3 (44,220, 11,580, 8,340)** | **38 / 72** | **10,702** | **5 (1,231, 22, 13, 13, 9)** | **6,995 / 102 / 150** | 531 |

**Snapshots** (`out/dump/s1-t*.json`, read by `harness/analyze.ts` and `harness/follow.ts`). Each is a second seed-1 run that dumps every body. Its body counts match the long run at every mark.

| t (min) | stellar bodies | nearest halo, median / q90 (r_t) | biggest group at link 90 (n, bound share) | gas within 2 r_t of a halo | heaviest white dwarf |
|---|---|---|---|---|---|
| 40 | 1,362 | 0.62 / 6.1 | 273, 0.83 (five groups of 100–270, all bound, each on its own halo) | 855 of 1,474 | 769 at the centre of a 17-star galaxy (80% of its stellar mass) |
| 90 | 1,591 | 4.2 / 32 | 245, 1.00 | 331 of 2,302 | 1,311 (a 6,777 neutron star sits at the biggest halo's centre) |
| 120 | 2,439 | 1.3 / 47 | 898, 1.00 | 298 of 2,303 | 1,336 |
| 180 | 2,226 | 4.1 / 154 | 497, 1.00; plus five unbound groups of 9–17 at 1–1.7 r_t (streams) | 128 of 2,482 | 3,918 at the biggest halo's centre |
| 240 | 2,090 | **33 / 472** | **52**, 0.98, of whose mass the white dwarf is 94% | **19 of 2,500** | 6,845 at the biggest halo's centre |
| **288 (48 Gyr, a 462)** | 2,076 | **91 / 1,122** | **none ≥ 8**. At link 300 the largest is 50 bodies (45 stars, 5 white dwarfs, 86% bound), at r50 450 | **7 of 2,500** | 6,975 at the biggest halo's centre |

**Reading: in this run the galaxies dissolve after about 2–3 h, and the owner's epoch shows the remains.**

1. **Bound stars become unbound within an hour, and the cause is not identified.**
   - `follow2.ts` classifies the stars inside the big halo's r_t at 180 min by binding energy, counting the halo, every stellar body within 10 r_t and the central remnant. It then checks where they are at 240 min.
     - Deeply bound (E < −2 v_c²): 67 of 138 are beyond 3 r_t.
     - Bound (−2 < E < −1 v_c²): 117 of 240 are beyond 3 r_t.
     - In a static potential that cannot happen, so something pumps energy in.
   - **The halo does not run off.** The anchor stays on what is left of the core: 0.004–0.07 r_t from the stars inside 0.5 r_t, every 10 min from 50 to 270 min (`coh` rows).
   - The median speed inside r_t (1.1–1.3 v_c) is the same at 40 → 90 min as later, so it is ordinary bound motion, not a sign of heating by itself.
   - **The leading suspect is the massive bodies moving through the core.**
     - The central "white dwarf" grows from 3,918 to 6,845 over 180–240 min. Its softened well, G m / ε ≈ 1,400, is deeper than the halo's own centre (about 4.7 v_c² ≈ 1,060).
     - Holes of 150–850 wander out to 0.4–0.7 r_t (fault 3).
     - Fault 2's granular heating may add to it.
     - A's remnant caps and hole friction are the test (§5.1 gate).
   - Once unbound, stars ride the Λ-era Hubble flow out, with an e-folding time 1/H ≈ 55 min.
2. **Deaths, not meals, remove most stars.**
   - A death removes the star and adds a remnant with a new id (`stellarEvolution.ts:163–164`).
   - Of the stars inside the big halo's r_t, 3,172 mass died and 665 was absorbed over 120–180 min; over 180–240 min, 980 died and 99 was absorbed.
   - So the central white dwarf's +2,927 over 180–240 min did not come from the halo's stars. What it ate (other remnants, gas) was not traced.
3. **Gas fills the body budget away from the galaxies.**
   - From 90 min, 85–99% of gas grains lie beyond 2 r_t of every halo, and from 240 min the gas sits at the `maxDust` cap of 2,500 with 19 grains near a halo.
   - The feed only spawns gas when there is headroom (`cosmos.ts:290`: `headroom` and `bodyRoom` from `dustCap.ts`). Whether halos were still owed gas then was not measured, so "the cap starves the galaxies" is untested. Stars fall from 2,233 at 120 min to 1,646 at 290 min.
4. **The tracker's link grows with the box.**
   - It is 0.2 × the mean stellar spacing over the stars' bounding box, uncapped (`cluster.ts:105–106`). That is 138 units at 40 min, 1,427 at 180 and **10,702 at 290 min**, against galaxy r50 of 100–700.
   - At the owner's epoch, the link joins debris across tens of galaxy radii into "galaxies", and any group near a host is "owned" and cannot seed.
   - The census could not see this: it stopped at 40 min.
5. **Probably this is what the owner saw (an inference).**
   - "Stars flying in groups that aren't galaxies" at 48 Gyr are, in this run, the dispersed envelopes and streams of 3 surviving halos.
   - At 48 Gyr only 50 of 2,076 stellar bodies are within any halo's r_t and 74 within 2 r_t (the long run: 38 and 72). The median star is 91 r_t from the nearest halo, in a box 2.4×10⁶ units across.
   - No friends-of-friends group of 8 or more exists at link 90.
   - The game's "4 galaxies" are most likely the stretched link grouping that debris. That is not shown: the real tracker was not run on a late snapshot, the seed differs, and this review's link proxy finds one group of 1,231 plus small ones at 290 min.

What is physical and what is not:
- **Physical.** A local group merging into a few giants, Λ freezing growth, and unbound debris receding.
- **Not physical.** Real galaxies do not unbind their deeply bound stars within an hour (a few hundred Myr), and no "white dwarf" outweighs a galaxy's stars.

### 2.4 First look: do smaller halos give more galaxies? (seed 1, 60 min)

`out/probe-dw.jsonl` sets `minGrains` 16 and `maxHalos` 32. `out/probe-mf.jsonl` is the merge-radius probe of §2.2. Both runs are otherwise today's default, through `harness/probe.ts`.

| min | halos: today / merge radius ×⅓ / dwarf halos | link groups ≥ 8: today / dwarf | ≥ 20: today / dwarf | stars: today / dwarf | halo merges so far: today / dwarf |
|---|---|---|---|---|---|
| 10 | 12 / 12 / **19** | 10 / 14 | 8 / 10 | 435 / 499 | 0 / 8 |
| 20 | 11 / 11 / 14 | 11 / 12 | 9 / 9 | 683 / 707 | 1 / 13 |
| 30 | 10 / 10 / 10 | 8 / 9 | 6 / 8 | 1,091 / 959 | 2 / 17 |
| 40 | 7 / 7 / 8 | 8 / 10 | 6 / 6 | 1,304 / 1,221 | 5 / 19 |
| 50 | 5 / 5 / 6 | 8 / 12 | 4 / 6 | 1,482 / 1,417 | 7 / 21 |
| 60 | 4 / 4 / **6** | 7 / **15** | 3 / **6** | 1,504 / 1,538 | 8 / 21 |

**Reading.**
- **Dwarf halos give more galaxies, modestly.** There are 19 halos at 10 min instead of 12, and 6 at 60 min instead of 4. Groups of 8 or more number 15 against 7, and groups of 20 or more 6 against 3. Stars stay within ±15% at every mark (+15% at 10 min, −12% at 30 min).
- **But most of the extra halos merge within 20–30 min** (21 merges against 8). They form close to the big ones and sink.
- **Lasting dwarfs therefore need B's subhalo rule** (stripped, slow-sinking satellites), not just a lower threshold. That part is unmeasured.
- **Speed is not measured here.** These are single runs on a shared machine with the diagnostics on. The probe's mean ms/step ran 10–48% above the baseline run, which was made at a different time. More halos cost O(N·H) in the halo field (5–10% of a step today), so the 3-seed speed gate is a real risk for `maxHalos` 32.

## 3. Galaxy identity: should it live in the sim, with the halo as the identity? (question 3)

**Verdict: yes to the sim, and not the halo alone.**

**Why it should live in the sim.** Today's identity runs on the page. It is wall-clock throttled (`tracker.ts:6–8`: one pass per 2 s wall, or per 250 ms if 16 sim-s passed), keyed by a page counter (`nextUid`), and rebuilt after a load (binder streaks reset). So:
- it lags at speed, which is owner issue (a);
- it hides forming galaxies differently at different speeds (census a1);
- its name source can switch between the halo's and the seed-derived one (`haloRows.ts nearestHalo`, d ≤ r_s);
- its link length is 0.2 × the mean stellar spacing, which stretches with the box to 10,702 units at 48 Gyr (§2.3). A sim-side record should use a physical link.

A sim-side record would run at a fixed sim cadence, take its uid from saved sim state, and ship one row per galaxy in every frame. Cost: today's pass is 3.8–4.7 ms (§19.5). At one pass per 2 sim-s that is about 0.08 ms a step, **about 2–3%** of a 2.6–4.3 ms step. Unlike today, the cost would scale with speed.

**Why the halo is the right backbone.** A `HaloRecord` already has a deterministic uid, `mergedFrom`, `centralHoleId`, `bornAt`, stellar facts and an anchor position every frame (`model.ts`), and it is saved.

**Why not the halo alone, today.** Halos and galaxies are not one-to-one:
- no halo forms after about 8 min, and promotion needs 40 grains with at most 16 halos;
- late, a halo outlives its galaxy: at 48 Gyr the 3 halos hold 50 stellar bodies between them (§2.3);
- 33 of 36 census clumps have no halo of their own.

**What the record should be.** A sim-side galaxy record, with:
- the halo (or subhalo) uid as its key and centre when it has one;
- a stars-only record for the few galaxies without one;
- per-body membership by binding within the tidal radius, SUBFIND-like.

If B's dwarf halos and subhalos pass their gate, the halo hierarchy comes close to one-to-one with galaxies, and in practice the identity becomes the halo.

**Owner issues.**
- **(a)** is page-side: the label is drawn at the last pass's centre. The idfix agent's per-frame centroid fixes the look. A sim-side record removes the cause.
- **(b)** is **not purely page-side**. The sim's `central` flag itself flips: 23 times in 40 min, 531 by 240 min, and it keeps flipping between mergers. A page hysteresis hides it. A sticky sim rule fixes it, and hole friction may remove the cause (unmeasured).

## 4. Scale and representation (question 4)

### 4.1 What one body is, from the sim's own numbers

A galaxy at 20–40 min has:
- halo M ≈ 5,000–7,500 inside r_t ≈ 220–270 (seed 1), so v_c = √(G M / r_t) ≈ 8.5–9.5 units/s with G 3.3;
- r50 of the member stars ≈ 70–110 units and an orbit at r50 of P50 ≈ 52 s (`arms.md`);
- 1 s = 2.78 Myr (`YEARS_PER_GAME_SECOND` 1e10/3,600), so P50 ≈ 145 Myr.

Time and G fix everything except one length unit. Two readings:

| reading | length unit | mass unit | a galaxy is | a star body is |
|---|---|---|---|---|
| **the game's fiction** (12 mass = 1 M☉) | L³ = G_real · M_u · T² / 3.3 → **0.096 pc** | 1/12 M☉ | r_t ≈ 24 pc, M ≈ 500 M☉, v_c ≈ 0.3 km/s: **an open cluster** | one star |
| **matched to a real galaxy** (v_c ≈ 220 km/s) | 8.9 L / 2.78 Myr = 225 pc/Myr → **≈ 70 pc** | 3.3 L³ / (G T²) ≈ **3×10⁷ M☉** | r50 ≈ 6 kpc, halo ≈ 2×10¹¹ M☉ inside r_t ≈ 17 kpc (a real R200 is about 200 kpc), softening ≈ 1.1 kpc | a mean body (about 8) ≈ **2–3×10⁸ M☉**, a few ×10⁸ stars |

The census reached the same 1–3×10⁸ M☉ from stellar masses. **So a star body is one star to the planet and evolution layer, but dynamically a super-particle of 10⁸ stars.** Things that follow:
- **Minimum sizes.** The smallest galaxy (8 bodies) is about 2×10⁹ M☉, SMC to LMC class. Classical dwarfs (10⁵–10⁷), globulars (10⁴–10⁶) and open clusters are far below one body. They can only be labels or flags, never groups of bodies (census §9).
- **Stellar physics on a super-particle is fiction.** A "white dwarf" body absorbing a gas grain (about 10⁸ M☉ of gas) is a super-particle event. Remnant growth (fault 5) comes from applying stellar rules at galaxy scale.
- **r_t is a core, not a virial radius.** At about 17 kpc it sits near the disc edge (§20). Satellites and the outer reach have no halo frame, and seed 1 has 17% of the stellar bodies within 2 r_t lying between r_t and 2 r_t.

### 4.2 Is a 2-D plane with a 3-D kernel and 3-D halos self-consistent?

- **Discs: yes, as a standard model.** A razor-thin disc in a spherical halo, with 1/r² gravity in the plane, is the textbook Toomre setup. Softening plays the disc thickness: ε 16 ≈ 1 kpc ≈ 0.15–0.2 r50.
- **Cosmic growth: acceptable.** A sheet grows as ω² = 2πGΣk rather than 3-D's scale-free 4πGρ̄, so it is bottom-up but faster at small scales. The density contrast's comoving growth term scales as a^-3, like 3-D.
- **Halos: a stand-in.** Grains from the plane are drained into a sphere whose in-plane force is spherical NFW. This works if one reads the halo as extending above and below the sheet. But mass moves by teleport, 50% per census, so the potential's shape jumps rather than flows.
  - Small mismatch: `sizeTarget` uses `COSMIC.dmMass` 15 while box grains weigh 30 (`model.ts:208`). r_t is √2 larger than the per-grain rule implies, as tuned, not a bug.
- **Two-body relaxation: no, and this is the real cost of the plane.**
  - In 3-D the velocity kick from encounters grows as ln(b_max/b_min). In a sheet with a 1/r² kernel it grows as ∫db/b² ∝ 1/b_min. So **softening, not N, sets the heating**, and it is large.

### 4.3 The relaxation bench (toy, `tmp/review/stage/harness/relax.ts`)

**Setup.** A planar exponential disc (r_d 50, total star mass 1,600) in a fixed NFW halo (M 6,000, r_t 250), hot like the game's discs (σ = 0.45 v_c, mean rotation 0.8 v_c). Direct-sum gravity, G 3.3, dt 1/30, 300 s (about 5–6 orbits at r50), 3 seeds.

**Measure.** dL² is the mean of ((L − L0)/L_circ)², the r.m.s. diffusion of angular momentum. The control without star–star forces gives 5e-29.

| N (m each) | ε 4 | ε 8 | ε 16 | ε 32 |
|---|---|---|---|---|
| 100 (16) | 0.90 | 0.67 | **0.31** | 0.070 |
| 200 (8) | 1.26 | 0.52 | **0.16** | 0.044 |
| 400 (4) | 0.46 | 0.26 | **0.085** | 0.023 |

**Reading.**
- The ε 4–8 columns are saturated: N 200 exceeds N 100 at ε 4. Take slopes from ε 16 → 32: **×3.6–4.4 per doubling of ε**, against about ×1.2 in 3-D.
- At fixed ε, dL² scales about as **1/N**, that is, as the body mass.
- At the game's ε 16 and N 100–200, stars random-walk by 40–55% of their circular angular momentum within 5 min (about 0.8 Gyr). Real discs: essentially zero over a Hubble time.
- Total star mass is held at 1,600, so the 1/N trend is discreteness noise: the same disc in fewer, heavier bodies heats faster. That is the signature of two-body (granular) heating, not of the disc's smooth potential.
- The disc is partly self-gravitating, so collective (swing-amplified) noise is mixed in. The direction and size are robust; the exponents are approximate.
- By the m² law, one heavy body passing through a disc heats like many light ones: a hole of 300 like about (300/8)² ≈ 1,400 average stars, and the 1,000–6,000 remnants of fault 5 more. This is the scaling, not a measurement, and it overstates a hole that sits still at the centre.

**This is why §17–21 found hot discs and no arms.** The fix is fewer effective perturbers (bigger N, smaller m) or smoother gravity, not better tuning.

## 5. Galaxy model v2: three options (question 5)

Standing rules hold for every option:
- stars stay free bodies (C asks the owner to change how they *attract*, not that they stop being bodies);
- speed within 10%;
- stars within ±20%;
- 5,000 bodies;
- one save reset shared with the other re-pins;
- each change behind a switch, bit-identical when off.

Speed baselines are from the perf tables: step 2.6–4.3 ms single-thread over 0–60 min; the halo field costs 0.20–0.26 ms (5–10%).

`tmp/perf/perf.md` (now written) adds room. Its bit-identical package A+B+C makes the threaded step ×0.70–0.78 and the Chrome speed ×1.26–1.32, worth about +30–46% bodies at today's speed. Halo field on helpers and a loop interchange (−21 to −29% on that loop) are next. B's costs, and the field cost of more halos, fit inside that room. C's fit probably does too, but should be measured after the package lands.

### 5.1 Option A: repair the seams (incremental)

**Sim:**
1. **Hole friction plus central hysteresis.**
   - Hole friction is already built (`smbh.ts:272–311`, a Chandrasekhar drag against the host's NFW density through `frictionRate`), but it is off (`SMBH.friction` 0).
   - It also skips every hole of mass ≤ `SMBH.frictionMass` 300 (line 287). Box holes are capped at max(150, 10% of host stars). In seed 1 they are 150–235 up to 60 min and only briefly reach 727–850 at 120–150 min, so **turning the knob on today would do almost nothing**.
   - It may also be behind the spin plan's "open bug" (line 400: the friction variants matched their no-friction twins). That is unchecked, because the hole masses of that legacy bench are not recorded.
   - Fix: turn it on and drop `frictionMass` to about 100 (or 0).
   - Whether friction alone stops the flips is **unmeasured**. The sticky central rule below fixes the title either way.
   - A hole becomes central inside 0.2 r_t and stops being central only beyond 0.35 r_t, or when a heavier hole has been inside for 2 censuses.
   - Holes from merged halos then sink and merge within a few orbits.
2. **Remnant limits, on the game's own scale.**
   - A white dwarf that grows past `BINARY.chandra` 5 explodes (Type Ia, as binaries already do) or collapses to a neutron star.
   - A neutron star past a set limit (about 2× `nsMass`, so about 8) collapses to a hole.
   - Or remnants stop absorbing gas grains in the box (`STAR_GROWTH.compactAccretes` false).
   - This removes the 1,000–6,000-mass "white dwarfs" and "neutron stars" and their heating.
3. **Recycle far gas.** A gas grain that stays beyond about 3 r_t of every halo for several censuses goes back into the reservoir (mass only).
   - This frees the `maxDust` budget so the feed can keep galaxies supplied.
   - Today 85–99% of gas sits far from halos from 90 min on, at the 2,500 cap.
4. **The name source.** The page names a galaxy from the covering halo record by membership share, not by "anchor within r_s".

**Page, cheap:**
- **Cap the tracker link** at a physical length (about 2–3 star softenings × the box's early spacing, so 150–300 units) instead of 0.2 × the stretched mean spacing (`cluster.ts:105–106`).
- Option B replaces this with the sim's own record anyway.

**Page:** the idfix work (per-frame centroid, own-name title, a "heart of" line with hysteresis).

| field | A |
|---|---|
| fixes | (b) at the root (the sticky rule for certain; friction unmeasured); impossible remnants, including the central "white dwarfs" heavier than their galaxies; the gas at its cap (whether that starves galaxies is untested); the stretched link; name flips |
| unknown | *(§8 has run this gate: seed 1 passes, the owner's seed fails narrowly, softening 32 fails.)* Whether the late unbinding stops. **Gate:** rerun seed 1 to 290 min and require ≥ 50% of stellar bodies within 2 r_t of a halo at 48 Gyr (today 3.6%). If it fails, look next at fault 2's granular heating; its remedies are C, or star softening 16 → 32 (×4 less heating in the toy, at the cost of disc detail and any hope of arms). |
| fidelity | Better holes, remnants and supply. Formation still stops at 8 min and discs are still hot. |
| speed | < 1% (census-rate work; per-step drag on ≤ 10 holes) |
| bodies | same |
| risk | low. The stars count barely moves; remnant caps change late star counts slightly. |
| save reset | yes |
| size | M (Haiku-sized items, Opus for the merge rule) |

### 5.2 Option B: galaxies as sim objects (medium, **recommended**)

**B = A, plus:**
1. **Dwarf halos, and subhalos so they survive.**
   - Lower the minimum halo (`minGrains` 40 → about 16) and raise `maxHalos` (16 → about 32), so dwarf-class halos (about 2×10¹⁰ M☉ and below) exist at all.
   - §2.4 measures what that alone does: more halos and groups at every mark, but most of the extra halos sink into big ones within 20–30 min. Hence the subhalo rule below.
   - When a halo falls into a much heavier one (mass ratio ≥ about 5), it becomes a subhalo record with a `parentUid` instead of merging on contact.
     - Each census strips it to its Jacobi radius in the host and returns the stripped mass to the host.
     - It sinks by the existing halo friction. In theory that is slow for small satellites (time ∝ M_host / M_sat). But §2.4's extra dwarf halos merged within 10–20 min, so whether the formula, early overlap or orbits drive that is open. Test the subhalo rule with and without `HALOS.friction` before relying on it.
     - It merges when it is stripped below the promotion mass or stays inside the host's r_s for 2 censuses.
   - Near-equal pairs merge as today; the probe shows that path is physical enough.
   - A subhalo's field is evaluated in full within about 4 of its own r_t. It tapers smoothly to zero over 4–6 r_t, and its mass is folded into the parent's far field, so there is no force jump and the field cost stays flat.
2. **A virial radius beside r_t.**
   - Keep today's force profile, tuned and gated.
   - Add R_out ≈ 3–4 r_t, used only for membership, satellites, capture reach and the page's outline. It is not a force.
3. **A sim-side galaxy record (the identity).**
   - A `galaxies` feature in the worker runs at a fixed sim cadence, every 2 sim-s. It reuses the binder (well, incumbency, link) with halo and subhalo seeds.
   - The uid comes from sim state and the record is saved. It carries `parentUid` (satellite of), `mergedFrom`, the central hole, centre and velocity.
   - Every frame ships a small galaxy table, about 20 rows × 8 floats. The page tracker becomes a reader: labels, outlines, follow and names read it.
4. **Optional, behind its own switch: halo-gated star formation.**
   - Stars form only where gas sits inside a halo, subhalo or live dark clump over a cooling mass.
   - That moves early field stars into galaxies, and `coolRate` is retuned to keep stars within ±20%.

| field | B |
|---|---|
| fixes, certain | All of A; (a) at the cause; hidden forming galaxies (a1); the same behaviour at 1× and 449×; merger trees; names and adoption that survive reloads and do not depend on speed |
| fixes, unmeasured | More galaxies (dwarfs and lasting satellites). **Gate:** `minGrains` 16 / `maxHalos` 32 must give more halos and tracked galaxies at 20–60 min than 11 / 7 / 4, on 3 seeds, within the speed and stars gates (§2.4 is the 1-seed first look). |
| fidelity | A halo hierarchy closer to the real one: dwarfs, satellites, stripping, slow sinking. Discs are still collisional, so hot, and galaxies still dissolve late (§2.3) unless the heaters of fault 2 and 5 go. |
| speed | Galaxy pass +2–3%. Subhalo field with cutoff +1–3% (8–16 subhalos × the bodies within 4 r_t). Census work negligible. **+3–6%**, plus the uncapped field cost of more top-level halos (19 against 12 early in the probe). Cull that field by distance too, or the 10% gate is at risk. |
| bodies | same. Subhalos are mass-0 anchors like halos. |
| risk | Medium. It moves the tracker into the worker (frame and save format) and changes the tuned halo graph, so the halo-count and stars gates must be re-measured on 3 seeds. M1's lesson applies: changing the dark budget moved halo timing. |
| save reset | yes (the same one) |
| size | L. About 4 batches: A, subhalos, galaxy record, page reader. |

### 5.3 Option C: smooth galaxies, star tracers (bold)

**C = B, plus a smooth, live stellar field per galaxy.**
1. **Fitted fields.** Each census fits the galaxy record's members to an exponential disc plus a Hernquist bulge (mass, scale, centre, velocity, spin axis sign). Their analytic fields carry a share (1 − f) of the galaxy's stellar mass, with f ≈ 0.1–0.25.
2. **Star gravity.** Star bodies gravitate with f·m and feel the tree, the halos and the smooth fields.
   - Their own mass (collisions, evolution, planets, holes' meals) is unchanged.
   - Each smooth field's reaction goes to its galaxy anchor exactly, as halos do today, so momentum is still conserved.
3. **Arms.**
   - The smooth disc can carry an m = 2 density wave with a pattern speed (Lin–Shu, the standard account of grand-design arms).
   - Gas, made colder by B's in-halo star formation, shocks on it, and young stars are born in the arms.
   - `arms.md` shows young stars alone are 10–20× too few, so the gas is the visible tracer. A cold-gas render is needed.

| field | C |
|---|---|
| fixes | All of B; hot discs (heating falls about as f²); physical arms and bars as patterns in the smooth field |
| fidelity | Collisionless galaxies as in reality. Disc shape and arms are a model fitted to the stars, not emergent. |
| speed | Smooth fields are O(N·G), like today's halo field (0.2–0.26 ms for about 12 halos). **About +8–12% on top of today, which is at or over the gate.** It needs the subhalo cutoff and a fit every census. |
| bodies | same |
| risk | **High.** It changes "attraction" for stars: an owner decision, given the standing "stars stay free bodies" rule. Every system that reads star mass for gravity (heating, quasar caps, encounter forecasts) shifts. The fitted field can fight the particles if the fit lags. |
| save reset | yes |
| size | XL. **Gating bench first:** §21.3 at box N. A 100–300-star disc in a halo with f = 0.2 must reach v/σ ≥ 1.5 after 10 rotations, and gas must respond to an m = 2 pattern at A ≥ 0.4. Then a box run for the gates. |

### 5.4 Recommendation

**B, built as A then B, in the one save reset.**
- **A** removes the prime suspects behind the owner's epoch (giant remnants, wandering holes), the gas sitting at its cap and the stretched link. It also fixes the hole-title flips. It is cheap, and its 48 Gyr gate says whether the late unbinding stops or whether heating (fault 2) needs C. *(§8 ran it. The gate splits by seed. By the post hoc retention measure, the unbinding stops for quiet galaxies; merger loss remains, and it is not C's ground.)*
- **B** turns "galaxy" from a page-side guess into the simulation's own object, which is what the owner asked for: rethink formation, then count galaxies.
  - Its identity gains are certain.
  - Its "more galaxies" gain, from dwarf halos, has a measured first look (§2.4) and a 3-seed gate.
- **Both** stay inside the speed, stars and body gates, and neither touches how stars attract.
- **C** is the only full fix for hot discs and granular heating, and the only route to arms. It should wait for B (its smooth fields hang off B's galaxy record), for its bench, and for the owner's consent to change how stars attract.

### 5.5 How B interacts with what is planned

- **Metallicity.**
  - A per-galaxy record with a well (halo or subhalo) is where metallicity belongs. Real metallicity tracks well depth, through how much ejecta a galaxy keeps.
  - Bodies are 10⁸-star super-particles, so a body's metallicity is a population mean, set at birth from its galaxy's gas.
  - Remnant caps (A2) keep enrichment events sane.
- **Neutron-star mergers.**
  - They need A2 (a neutron-star mass limit on the game's own scale, about 8) first.
  - At this scale, NS–NS body collisions are rare and set by softening. Today a 6,083-mass "neutron star" would count as one event. A per-galaxy merger rate (delay-time distribution after star formation), drawn as a game event in that galaxy, is more faithful than waiting for two NS bodies to collide.
  - The record from B is the natural owner of that rate.
- **Arms from young stars.** Not reachable under A or B (`arms.md`: 10–20× too few young stars; discs hot). C, with cold gas as the tracer, is the physical route. Under B the honest options are no arms, or a clearly decorative layer.
- **Galaxy names and adoption.**
  - B gives each galaxy a saved sim uid, so names, adoption and history survive reloads and do not depend on speed.
  - Merger rule: the main progenitor (most-bound, heavier halo) keeps the uid and name. An adopted galaxy's name should win if it is the main progenitor; otherwise its card ends with "merged into X".
  - During the satellite phase, the satellite keeps its name and gains "satellite of X", where today it vanishes at the merge radius.

## 6. Limits

- **Seed 1 only** for the 40-min diagnostics and the long run. It reproduces the known seed-1 log (1,304 stars at 40 min, as A2).
- The diagnostics' halo-less and satellite group split is an FoF-centroid heuristic. The census's cause table is the authority on groups.
- `stellarInRt` counts white dwarfs and neutron stars; `stars` does not.
- The relaxation bench is a toy: fixed halo, no gas, no star formation, equal masses, direct sum. The smooth-disc toy (`fbench.ts`) was written but not run; C is not the pick, and the toy is not C's gate.
- The late-epoch findings (§2.3) and both probes are seed 1 only. The owner's seed was not run in the review itself; §8 adds it, with the A-knob and softening-32 runs.
- `follow.ts` counts a star as "gone" when its id is absent an hour later. A death removes the star and adds a remnant with a new id, so "gone" includes deaths. `follow2.ts` splits them by age against `lifetimeOf`.
- Speed estimates for B and C are built from the measured phase costs, not from runs. Real-galaxy figures are from memory and rough.

## 7. Files

All under `tmp/review/`:
- **`stage/`:** an index copy (checkout-index) with node_modules symlinked. No `src` change.
- **`stage/harness/momentum.ts`:** the momentum audit. Output `out/mom-s1.jsonl`.
- **`stage/harness/diag.ts`:** the 40-min diagnostics. Output `out/diag-s1.jsonl`.
- **`stage/harness/diag-long.ts`:** the late-epoch run. Output `out/long-s1.jsonl`.
- **`stage/harness/relax.ts`:** the relaxation toy.
- **`stage/harness/fbench.ts`:** the smooth-disc toy (written, not run).
- **`stage/harness/probe.ts`:** runs `diag-long.ts` with `HALOS` knobs from the environment (`mergeFraction`, `minGrains`, `maxHalos`). Outputs `out/probe-mf.jsonl` and `out/probe-dw.jsonl`.
- **`stage/harness/dump.ts`:** whole-box snapshots at set marks, in `out/dump/s1-t{2400,5400,7200,10800,14400,17280}.json`.
- **`stage/harness/analyze.ts`:** per-snapshot halo occupancy, groups, boundness and the heaviest remnants.
- **`stage/harness/follow.ts`:** where a halo's stars are an hour later.
- **`stage/harness/follow2.ts`:** the same, split by binding energy, with deaths separated from absorption.
- **§8 gate runs:** `stage/harness/probe.ts`, which now also sets `COMPACT`, `HFRIC`, `HFMASS` and `SOFT`, and `stage/harness/probe-dump.ts`, the same with `dump.ts`. `diag-long.ts` gained the `gate` field. The summariser is `tools/hourly.py`. Outputs: `out/gate-{s1-A,s1-soft32,own-base,own-A}.jsonl`, `out/dumpA/`, `out/dumpOwnA/`.
- **Rerun** (one at a time):

  ```
  cd stage
  SEED=1 MIN=10 bun run harness/momentum.ts
  SEED=1 MIN=40 bun run harness/diag.ts
  SEED=1 MIN=290 EVERY=18000 bun run harness/diag-long.ts
  mergeFraction=0.08 SEED=1 MIN=60 bun run harness/probe.ts
  minGrains=16 maxHalos=32 SEED=1 MIN=60 bun run harness/probe.ts
  SEED=1 MARKS=2400,5400,7200,10800,14400,17280 OUT=../out/dump bun run harness/dump.ts
  bun run harness/analyze.ts ../out/dump/s1-t17280.json
  bun run harness/follow.ts ../out/dump/s1-t10800.json ../out/dump/s1-t14400.json 4
  bun run harness/relax.ts
  ```

## 8. Gate runs: does option A stop the late unbinding? (follow-up, 2026-11-20)

### 8.1 Answer

- **Seed 1: A passes.** 61.0% of stellar bodies are within 2 r_t of a halo at 290 min, against a gate of ≥ 50% and a base of 3.5%.
  - The share is flat from 180 to 290 min (61.6 → 61.0%). Over the same window the base fell from 40.7% to 3.5%.
- **Owner's seed (4103374828): A fails, narrowly.** It reaches 43.3% at 290 min, against a base of 7.5%.
  - Most of the loss falls in one window, 180–230 min, while two of its four halos (masses 11,880 and 22,620) merge.
  - After that merger the share is flat at 45–46% for 50 min (230–280 min).
- **Star softening 32 (seed 1): fails.** It reaches 42.2% at 290 min, against a base of 3.5%.
  - It holds about 53% until 240 min.
  - It then drops while its heaviest hole grows from 1,094 to 3,307. Its heaviest "white dwarf" had already reached 4,452 by 240 min.
- **Dominant heater: the heavy bodies.** These are the bloated remnants and the holes off centre.
  - Taking them out (A) raises the 48 Gyr share ×17 at seed 1 and ×6 at the owner's seed.
  - In both A runs, the Σm² of heavy bodies (mass > 50) within 2 r_t stays 4–10× that of the light ones.
  - Seed 1's base climbs instead: 19 → 301 → 3,575 → 11,759 at 120 → 180 → 240 → 288 min, while its central white dwarf grows 1,336 → 3,918 → 6,845. Its collapse runs on that same clock.
  - The owner's base peaks at 90 at 180 min (a 2,251 hole), then sits at 11–15, still 2–3× A's 4–5. Its collapse also spans two halo mergers (about 175 and 265 min). There, heavy bodies and mergers both contribute, in proportions these runs cannot separate.
- **What A leaves:**
  - **Stars lost while near-equal halos merge.** This happens in both A runs. Seed 1's only drop under A (77 → 62%) falls at 120–150 min, the window in which its 43,620 and 11,490 halos merge (at about 145 min).
  - **Not a leak from quiet halos.** In both A runs a quiet galaxy keeps its stars. Of the stars inside r_t, only 1.0–2.4% are beyond 3 r_t an hour later, against 54–69% in seed 1's base. No deeply bound star escapes (§8.5).
  - **Early debris.** The stellar bodies outside 2 r_t at 288 min are old: a median star age of 3.8–4.0 h, so born in the first hour. They are far out too, at a median of 28–64 r_t. Only 2–6 of them are younger than 48 min. So the owner's 43% is debris from early on and from the 225-min merger, not loss that is still going on.
  - **Cores lose stars without them dying.** Stars vanish from A's cores before the end of their lives: 20–35% of the stars inside r_t per hour, against 3% in the base. The sink is not identified.
    - The pinned hole is the prime suspect.
    - Denser cores, with more star–star mergers whose products then die, could also explain it (§8.4).
    - This shrinks galaxies, but it barely moves the share.
- **For the decision:**
  - A removes the dominant heater at both seeds and is the necessary first step.
  - A alone does not clear the gate at every seed.
  - The C-free fallback (softening 32) does no better than A, and it lets the heavy bodies grow even larger.
  - **The gate as written splits:** seed 1 passes, the owner's seed fails, and softening 32 fails.
  - **Does A stop the late unbinding? Yes, for quiet galaxies,** by the post hoc retention measure (§8.5).
  - What is left is loss during halo mergers. That is not C's ground. Whether it is an A-level seam or needs B's subhalos is untested (§8.4). The late collapse does not call for C.
  - B stays the recommendation, with three corrections to A:
    - A must include the real remnant cap (§8.4).
    - A must include the sticky central rule, since friction alone does not stop the flips.
    - The core loss needs an event trace before A ships. If the pinned hole is the sink, tune the friction strength or the hole's cap on its meals.

### 8.2 Setup

- **Code.**
  - The stage copy is at 273e900. The repo HEAD is now c0d5e2c, a perf commit that states bit-identical results (goldens, plus the same state hash at 0, 2 and 6 helper threads).
  - No `src` change. The harness `stage/harness/probe.ts` sets existing config objects from the environment before the region is created, then runs `diag-long.ts`.
  - Single-threaded (`threads: 0`). Each run went to 290 sim-min with a sample every 10 min. At most two sims ran at once.
- **A-knobs:**
  - `STAR_GROWTH.compactAccretes` false.
  - `SMBH.friction` 1. This is the legacy spin bench's "on" (spin plan line 278: `holeFriction: 1`).
  - `SMBH.frictionMass` 0.
- **Softening 32.**
  - `DISCS.softening` 32. `boxSoftening` (`cosmos.ts:77–84`) applies it to stars, white dwarfs, neutron stars and holes alike, so it also halves the well of every heavy body.
  - Its first samples differ from the base run (2,317 against 2,206 bodies at 10 min), so the knob took effect.
- **Measures:**
  - **Share:** stars + white dwarfs + neutron stars within 2 r_t of the nearest anchor, divided by all of them. Holes are excluded. This is the same definition as the 3.6% baseline: the long run gives 3.5% at 290 min and the 288-min dump gives 3.6%.
  - **Tracker groups ≥ 8:** the game tracker's raw FoF, with link 0.2 × the mean spacing (uncapped).
  - **FoF 90 ≥ 8:** a fixed link of 90 over all stellar bodies, holes included.
  - **Flips:** changes of `capState(region).central`, sampled every 60 steps and counted per hour.
  - **Hole offset:** the heaviest hole anywhere in the box, measured to its nearest anchor in units of r_t. Also q90 of the heaviest hole inside each halo's r_t.
- **Seed 1 base** reuses `out/long-s1.jsonl`, which has a sample every 10 min. Its hole offsets and fixed-link groups come from the 120/180/240/288-min dumps (`analyze.ts`).

### 8.3 Hourly results

**Share within 2 r_t** (the gate is ≥ 50% at 290 min):

| run | 60 | 120 | 180 | 240 | 290 | gate |
|---|---|---|---|---|---|---|
| seed 1, base | 56.0% | 56.4% | 40.7% | 10.8% | **3.5%** | fail |
| seed 1, A | 77.7% | 76.9% | 61.6% | 60.7% | **61.0%** | **pass** |
| seed 1, softening 32 | 72.5% | 65.9% | 53.8% | 53.0% | **42.2%** | fail |
| owner, base | 66.5% | 62.8% | 29.4% | 11.5% | **7.5%** | fail |
| owner, A | 79.4% | 75.5% | 68.4% | 45.5% | **43.3%** | fail (narrow) |

**Per run, at 60 / 120 / 180 / 240 / 290 min:**

| run | halos | tracker groups ≥ 8 | FoF 90 ≥ 8 | heaviest WD | heaviest NS | heaviest hole (offset, r_t) | hole q90 inside r_t | flips per hour | stars (against base) |
|---|---|---|---|---|---|---|---|---|---|
| s1 base | 4/3/3/3/3 | 7/5/5/4/5 | –/3/10/3/0 | 1,114/1,336/3,918/6,845/6,995 | 5,395/117/102/102/102 | 235/727 (0.13)/150 (0.58)/150 (4.9)/150 (27.9) | 0.50/0.14/0.74/none/none | 102/207/126/96/0 | 1,504/2,233/1,979/1,732/1,646 |
| s1 A | 4/3/2/2/2 | 9/3/2/2/2 | 10/6/7/8/6 | 55/137/406/314/296 | 23/58/23/35/6 | 800 (0)/946 (0)/1,074 (0)/1,060 (0)/1,142 (0) | 0.30/0.001/0.001/0.001/0.001 | 97/272/75/0/0 | +72%/+34%/+53%/+68%/+77% |
| s1 soft32 | 3/2/2/2/2 | 11/3/6/2/3 | 10/5/9/4/7 | 2,651/1,758/1,194/4,452/1,809 | 0/4/4/4/4 | 394 (0.01)/1,148 (0.03)/828 (0.04)/1,094 (0.11)/3,307 (0.02) | 0.21/0.07/0.06/0.16/0.04 | 36/67/90/0/0 | +25%/+7%/+12%/+17%/+8% |
| own base | 5/4/3/3/2 | 8/6/9/7/11 | 7/2/3/2/1 | 835/1,750/433/375/375 | 1,261/188/196/196/206 | 420 (0.01)/445 (0.04)/2,251 (0.02)/203 (0.01)/302 (0.01) | 0.57/0.23/0.46/0.06/0.04 | 148/127/209/63/16 | 1,928/2,231/2,178/1,949/1,809 |
| own A | 5/4/4/3/3 | 9/4/5/5/13 | 8/7/4/7/6 | 98/144/211/196/168 | 37/76/76/76/76 | 551 (0)/600 (0)/602 (0)/482 (0)/375 (0.02) | 0.30/0.003/0.007/0.005/0.005 | 58/9/0/9/0 | +41%/+42%/+44%/+50%/+54% |

Notes on the table:
- Flips in the first column are for 0–60 min.
- In seed 1's base, the 0 flips at 290 min mean that no hole is inside any r_t, not that the title is stable.
- The heaviest hole there is a 150 sitting 28 r_t from any halo.
- The base's 60-min hole offset is not recorded. Its q90 at 60 min comes from the live sample.

### 8.4 What the runs say about each heater

- **Remnants: a large share of the heat.**
  - In seed 1's base, the collapse (56% → 41% → 11% → 3.5%) tracks the central white dwarf's growth (1,336 → 3,918 → 6,845).
  - Its softened well, G m/ε ≈ 1,400 at 6,845, is deeper than the halo's own centre, about 1,060.
  - Under A that white dwarf never exceeds 406.
  - **The existing knob is leaky.** `compactAccretes` false holds only dust, comet and planet meals (`growthHeld`, `accretion.ts:50–66`). White dwarfs and neutron stars still absorb stars and other remnants. That is why the heaviest white dwarf under A is still 296–406 at seed 1 and 168–211 at the owner's seed: about 50–100× the game's own 4.2.
  - The real cap in §5.1 item 2 (Type Ia above `BINARY.chandra` 5, collapse above about 8) would remove the rest, so it is required, not optional. Today's gate result is for a partial cap.
- **Holes: a share of the heat, and the cause of most title flips.**
  - With friction 1 and `frictionMass` 0, the drag clearly engages. The heaviest hole sits at 0–0.02 r_t in both A runs. Hole q90 inside r_t is ≤ 0.007 from 120 min, against 0.14–0.74 (seed 1) and 0.06–0.57 (owner) in the bases.
  - The owner's base grows a 2,251 hole by 180 min, and its collapse starts earlier than seed 1's (29% at 180 min, against 41%). Its heaviest body is a neutron star at 60 min (1,261), a white dwarf at 120 min (1,750) and the hole at 180 min.
  - **Remnants against holes is not separated.** A changes both at once. At seed 1 the evidence leans to the remnants: late on its holes are 150 and outside every r_t. At the owner's seed it is mixed.
  - **Friction alone does not stop the flips.**
    - At the owner's seed they fall from 148/127/209 to 58/9/0 per hour.
    - At seed 1 they do not fall for two hours (97/272 against 102/207). Several holes sink to the same centre and trade "heaviest" until they merge.
    - The sticky central rule (§5.1 item 1) is still needed.
- **Granular heating: present, not dominant at this N.**
  - Softening 32 cuts it about ×4 in the toy, but also halves every heavy body's well. It lets the remnants and holes grow larger (white dwarf 4,452, hole 3,307), and its final drop (53 → 42%) tracks the hole's growth.
  - So softening 32 is not a clean granular-heating test. Even so, it is no better than A and costs disc detail.
  - Under A, the heavy bodies' Σm² within 2 r_t falls to 4–10× the light bodies' (seed 1's base: 19× at 120 min, climbing to 11,759×). The biggest heavy body left is the hole, and it sits on the centre.
  - Under A, quiet galaxies lose only 1.0–2.4% of their stars per hour beyond 3 r_t (§8.5). Once the heavy bodies are tamed, granular heating at this N is small on a 48 Gyr horizon. Disc heat (v/σ) is a separate matter and was not measured here.
- **Cores lose stars that do not die: sink not identified.**
  - Under A, 280–321 stars per window vanish from seed 1's main core before their `lifetimeOf`, against 16 in the base. At the owner's quiet halo the figure is 164–264.
  - The absorbed mass is 1,525–1,675 per window (seed 1). Surviving stars, white dwarfs and neutron stars gained only about 350 of it. That bookkeeping counts star–star meals, since `growthHeld` does not hold them.
  - **The pinned hole is the prime suspect.** It sits at its cap (1,060–1,142), and `ventSurplus` (`blackHoleJets.ts:322–360`) sends the surplus to the hot halo, or to the void when feedback is off. That would hide its meals.
  - **Not excluded:** A's cores are much denser, so star–star mergers whose products then die within the window would also count as "absorbed". Nothing here isolates friction as the cause.
  - An event trace (`blackHoleCapture` against star–star absorption) would settle it.
- **Mergers: the main loss left under A. The mechanism is open.**
  - At the owner's seed, halos 2 and 3 lose most of their inner stars during 190–220 min (276 → 84 and 573 → 197 within r_t). The census joins them only at about 225 min.
  - So the loss is in the approach, not in the instant mass transfer.
  - Over the same window, the stars' mean velocity departs from their anchor's (the `coh` dv/v_c column). For halo 2 it rises to 0.17–0.24 v_c, and for halo 3 it peaks at 0.31. The quiet halo 1 stays mostly at 0.03–0.10.
  - That fits §1.3: halo–halo friction (`HALOS.friction` 1) brakes the anchors only, so in a merger the anchors sink and leave their stars behind.
  - If so, it is an A-level seam: apply the drag to the members too, or weaken it. B's subhalos, which strip and sink gradually, are the other remedy. Neither is tested.
  - Seed 1's A drop falls in its own merger window.
- **Confound: more stars.**
  - A turns the gas that remnants ate into stars: +34–77% stars at seed 1 and +41–54% at the owner's seed. Both A runs sit at the body cap (4,940) from 60–120 min.
  - Granular heating scales as 1/N, so part of A's gain may come from more stars. The runs cannot separate the two.
  - For the stars gate this is a gain. For bodies it is the same cap.

### 8.5 Retention check (A-knob dumps at 180 / 240 / 288 min)

Dumps of the two A runs at 180, 240 and 288 min. These are reruns with the same knobs; the 180-min state matches the gate run exactly (white dwarf 406, hole 1,074). Seed 1's base dumps are reused. The window is 180 → 240 min, or 240 → 288 min where marked.

Fates are classed with `follow2.ts`:
- Each star inside a halo's r_t at the start is followed by id to the end.
- "Died" means its age reached `lifetimeOf` its mass. "Absorbed" means it vanished before that.
- Distances at the end are to the same halo (for the owner's halo 3, the merged halo).

| run, halo (mass) | window | stars inside r_t | in < 1 r_t | 1–3 r_t | **beyond 3 r_t** | died | absorbed | deeply bound (E < −2 v_c²) beyond 3 r_t |
|---|---|---|---|---|---|---|---|---|
| seed 1 base, uid 4 (44k) | 180 → 240 | 477 | 60 | 68 | **257 (54%)** | 76 | 16 | 67 of 138 |
| seed 1 base, uid 4 | 240 → 288 | 97 | 13 | 9 | **67 (69%)** | 8 | 0 | 12 of 24 |
| seed 1 A, uid 9 (55k) | 180 → 240 | 1,357 | 572 | 154 | **14 (1.0%)** | 296 | 321 | 0 of 587 |
| seed 1 A, uid 9 | 240 → 288 | 1,312 | 627 | 148 | **16 (1.2%)** | 241 | 280 | 0 of 529 |
| owner A, uid 1 (24k, quiet) | 180 → 240 | 748 | 270 | 82 | **12 (1.6%)** | 120 | 264 | 0 of 344 |
| owner A, uid 1 | 240 → 288 | 707 | 334 | 105 | **17 (2.4%)** | 87 | 164 | 0 of 266 |
| owner A, uid 3 (22.6k, merging with uid 2) | 180 → 240 | 818 | 95 | 98 | **253 (31%)** | 156 | 216 | 63 of 424 |
| owner A, uid 3 (merged, 34.5k) | 240 → 288 | 386 | 217 | 35 | **10 (2.6%)** | 59 | 65 | 0 of 135 |

What the table shows:
- **Quiet galaxies:** under A they keep their stars, at 1.0–2.4% beyond 3 r_t per window. In seed 1's base, 54–69% go beyond 3 r_t and half the deeply bound ones go.
- **The merger hour:** at the owner's seed it ejects 31% of the merging halo's stars beyond 3 r_t, including 15% of the deeply bound ones. Its partner halo 2 (11.9k) loses 75 of 335 stellar bodies beyond 3 r_t of any halo, and halo 1 loses 12 of 766 over the same window.
- **The outside population at 288 min is old debris:**

| run | inside 2 r_t | outside | star age q50 inside / outside (s) | outside stars younger than 48 min | distance from the nearest halo, q50 / q90 (r_t) |
|---|---|---|---|---|---|
| seed 1 base | 74 | 1,999 | 11,449 / 14,062 | 0 of 1,587 | 98 / 1,138 |
| seed 1 A | 1,983 | 1,282 | 5,905 / 14,548 | 2 of 995 | 28 / 897 |
| owner A | 1,397 | 1,793 | 5,730 / 13,732 | 6 of 1,463 | 64 / 706 |

- **Retention, not fresh formation:**
  - Under A the galaxies' stars are young (born in the last 1.6 h), because the core turns over. Stars die or are eaten, and new ones form in place.
  - The stars outside were born in the first hour.
  - So A's 61% at seed 1 is retention: almost no star leaves a quiet galaxy.
  - The owner's 43% is limited by debris thrown out early and in the 225-min merger.
  - The gate as written counts all of that debris. A 48 Gyr gate on "stars leaving quiet galaxies per hour" would be the sharper test of A.

### 8.6 The owner's seed against seed 1, and against the owner's screenshot

- **At 48 Gyr (290 min, a = 479; ×449 is about 287 min):**
  - **Base:** 2 halos (59,100 and 6,300), after a third merger at about 265 min.
  - **Bodies:** 4,937, against 4,749 in the screenshot.
  - **The tracker:** 10–11 groups ≥ 8 at 280–290 min, with a link of 8,480–10,159. One group holds 1,237 bodies and the next holds 21.
  - **Fixed-link FoF 90:** one group ≥ 8 (69 bodies).
- **The screenshot may be seed 1, not 4103374828. Please confirm.**
  - Seed 1's base has 4,755 bodies at 280 min, 4,754 at 288 and 4,751 at 290. That is within 2–6 of the screenshot's 4,749.
  - The owner's seed has 4,937–4,939, which is 190 more. The new HEAD is stated to be bit-identical, so that gap is not code drift.
  - Seed 1 at 280–290 min:
    - 3 halos (44.2k, 11.6k, 8.3k);
    - 5 tracker groups ≥ 8 with link 8,935–10,702, sized 1,231–1,234, 21–22, 11–13, 9–13 and 8–9;
    - 2 of those groups ≥ 20.
  - The HUD counts through the binder (`src/galaxies/binding.ts`), which adds a bound test and join/release hysteresis on top of the FoF. The harness does not reproduce it. Seed 1's "5 groups, 3 halos" fits a HUD "4" at least as well as the owner's seed's "10–11 groups, 2 halos".
- **Differences from seed 1:**
  - **More, more nearly equal halos.** At 60 min the owner's seed has 5 (22.8k, 16.4k, 11.6k, 7.7k, 6.2k), where seed 1 has one 43k halo and three small ones.
  - **More late mergers.** The base has two (at about 175 and 265 min) and the A run has one (at about 225 min). Seed 1's base has none after 120 min.
  - **Earlier collapse:** 29% at 180 min, against 41%.
  - **Different heavy bodies.**
    - At the owner's seed the heaviest body passes from a neutron star (1,261 at 60 min) to a white dwarf (1,750 at 120 min) to a hole (2,251 at 180 min). Its heaviest white dwarf peaks at 1,750, against 6,995 at seed 1.
    - Its heaviest neutron star is 206 at 48 Gyr, about 345 r_t from any halo. Seed 1's is 102.
  - **What A does here:** more for flips (563 → 76 over 290 min, ×7 fewer) and less for the share (43% against 61%), because of the 225-min merger.
- **Same as seed 1:**
  - The tracker link stretches to about 10,000 units.
  - Nearly every tracked "galaxy" at 48 Gyr is debris or a stretched grouping.
  - The A runs keep 2–3 real galaxies. Their fixed-link FoF 90 groups at 290 min hold 1,536 and 202 bodies (seed 1) and 588, 502 and 58 (owner), against 69 or none in the bases.

### 8.7 Limits of the gate runs, and how to rerun them

- **One run per configuration and seed, and the runs are chaotic.**
  - Merger histories differ between base and A at the same seed. The owner's base merges its 24k and 11.7k halos at about 175 min; under A it is the 11.9k and 22.6k halos, at about 225 min.
  - A merger moves the share by 15–24 points, so a 43% against 50% verdict at one seed is within merger luck.
  - Three seeds would settle it.
- **The A-knobs are partial.**
  - `compactAccretes` leaks, as described above.
  - There is no sticky central rule, no gas recycling and no tracker cap.
  - These runs therefore test A's two heavy-body levers, not all of A.
- **Softening 32** also halves the heavy bodies' wells. It is not a clean granular-heating test.
- **The hole-consumption reading is inferred** from mass bookkeeping. No event trace was taken.
- **Not measured here:** disc heat (v/σ) and speed.
- **Rerun** (at most two at a time, from `stage/`):

  ```
  SEED=4103374828 MIN=290 EVERY=18000 bun run harness/probe.ts > ../out/gate-own-base.jsonl
  COMPACT=false HFRIC=1 HFMASS=0 SEED=1 MIN=290 EVERY=18000 bun run harness/probe.ts > ../out/gate-s1-A.jsonl
  COMPACT=false HFRIC=1 HFMASS=0 SEED=4103374828 MIN=290 EVERY=18000 bun run harness/probe.ts > ../out/gate-own-A.jsonl
  SOFT=32 SEED=1 MIN=290 EVERY=18000 bun run harness/probe.ts > ../out/gate-s1-soft32.jsonl
  COMPACT=false HFRIC=1 HFMASS=0 SEED=1 MARKS=10800,14400,17280 OUT=../out/dumpA bun run harness/probe-dump.ts
  bun run harness/follow2.ts ../out/dumpA/s1-t10800.json ../out/dumpA/s1-t14400.json 9
  python3 ../tools/hourly.py ../out/gate-s1-A.jsonl
  ```

## 9. Option A: diagnosis and design (2026-11-21)

### 9.1 Answers in one screen

**Verdict.** The frozen A design (§9.8) passes the galaxy gates at all three seeds. It fails two gates, both late in the run, and both need a decision from the owner (§9.9).
- **Passes:**
  - share of stellar bodies within 2 r_t at 290 min: 85.7% / 83.1% / 88.3% (seed 1 / seed 2 / owner), against a gate of 50% and bases of 3.5% / 16.7% / 7.5%;
  - field share 1.5–3.3%;
  - 10-min retention 97.5–98.3%;
  - central flips 61–94× fewer;
  - the heaviest white dwarf at any 10-min mark is 4 and the heaviest neutron star 7 (limits 4.2 and 7; it was 484 before);
  - speed over 0–60 min, in lockstep at three seeds: 0.81–1.04× the base;
  - the crunch and rip fates on time at seed 1, with a body peak of 4,542.
- **Fail, stars late.** From 170–230 min on, A holds 2,090–2,480 stars while the base falls to 1,440–1,810 by 290 min, so 7–13 of the 29 marks per seed sit 22–54% above the base (plus 3 earlier marks at seed 1 and 1 at seed 2 just outside the band). By then the base has stopped forming stars (0–2 per 10 min at seed 2). Even with no births after 180 min, A would stay above the band, so no star-formation lever can pass this gate without undoing Q1's fix.
- **Fail, speed late.** Over 180–290 min at seed 2, A's step takes 1.24–1.57× the base's in lockstep (noise 0.995–1.001), and the gap widens as the base's galaxies come apart and A's hold. Three quarters of the excess is the gravity tree; A's own rules cost +0.005 ms per step. The review's earlier "< 1%" for A counted only the rules, and B inherits this cost. 60–180 min was not measured. The options are a body budget under A, the `tmp/perf/perf.md` speed package, or accepting the cost; none is measured.

**The four questions:**
- **Q1, core loss: star–star collisions, not the pinned hole** (§9.3).
  - Inside r_t, A loses 33.5% (seed 1) and 42.5% (owner's seed) of its stars per hour to `starStar` contacts, and 48–57% of the core. The central hole takes 1.4–2.6%.
  - 90% of those contacts are faster than the pair's escape speed, and `starStar` has no speed test.
  - **Fix:** a fast pair (v_rel ≥ v_esc) passes through; slow contacts merge as today. In the paired replay, collisions fall from 1,507 to 143 per hour, and the core's hourly loss from 79% to 31%, most of it now deaths and the growing central hole.
- **Q2, merger loss: no, friction braking only the anchors is not the cause** (§9.4).
  - Kicking every bound star with its halo's friction moves the loss only from 30.7% to 28.7%. Equalising the pair pull makes it worse (32.3%), and friction off makes it 43.7%.
  - The cause is two rigid halos passing at 0.8 r_t for 30 min, because the census merges them only at 0.07 r_t.
  - **Fix within A:** merge a bound pair at d < 0.5 (r_t,A + r_t,B), with wrapped offsets. The merge comes 21 min earlier, and the loss falls to 18.0% and 17.1%.
  - **B's subhalos** must strip tidally, sink with their bound mass, end inside the host and keep the census identity.
- **Q3, the dead-star cap** (§9.5).
  - A white dwarf over 4.2 explodes as a Type Ia (ejecta, no remnant). A neutron star over 7 collapses into a hole of its mass.
  - Mass that cannot become particles goes to the host halo's hot gas, never onto a remnant.
  - It is a 2 Hz `post` system at order 27 in a new `remnantLimits.ts`. `typeIa` is already in the feed; `remnantCollapsed` is new.
  - The heaviest white dwarf falls from 484 to 4 (at the 10-min marks, in whole units). In the frozen design nothing needed venting, so the vent path is specified and screened, not gated.
- **Q4, the sticky central title** (§9.6).
  - 81% of seed 1's flips came from one hole sloshing at r_t between the halo path and the friends-of-friends path.
  - **Rule:** each hole has one home halo (smallest d / r_t). The incumbent keeps the title while it stays inside its home halo. A rival takes it only from within 0.2 r_t, 1.25× heavier, for 3 censuses in a row. There is no group path in the box, and `runFacts` stops overwriting the title.

**The governor** (§9.7). A keeps its galaxies' gas, so it makes more stars. Under A, half of all stellar ejecta leaves the box as a galactic wind that never cools back. This holds stars and speed in the first hour, not late.

### 9.2 Setup

- **Code.** A fresh index copy at HEAD c512813 (`tmp/galaxyA/stage`), with a pristine twin (`tmp/galaxyA/base`) for timing. The sim is bit-identical to 273e900 (no golden moved since), so §8's base runs (`out/long-s1.jsonl`, `out/gate-own-base.jsonl`) stay valid. With every prototype switch off, the stage reproduces the repo's state hash (628659bca197c2f8 at 3 min, seed 1) and the §8 A-knob run line for line.
- **Prototypes** sit in the stage behind a `PROTO` object in `config.ts` that the harness sets from the environment. None of it is the deliverable; §9.8 is.
- **Harness** `stage/harness/trace.ts` (with `knobs.ts`, `report.ts`, `tracking.ts`):
  - every §8 measure (share within 2 r_t, groups, heaviest remnants, flips), per 10-min window;
  - an **exit tracer**: every star removal is caught on `region.removeBody` and matched to its event (`starDied`, `starCollision`, `blackHoleCapture`). Stars have no other removal path in the code, and the unmatched count is 0 in every window of every run;
  - **follow-by-id**: the stars inside each halo's r_t at a mark are found again an hour later (alive within 1 / 1–3 / beyond 3 r_t, or gone, with the cause and the place of the exit);
  - a **flip tracer**: each change of a hole's `central` flag at each SMBH census, with its path (halo or friends-of-friends group), the halo that claimed it before and after, its distance in r_t and its nearest rival;
  - an **encounter log** every 5–10 s for halo pairs within 1.5 (r_t + r_t): separation, relative speed, the friction rate and deceleration, the pair-force mismatch (below), and each galaxy's inner stars' offset and mean velocity against its anchor;
  - **snapshots** (`takeSave` + `node:v8`) for exact resumes, and the page's real `GalaxyTracker` run in-process every 8 sim-s for field share and retention (`TRACK=1`).
- **One sim at a time** through a job queue (`tools/runner.sh`). Mechanism tests are paired resumes from the same snapshot; gates are fresh runs from the bang.

### 9.3 Q1: why A's cores lose stars

**Answer: star–star collisions, not the pinned hole.** Every star that leaves a core under A was caught at its removal and matched to its event. The runs are the §8 A runs, reproduced exactly: seed 1 (`galaxyA/out/T1-s1-Aknobs.jsonl`, 290 min) and the owner's seed (`T2-own-Aknobs.jsonl`, to 181 min). The table counts one-hour follows of every halo holding at least 40 stars:
- seed 1: 60→120, 120→180 and 180→240 min, which is 5,388 stars inside r_t and 1,591 in the core (< 0.25 r_t);
- the owner's seed: 60→120 and 120→180 min, which is 4,051 stars inside r_t and 1,345 in the core.

The fate is the star's fate within the hour, as a share of the stars it started with.

| fate within the hour | seed 1, inside r_t | seed 1, core | owner, inside r_t | owner, core |
|---|---|---|---|---|
| **destroyed in a star–star collision** | **33.5%** | **47.6%** | **42.5%** | **57.2%** |
| eaten by the central (pinned) hole | 1.4% | 4.0% | 2.6% | 5.9% |
| eaten by another hole in the galaxy | 3.2% | 8.4% | 2.0% | 4.0% |
| died of age (became a white dwarf, neutron star or hole) | 8.0% | 6.8% | 7.0% | 5.6% |
| thrown beyond 3 r_t | 5.7% | 1.4% | 7.8% | 3.1% |
| cap or LOD, converted, other | 0 | 0 | 0 | 0 |

- **The removal ledger is complete.** Every star removal in every window matches a `starDied`, `starCollision` or `blackHoleCapture` event (the unmatched count is 0). No cap, LOD or conversion path removes stars.
- **§8's "died" column was too big.** §8.5 classed a missing star as "died" when its age had passed its lifetime by the end of the dump window. The event log shows that half of those collided first. The total gone matches exactly (617 of 1,357 for uid 9 at 180→240), but the split is 148 deaths and 389 collisions, not 296 and 321.
- **Which collisions.** 90% are fast: the two bodies meet above their mutual escape speed (`speedRatio` ≥ 1 in the `starCollision` log), and 90% involve two stars older than 5 s. `starStar` (`accretion.ts`) has no speed test: any contact inside `starContactScale × (r_i + r_j)` removes both stars. In the main halo at 60→120 min, 81% of the stars lost this way left no star behind (all gas, or gas and a small remnant) and 19% merged into a heavier star. The gas forms new stars in place. This is the "core turns over" of §8.5 and the source of A's young galaxy stars.
- **Why A and not the base.** A keeps its stars in the core, and in 2D the contact rate per star grows with the surface density n: rate ≈ n · 2 r_c · v_rel. Under A the core holds 380–410 stars inside 0.25 r_t of the main halo. The base core holds about 100 at 60 min and fewer later, because the base throws its stars out (28–32% per hour beyond 3 r_t at 60→120 min, 54–69% later, §8.5). The base trace confirms it (`galaxyA/out/B-s1-base120.jsonl`, seed 1, the same 60→120 min follow of the same main halo, 44k):
  - base: 383 stars inside r_t and 100 in the core; 10% and 14% of them destroyed in collisions within the hour, and 28% and 32% thrown beyond 3 r_t;
  - A knobs (T1): 1,025 inside r_t and 387 in the core; 47% and 68% destroyed in collisions, 1% and 0% thrown out.
  - The core holds 3.9 times the base's stars, and the per-star collision rate is 4.9 times the base's. That fits a contact rate that grows with the density.
  - So the base loses its core stars to the field, and A, which keeps them, loses them to contacts instead.
- **The fix: fast star pairs pass through (`starPass`).** In the box, a star body stands for a whole cluster. Two clusters that meet faster than their mutual escape speed fly through each other; they do not turn into gas. Rule: in `starStar`, when `region.cosmic !== null` and `relativeSpeed(i, j) ≥ escapeSpeed(i, j)`, return without touching either star. Slow contacts keep today's merge. A paired replay from the same 60-min snapshot (seed 1, A knobs, `R-q1pass-s1.jsonl`) shows the effect over 60→120 min:
  - star–star collisions fall from 1,507 to 143;
  - the main halo's core loses 31% of its stars in the hour instead of 79%. The 31% is 13% deaths, 11% the central hole, 4% collisions and 3% other holes. Of the central hole's 11%, 7.5 points come while it is still below its cap and growing toward 0.1 × host stellar mass, which is the SMBH growth channel working as meant;
  - the cost is 6% more stars at 120 min (3,169 against 3,002), which the governor (§9.7) absorbs.
- **The pinned hole is not the cause.** The central hole takes 1.4% per hour of the stars inside r_t. Other holes inside the galaxy (stellar holes from collisions and deaths, and the losing hole of a merger awaiting its merge) take twice that.

### 9.4 Q2: merger loss

**The hypothesis to test:** "halo friction brakes only the anchors". Chandrasekhar friction (`halos/friction.ts`, 10 Hz) slows each anchor but none of its stars, so a satellite's field would slide off its own stars during a merger.

**A second suspect in the same place: the pull mismatch.** Two anchors attract each other through `pairForceOnA` (`halos/model.ts`), which uses `enclosedFraction(d / (r_t,A + r_t,B))`. A satellite's stars feel the host through `enclosedFraction(d / r_t,host)`. Once d < r_t,host, the anchor feels less of the host than its own stars do. The values below are per unit mass at separation d, for the owner's 22.6k host and 11.9k satellite. They come from `pairForceOnA`, `enclosedFraction` and `frictionRate` at v_rel = v_c,host.

| d / r_t,host | friction on the satellite anchor | pull mismatch, satellite stars − anchor | host stars − anchor | satellite's own pull at 100 (holds its inner stars) |
|---|---|---|---|---|
| 1.0 | 0 | 0.12 | 0.06 | 1.32 |
| 0.5 | 0.020 | 0.33 | 0.30 | 1.32 |
| 0.25 | 0.10 | 0.79 | 0.76 | 1.32 |
| 0.1 | 0.63 | 1.70 | 1.80 | 1.32 |

- On paper the mismatch is 3–17 times the friction inside r_t, and it has no threshold.
- `pairCore` tests it: use `enclosedFraction(d / max(r_t,A, r_t,B))`. The pair force stays equal and opposite, and the satellite's anchor then feels exactly what its stars feel.

**The replays.** These are paired resumes at the owner's seed from the same snapshots, so the control is an exact resume: it reproduces the §8 run at every 10-min mark. Each run is followed to 20 min after the census merges halos 2 and 3. The loss counts the stars inside r_t at the start that end up beyond 3 r_t of every halo.

| arm (from 170 min) | merge at | halo 3 (22.6k) beyond 3 r_t | halo 2 (11.9k) beyond 3 r_t | mean friction while within 1 r_t,host | mean mismatch (old rule) |
|---|---|---|---|---|---|
| control | 230 min | 250 of 815 (30.7%) | 101 of 386 (26.2%) | 0.029 | 0.30 |
| `pairCore` | 223 min | 263 of 815 (32.3%) | 138 of 386 (35.8%) | 0.045 | (not applicable) |
| friction also kicks each halo's bound stars (`systemFriction`) | 229 min | 234 of 815 (28.7%) | 101 of 386 (26.2%) | 0.032 | 0.30 |
| halo friction off (`HALOS.friction` 0) | none by 290 min | 356 of 815 (43.7%) by 290 min | 160 of 386 (41.5%) by 290 min | 0 | 0.26 |
| **merge bound pairs at d < 0.5 (r_t,A + r_t,B)** (`HALOS.mergeFraction` 3) | **209 min** | **147 of 815 (18.0%)** | **66 of 386 (17.1%)** | 0.003 | 0.13 |

The friction and mismatch columns are means over the 5-s encounter log while the pair is within 1 r_t of the host. The `pairCore` arm has no mismatch figure, because the tracer computes it with the old rule. The control's other starts agree: from 160 min it loses 28.3% and 21.9%, and from 180 min 30.3% and 21.3%. The early merge, replayed from the same two snapshots (`R-q2merge3-own-9600.jsonl`, `-10800.jsonl`), loses 16.6% and 13.4% from 160 min and 13.9% and 11.9% from 180 min, and merges in the 200–210 min window each time. Share of stellar bodies within 2 r_t at 240 min: control 0.455, `systemFriction` 0.495, early merge 0.561, friction off 0.432.

**Answer to Q2: no.** Friction braking only the anchors is not what throws the stars out.
- With friction off, the loss is larger, because the halos never merge. They keep passing through each other until 290 min (43.7% and 41.5% lost).
- With friction also applied to every star bound to each halo, the loss barely moves (28.7% against 30.7%).
- Removing the anchor's pull mismatch (`pairCore`) makes it worse.

**What does throw them out** is repeated pericentre passages of two rigid halos that the census will not merge:
- `mergeTest` (`halos/census.ts`) asks for d < 0.25 (r_s,A + r_s,B), about 34 units here, or 0.07 r_t of the host.
- The pair passes at 0.79–0.88 r_t of the host, at 19–23 units/s relative speed, from 200 min on.
- Each passage strips the satellite's outer stars by tide (the satellite's stars within its r_t, logged: 296 at the 210-min passage, 153 five minutes later). Halo 3 loses its stars the same way.
- Friction needs three more passages and 30 min to bring the centres within 34 units.

**The fix within A: merge earlier.** A bound pair (today's energy test) merges once d < `GALAXY_A.mergeReach` × (r_t,A + r_t,B), with `mergeReach` 0.5, which is `mergeFraction` 3 at concentration 6.
- The merge then comes at the first pericentre (209 min instead of 230), and the merged halo holds both galaxies' stars in one well.
- Loss beyond 3 r_t falls by 41–54% (halo 3) and 35–44% (halo 2) across the three starts, and the stars kept within 1 r_t double.
- `mergeTest` and `mergeInto` also take their offsets with `wrapDelta` under A. Today they use raw coordinates, so a pair straddling the box seam never merges, and a merge across it would put the new anchor mid-box.
- The gate runs include this rule, and the earlier merges do not cost galaxies elsewhere. Census halos at 60 / 120 / 290 min: seed 1 has 3 / 3 / 3 against 4 / 3 / 2 under the A knobs with today's merge rule (T1), seed 2 has 7 / 5 / 5 against the base's 6 / 5 / 5, and the owner's seed has 5 / 5 / 5 against 5 / 4 / 4 (T2, to 181 min). At the owner's seed the share within 2 r_t stays at 88.6–89.4% from 120 to 290 min, through the 225-min merger.

**What B's subhalos must still do.** Merging earlier only shortens the damage. 17–18% of each galaxy is still thrown beyond 3 r_t, around the first passage and the merger itself. A rigid satellite halo of full mass and full r_t falls through the host and is torn by tide. B's subhalos must:
1. **Strip the satellite progressively.** At each census inside the host, cut the subhalo's mass and r_t to its tidal radius at its current distance, so its outer stars are handed to the host smoothly instead of being shocked at full r_t.
2. **Sink with its stars.** Dynamical friction on the subhalo uses its bound mass (dark plus stars plus gas), and the subhalo's bound stars move with it. That is the `systemFriction` term, and it matters once the subhalo is small and deep, unlike here.
3. **End inside the host.** The subhalo merges when its bound mass falls below a floor, or it reaches the host's r_s, rather than when two rigid centres touch.
4. **Keep the census honest.** The heir rules, feed hand-over, sticky title and galaxy identity follow the subhalo, so a galaxy keeps its name and its hole through infall.

### 9.5 Q3: the real dead-star cap

**How dead stars grow today** (seed 1, A knobs, whole 290-min run; `compactAccretes` false already blocks gas, comet and planet meals):

| channel | events | mass moved |
|---|---|---|
| white dwarf born heavy: the leftover envelope is kept on the remnant because `emitEjecta` has no dust headroom or body room (`collapse` in `stellarEvolution.ts`) | 513 of 1,702 births | +3,430 |
| white dwarf eats white dwarf (`mergeHeavier`, WD–WD contact) | 1,208 | 10,539 |
| white dwarf eats neutron star, neutron star eats white dwarf or neutron star | 105 / 69 / 16 | 686 / 363 / 71 |
| hole eats white dwarf / neutron star | 79 / 30 | 7,134 / 420 |

- Under A the box runs at the body cap (4,940 of 5,000 from 80 min on), so the "no room" branch is the normal case and the leftover lands on the remnant every time.
- Heavy white dwarfs then merge with each other. The heaviest reaches 484 (150 min), 115 times the 4.2 birth limit, and a hole that eats one gains hundreds at once.
- No limit stops either: `outcomeOf` caps a white dwarf at `STELLAR.wdLimit` (4.2) only at birth, and a neutron star at nothing.

**The rule** (new module `src/features/remnantLimits.ts`, a sim feature installed in the cosmos only, behind the A switch):

1. **Limits.** A white dwarf heavier than `REMNANTS.wdLimit` = `STELLAR.wdLimit` (4.2, the game's Chandrasekhar mass: births already stop there) explodes as a **Type Ia**. A neutron star heavier than `REMNANTS.nsLimit` = 7 (1.67 × `STELLAR.nsMass`, the ratio of a 2.3 M☉ maximum to a 1.4 M☉ birth) **collapses into a black hole**.
2. **The check** is a `post` system at order 27 and 2 Hz (after the contact merges in `afterDrift`, before SMBH friction (order 36) and the SMBH census (order 40)). It collects the ids over a limit, then handles them in id order. It is deterministic: no RNG, no wall clock.
3. **Type Ia.** `retireSystem` and `removeBody` on the white dwarf, then `emitEjecta` of its mass less the wind share (§9.8 item 5: half leaves the box under A) at `PAIR.typeIaSpeedFactor × STELLAR.supernovaSpeed`, launched from `radius + PAIR.ejectaClearance`. No remnant is left, as in a real Type Ia. Emit the existing `typeIa` event `{ id, x, y, core: mass }`.
4. **Collapse.** `retireSystem` and `removeBody` on the neutron star, then `addBody` a `Kind.BlackHole` of the same mass, position and velocity. Call `noteStellarHole`, and emit a new `remnantCollapsed` event `{ id, newId, x, y, mass }`.
5. **Where the excess goes.** Mass that cannot become particles goes to the hot gas of the halo it sits in, never onto a remnant. `ventToHalo(region, x, y, mass)` adds it to `feed.owed[uid]` of the nearest halo within 2 r_t (wrapped distance), else to `feed.pool`. It then cools back through the normal feed (`cool` and `spawn` in `cosmosFeed.ts`). This applies to:
   - the Type Ia mass that `emitEjecta` could not emit (its `remnantMass`);
   - the birth leftover in `collapse` (`stellarEvolution.ts`). For white dwarfs and neutron stars it is vented instead of `bodies.mass[remnant] += leftover`. A black-hole birth keeps today's rule, since holes have the SMBH cap.
6. **Bookkeeping.** `FeedState` says `pool + owed + due + released` is constant. Venting adds mass from bodies, so it must also do `feed.released -= mass`, which keeps the sum constant and the meaning "net mass the feed has put into bodies". The prototype did not have this line; it checked the identity as `held + released − vented` instead. `released` is only ever written, never read, so the line changes no behaviour. The wind of §9.7 goes to `escaped`, a field of the A-only `remnantLimits` state that nothing reads back (classic saves gain no field). The whole-box identity, checked in the runs, is: stars + gas + white dwarfs + neutron stars + holes + `held` + quasar hot halo + `escaped` = 27,000 at seed 1 at every 30-min mark (to ±1 from rounding). `accrete` hands a dead halo's `owed` and `due` to its heir only for uids in `feed.last`. A halo vented into before its first feed pass would strand its gas, so iterate the union of the `last`, `owed` and `due` keys. This fix is specified, not prototyped: the stage's `accrete` is today's.
7. **Feed and names.**
   - `typeIa` is already a full feed citizen: `toFeedRecords`, `feedText`, `feedRules` (tier notable), `toastPolicy` (rate-limited) and the `NameBook` ending.
   - `remnantCollapsed` is new. Add it to `FEED_TYPES` and `toFeedRecords` (subject `newId`, other `id`, value `mass`), a line in `messages.ts` ("A neutron star grows past its limit and collapses into a black hole"), a `feedText` case, a tier-notable rule, a rate-limited toast, and a `NameBook` link from the neutron star's name to the new hole's id (as `holesMerged` does for its keep id).

**Venting is not exercised by the frozen design.** At 290 min all three gate runs show 0 vented (`ventedToHalo`, `ventedToPool` and `birthVented`). With half the ejecta leaving as wind, the box stays under its body and dust caps, so `emitEjecta` always has room. The path did run in the screen: birth leftovers of 10–41 units in g0 and g1, and as the wind's route in g2–g4 and V1, where the ledger closed. It stays in the design as the valve for runs that reach the caps.

### 9.6 Q4: the sticky central rule

**Where the flips come from** (seed 1, A knobs; the flip tracer counts every change of `capState(region).central` at each census. Its total, 444 over 290 min, equals §8's reporter count exactly, so §8's base totals of 531 at seed 1 and 563 at the owner's seed are the same instrument):
- **One hole makes 81% of them.** Stellar hole 163215 (122–150, at the floor cap) orbits at 0.97–1.05 r_t of the main halo from 53 to 141 min. Inside r_t the halo path claims it and it loses on rank. Outside r_t the friends-of-friends group path finds it in the halo's outer stars and makes it central. It flips 358 times, every 2–6 s.
- **The rest:** 79 flips from holes crossing 0.25 r_t (radius), 4 from rank, 3 other. The holes involved sit at the 150 floor, where the heaviest-within-0.25 r_t rule breaks ties by id.
- **Simulated debounce.** Requiring K agreeing censuses on T1's flip log leaves 444 / 206 / 154 / 68 / 20 flips for K = 1 / 3 / 5 / 10 / 15. A pure debounce therefore needs about 30 s (15 censuses) to reach 10×. The rule below removes the cause instead.

**Paired replays** (seed 1, A knobs, all from the same 60-min snapshot, 60→120 min; T1 had 272 flips in this hour):

| variant | flips 60→120 | factor |
|---|---|---|
| A knobs (T1) | 272 | 1 |
| sticky halo title (take 0.2, hold 0.4, margin 1.25, 3 passes) + group flags debounced 3 passes (`R-q4a`) | 57 (56 from hole 163215) | 4.8× |
| sticky, 10 passes, group debounce 15 passes (`R-q4c`) | 11 | 25× |
| sticky + **no group path in the box** (`R-q4b`) | **1** | **272×** |
| sticky + halo membership kept out to 2 r_t (`leave` 2) + group debounce 3 (`R-q4d`) | 1 | 272× |

- Debouncing only thins the edge-sloshing hole. It is the membership, not the title, that flips.
- Dropping the friends-of-friends group path in the box and keeping a hole's home halo out to 2 r_t work equally well. **The design takes the first**: one condition instead of a second state map. In the box every bound galaxy sits in a census halo by 10 min (13 halos at 10 min at seed 1), so a hole outside every halo's r_t is debris or a stream and should not hold a galaxy's title. It is capped at the 150 floor like any non-central hole.
- The one remaining flip is a `hostSwitch`: hole 45729 moves from halo 2 into halo 6 when they merge, and becomes central there. That is a real change of title.
- **The full fresh run found one more pattern, so `hold` is 1.0, not 0.4.** The first fresh A run at seed 1 (`out/V1-s1.jsonl`, hold 0.4) made 46 flips by 90 min, and 34 of them came from one hole. Stellar hole 41608 (mass 9–12) was the only hole in halo 9, on a radial orbit between 0.12 and 0.41 r_t. It took the title each time it came inside `take` and lost it each time it went past `hold`.
  - A halo's only hole, or its heaviest, is its central hole wherever it is inside its home halo. Hole friction (`holeFriction` 1 on every hole) sinks it.
  - With `hold` = 1 (the title is kept while the incumbent stays inside its home halo's r_t), the same configuration makes 7 flips in its first 120 min (`P-v2pool1-s1.jsonl`), all in the first 48 min. They are real title changes:
    - a rival 3× heavier taking over after 3 passes;
    - the keep hole of a hole merger;
    - a hole carried into another halo by a halo merger;
    - and the like.
  - The three fresh gate runs of the frozen design (§9.9) agree: 7 / 9 / 6 flips over 290 min (seed 1 / seed 2 / owner), all before 72 min. They are 9 rank changes, 7 host switches at halo mergers, 4 first titles (`other`) and 2 holes crossing `take`.

**The rule** (new module `src/features/smbhCentral.ts`, called from `runCensus` in `smbh.ts` when `galaxyA(region)`):
1. **Home halo.** A hole with no home joins the census halo it sits deepest in (smallest wrapped d / r_t, d ≤ 1). A hole keeps its home while it stays within 1 r_t of it (`leave` = 1), unless it comes within `take` of another halo's anchor; then it moves to the halo it sits deepest in. A hole outside every halo's r_t loses its home. This replaces today's record-order claim, which hands a hole to the first record whose r_t covers it.
2. **Title.** A halo's incumbent keeps the title while it stays at home within `hold` = 1.0 r_t (that is, while it is inside its home halo at all). A rival within `take` = 0.2 r_t takes it only after outweighing the incumbent by `margin` = 1.25 in gross mass (`grossOf`) for `passes` = 3 censuses in a row (6 s). With no incumbent, the heaviest hole within `take` takes it; ties go to the lower id. Every other hole at home is non-central.
3. **State.** `smbhSticky` featureState holds `{ home: Record<holeId, uid>, incumbent: Record<uid, holeId>, rival: Record<uid, [holeId, count]> }`. Entries of dead holes and dead halos are dropped each census. (The prototype also carries a `streak` map for the group-path debounce, which the design drops with the group path.) `noteHoleMerge` passes the incumbency to the keep id.
4. **No group path in the box.** `stellarGroups` is skipped when `galaxyA(region)`. Unclaimed holes settle as non-central, as today.
5. **One source of truth.** The rule sets `record.centralHoleId`. `runFacts` (`halos/census.ts`) stops overwriting it under A (one guard line), so the page's galaxy heart and the cap agree.

### 9.7 The star governor (it holds speed in the first hour only)

**Why A makes more stars.** The box is closed after about 70 min: the cosmic feed (`held` = pool + owed + due) falls from 17.0k at 10 min to 0.1k at 70 min. From then on `held + released` stays at 21,271, and every baryon is a body. What differs is how the bodies split:

| at 240–290 min, seed 1 | stars | gas grains | white dwarfs | bodies |
|---|---|---|---|---|
| base | 1,646–1,732 | 2,500 (the dust cap) | 353–424 | 4,751–4,770 |
| A knobs | 2,909–2,914 | 1,537–1,568 | 315–346 | 4,940 (the body cap less its margin) |

- In the base, the galaxies lose their stars and gas to the field, the gas sits at the dust cap, and the stars thin out.
- Under A, the galaxies keep their gas in dense discs. Disc star formation (`DISCS.starTime` = 60 s e-folding once a grain passes the disc test) turns most of it into stars, and the box runs at the body cap. Being at the body cap is also why remnants are born heavy (§9.5).
- So the excess is a star-formation efficiency, not a leak: A's galaxies keep the gas that the base's galaxies lose. The lever is how much of that gas stays available to form stars.
- At the review's scale (1 sim-min ≈ 0.17 Gyr), a 60 s e-folding is about 0.17 Gyr. Real discs deplete their gas over 1–2 Gyr.

**Two levers, screened on fresh 0–60 min runs at seed 1.** Every arm runs the A design so far: the A knobs, the dead-star cap, the sticky title and the wrapped hole friction. The table gives stars against the base at each 10-min mark (base: 435 / 683 / 1,091 / 1,304 / 1,482 / 1,504), then bodies and ms per step at 60 min:

| arm | 10 | 20 | 30 | 40 | 50 | 60 | bodies at 60 | ms/step at 60 (sequential) |
|---|---|---|---|---|---|---|---|---|
| g0, no governor | 1.03 | 1.25 | 1.30 | 1.45 | 1.56 | 1.76 | 4,754 | 5.41 |
| g1, + `starPass` | 1.15 | 1.17 | 1.30 | 1.39 | 1.46 | 1.73 | 4,731 | 5.10 |
| g5, + `starPass` + `DISCS.starTime` 150 | 1.16 | 1.07 | 1.18 | 1.31 | 1.45 | 1.66 | 4,884 | 5.01 |
| g2, + wind 0.3 | 1.04 | 1.03 | 0.90 | 0.94 | 0.97 | 1.16 | 3,811 | 3.68 |
| g3, + `starPass` + wind 0.3 | 1.19 | 1.08 | 1.09 | 1.23 | 1.27 | 1.41 | 3,979 | 4.25 |
| **g4, + `starPass` + wind 0.5** | **1.12** | **1.04** | **0.88** | **0.92** | **1.04** | **1.10** | **3,722** | **3.45** |

- **Slower disc star formation is the weaker lever.** Most early stars come from the dense-gas rule (`starFormation.form`), not the disc rule, so `starTime` barely moves the early windows.
- **A stellar wind works in the first hour.** A share of every stellar ejection (deaths in `collapse`, star–star collision ejecta, Type Ia) leaves as hot gas into the host halo's `feed.owed`, through `ventToHalo`, instead of as cold grains. It cools back through the normal feed at most `coolLimit` (coolRate · a^−0.75), so it returns slowly and slower each hour. By 60 min, 8–9k of mass sits hot (`held`) instead of 1.2k, as a hot corona. This is the physical picture: supernova-driven winds keep part of a galaxy's gas hot.
- `starPass` removes collision ejecta, so it needs the stronger wind: 0.5 with `starPass` matches 0.3 without.
- **The ledger closes.** In every arm, `held + released − vented` stays at 21,270–21,271 (rounding) through 60 min. Vented mass comes only from removed bodies, and the halo-merge handover keeps it. The `released -= mass` rule of §9.5 makes the sum itself constant.

**Past the first hour, wind that cools back comes back.** The first fresh A run at seed 1 with wind 0.5 into the halo (`V1-s1.jsonl`, stopped at 130 min) tracks the base to 60 min. Then it climbs while the base dips: 1.27 / 1.45 / 1.56 / 1.41 × at 70 / 80 / 90 / 100 min, and 1.27× at 130 min, still rising. Sending the wind to the cosmic pool instead (`windPool` 1, `P-v2pool1-s1.jsonl`) gives 1.22 / 1.33 / 1.25× at 80–100 min. Routing barely matters, and the feed shows why:
- `released` is the same at every mark in every arm: 20.1–20.3k at 60 min across T2, g0–g5, V1 and pool1, and 26,583 / 27,688 at 100 / 110 min in both V1 and pool1. That is the `coolLimit` rate, coolRate · a^−0.75, about 1.0–1.2k per 10 min at a ≈ 16–19.
- Without wind the reservoir is dry by 70 min (T2 `held` 133), and release stops.
- With wind it never empties, so release runs at the limit for good. V1 releases 20,275 → 29,495 over 60–130 min, about 3,700 grains, and that is the overshoot.
- So wind gas that re-enters the same feed only delays; it cannot remove. The two levers that change the curve after 70 min are:
  - wind that does not re-enter this feed (`windLost`, the zero-return end);
  - a lower `coolRate` or steeper `coolSlope`, which would also cut the 10–60 min release, where A already sits at 0.93×.

**The chosen governor: half of all stellar ejecta escapes as a galactic wind** (`wind` 0.5, never returned). The fresh seed-1 gate run (`GATE-s1.jsonl`, the frozen design, 0–290 min):
- The feed dries as in the base (`held` 1.0k at 60 min, 3 from 110 min on), so release stops at 21,268, the base's 21,271 less rounding.
- Stars against the base: 0.84–0.87× at 30–50 min, 1.0 at 60, 1.13–1.29× at 70–100 (the base dips there to 1,434), within ±20% from 110 to 220 min, and 1.22–1.33× from 230 to 290 min.
- The late excess is the base falling, not A rising: A's stars stay at 2,100–2,180 from 180 min on, while the base's fall from 2,233 at 120 min to 1,646 at 290 min as its galaxies come apart.
- **Late, the base has stopped forming stars, and A has not.** At seed 2 over 180–290 min (births = change in stars + stars removed, per 10-min window), the base forms 126 stars and loses 437. From 260 min it forms 0–2 per window, with its 2,500 gas grains at the dust cap and spread through the field. A forms 446 and loses 374.
- **So no star-formation lever can bring the late windows into the band.** With no births at all after 180 min, A's removal rate would still leave about 1,790 stars at 290 min, above the band's top of 1,732. Only killing stars faster would get there, and that undoes Q1's fix. Late in the run, this gate compares A's intact galaxies with the base's broken ones.
- **Counting every stellar body** (stars, white dwarfs and neutron stars), the gap is smaller, because the dead-star cap turns heavy white dwarfs into Type Ia. At 290 min seed 1 holds 2,320 against the base's 1,646 stars plus 353–424 white dwarfs (1.12–1.16×). Seed 2 holds 2,392 against 1,790 (1.34×).
- A stronger constant wind would lower every window, and the 30–50 min windows already sit at 0.79–0.87×.
- The escaped mass is 8.8k by 60 min, 11.4k by 120 and 13.5k by 290 min, half the box's 27,000 baryons. The whole-box identity of §9.5 holds at 27,000 at every 30-min mark.
- Prototype arms not adopted: wind into the halo (`V1-s1.jsonl`) and wind into the cosmic pool (`windPool`, `P-v2pool1-s1.jsonl`, `P-v2pool05-s1.jsonl`), both stopped once they had shown the overshoot.

### 9.8 The exact design

Everything below is cosmos-only and sits behind one universe switch. With the switch off, `?galaxy=classic` (the default) and `?cosmos=0` are bit-identical to today, and no golden or save moves until the owner's single reset. The numbers are the ones the gate runs used (§9.9). The prototype was built on c512813; file names and line counts below were re-checked against the repo at 3c0d51b.

**1. The switch.**
- `UniverseOptions.galaxy?: 'classic' | 'a'` (`save/format.ts`), added to `UNIVERSE_OPTION_KEYS`.
- `parseGalaxy(search)` in `ui/params.ts` reads `?galaxy=a`. `configUniverseDefaults` (`save/boot.ts`) defaults it to `'classic'`, and `optionsFromSearch` passes it on.
- It travels through the worker `init` message (`worker/protocol.ts`), `client.ts`, `SimHostOptions` and `GameRegionOptions`.
- `createGameRegion` sets `region.state(GALAXY_A_ID, () => true)` when `cosmos && options.galaxy === 'a'`, the pattern `QUASAR_ID` uses.
- `galaxyA(region)` (new `src/features/galaxyA.ts`) returns true only when that state is set and `region.cosmic !== null`. Every rule below asks `galaxyA(region)` and nothing else.
- `universeKey` skips `galaxy` while it is `'classic'`, so today's keys do not change. With `'a'` the key changes, so an A save never loads as a classic one.
- B extends the same option (`'b'` = A plus subhalos). At the one reset the default flips and `SIM_FINGERPRINT` re-pins once.
- At 3c0d51b the feature lists already live in `src/worker/gameRegion.ts` (103 lines: `haloFeatureSlot`, `capFeatureSlot`, `cosmosFeatures` and `createGameRegion`), and `simHost.ts` is down to 298 lines. The option and the new feature go into `gameRegion.ts`.

**2. Constants** (one new block in `config.ts`):

```ts
/* Galaxy model A (cosmos only, ?galaxy=a): see galaxy-model-v2 §9.8. */
export const GALAXY_A = {
  compactAccretes: false,
  holeFriction: 1,
  holeFrictionMass: 0,
  starPass: 1,
  wind: 0.5,
  wdLimit: 4.2,
  nsLimit: 7,
  remnantHz: 2,
  take: 0.2,
  hold: 1,
  margin: 1.25,
  passes: 3,
  mergeReach: 0.5,
} as const
```

**3. The A knobs, made per-region.** These are today's constants, so they become per-region reads:
- `growthHeld` (`accretion.ts`, the white dwarf and neutron star branch) returns `!(galaxyA(region) ? GALAXY_A.compactAccretes : STAR_GROWTH.compactAccretes)`.
- `frictionSystem` (`smbh.ts`) uses `GALAXY_A.holeFriction` and `holeFrictionMass` under A, and `SMBH.friction` and `SMBH.frictionMass` otherwise.
- **Wrapped hole friction.** Under A, `frictionSystem` takes the hole–anchor offset with `wrapDelta` (`sim/period.ts`). Today's `Math.hypot` of raw differences is wrong across the seam of the periodic box. The record order (first record whose r_t covers the hole) stays as it is.

**4. Star pairs that fly through** (`starStar`, `accretion.ts`). After the contact test, add `if (galaxyA(region) && relativeSpeed(bodies, i, j) >= GALAXY_A.starPass * escapeSpeed(region, i, j)) return`. Slow contacts keep today's merge.

**5. The galactic wind** (in `remnantLimits.ts`):
- `windOff(region, x, y, mass)` returns `mass` unchanged unless `galaxyA(region)`. Under A it takes `GALAXY_A.wind × mass` out of the box for good, adds it to `remnantLedger(region).escaped`, and returns the rest.
- Nothing reads `escaped` back. It stands for the supernova-heated gas that leaves its galaxy and stays hot in intergalactic space (in the real universe a large share of all baryons). Wind gas that cools back through the feed only delays the stars (§9.7), so it must not return.
- `escaped` lives in the A-only `remnantLimits` state, not in `FeedState`, so classic saves do not gain a field.
- It wraps the ejecta mass at exactly three sites, the ones the gates measured:
  - the main death in `collapse` (`stellarEvolution.ts`), whose argument is `mass − outcome.remnantMass`;
  - the slow-contact branch of `starStar`, whose argument is `total − holeMass`;
  - the Type Ia of §9.5.
- Binary-component deaths (`pairSupernova`, `pairWhiteDwarf`) and `binaries.ts` novae are left alone.

**6. The dead-star cap**: §9.5, items 1–7.

**7. The sticky central title**: §9.6, items 1–5.

**8. The merger rule** (§9.4). Under A, `mergeTest` (`halos/census.ts`) replaces its reach `HALOS.mergeFraction × (r_s,A + r_s,B)` with `GALAXY_A.mergeReach × (r_t,A + r_t,B)` and takes the anchor offset with `wrapDelta`. The energy test is unchanged. `mergeInto` puts the new anchor at the barycentre of the keep anchor and the nearest image of the lost one. `census.ts` is at 477 lines, so the A branch goes in a helper in a new `src/features/halos/mergeA.ts` (`mergeReach(region, a, b)` and `nearestOffset(region, a, b)`), and `census.ts` gains at most a few lines.


### 9.9 Gate table

Fresh runs from the bang of the frozen design (§9.8; prototype env `q/hold/FINAL.env`), one per seed, 0–290 min, with the page's `GalaxyTracker` in-process (`out/GATE-s1.jsonl`, `GATE-s2.jsonl`, `GATE-own.jsonl`). Bases: seed 1 `review/out/long-s1.jsonl`, seed 2 `galaxyA/out/B-s2-base.jsonl`, owner `review/out/gate-own-base.jsonl`. Means over the 29 ten-minute marks, with [min–max].

| gate | target | seed 1 | seed 2 | owner (4103374828) | result |
|---|---|---|---|---|---|
| stellar bodies within 2 r_t at 290 min | ≥ 50% at every seed | **85.7%** (base 3.5%) | **83.1%** (base 16.7%) | **88.3%** (base 7.5%; §8's A 43.3%) | **pass** |
| stars per 10-min window against the base | within ±20% | 1.09× [0.84–1.33]; 10 of 29 marks out: 10, 80, 90 and 230–290 min | 1.18× [0.79–1.54]; 14 out: 40 and 170–290 min | 1.11× [0.90–1.37]; 7 out: 230–290 min | **fail** late (§9.7: the base stops forming stars) |
| field share (page tracker, ≥ 60 min) | ≤ 10% | 3.3% [2.7–3.6] | 3.1% [1.6–3.6] (base reaches 52.5%) | 1.5% [1.1–1.9] | **pass** |
| 10-min retention (page tracker) | ≥ 90% | 97.5% [91.9–100] | 97.9% [93.4–100] | 98.3% [94.6–100] | **pass** |
| central flips over 290 min | ≥ 10× fewer | 531 → 7 (76×) | 545 → 9 (61×) | 563 → 6 (94×) | **pass** |
| heaviest white dwarf / neutron star at any 10-min mark (the tracer rounds to whole units; between 2 Hz sweeps a fresh merger can sit over its limit for up to 0.5 s) | ≤ 4.2 / ≤ 7 | 4 / 7 | 4 / 7 | 4 / 7 | **pass** |
| star removals not matched to an event | 0 | 0 | 0 | 0 | pass |
| speed per window, lockstep: 0–60 min | within 10% of base | 0.93× [0.84–1.04] | 0.91× [0.82–1.00] | 0.91× [0.81–1.00] | **pass** (A is faster early: fewer bodies) |
| speed per window, lockstep: 180–290 min | within 10% of base | not run | **1.34× [1.24–1.57]** | not run | **fail** |
| fates on time, body peak under 5,000 | crunch at 3,598.533 s, rip at 3,899.633 s | crunch at 3,598.533 s (turnaround 1,800.000), rip at 3,899.633 s (galaxies torn 3,872.500, systems 3,898.767); body peak 4,542 in both | not run | not run | **pass** |

Speed is measured only by lockstep (§9.11): the base copy and the A copy alternate 900-step blocks in two processes, and the figure is the median of the block ratios A / base. The noise figure is the same measurement with the base against a second pristine copy (`base2`), in the same session, at the same seeds and windows:

| windows | seeds | base against base (noise) | A against base |
|---|---|---|---|
| 0–2, 2–5, 5–10, 10–20, 20–30, 30–40, 40–60 min (fresh from the bang) | 1, 2, owner | 0.997× [0.991–1.002] over all 21 cells; block quartiles within 0.988–1.007 | 0.92× [0.81–1.04]; 0–2 min 0.998, 2–5 0.924, 5–10 0.872, 10–20 0.821, 20–30 0.893, 30–40 0.919, 40–60 0.988 (seed 1 1.039, seed 2 0.967, owner 0.957) |
| 180–182, 182–185, 185–190, 190–200, 200–210, 210–220, 220–240, 240–270, 270–290 min (both sides resumed from 180-min snapshots of their own runs) | 2 | 0.998× [0.995–1.001] | 1.26, 1.28, 1.24, 1.29, 1.29, 1.33, 1.36, 1.48, 1.57× (mean 1.34×) |
| 60–180 min | – | not measured | not measured |

- **Late, A is a quarter to a half slower, and the gap widens.** The base gets cheaper late (3.97 → 3.65 ms per step at seed 2 from 180 to 290 min) as its galaxies come apart, while A gets dearer (5.01 → 5.77 ms) with about the same body count (A 4,750, base 4,600–4,800).
- **Where the time goes** (a 5-min profiled lockstep from the same two snapshots, seed 2 at 180–185 min, ms per step; this run's ratio, 1.27–1.30×, matches the unprofiled 1.26–1.28× of those windows):

| profiler label | base | A | A − base |
|---|---|---|---|
| `gravity:tree` | 2.85 | 3.67 | **+0.81** |
| `collisions.resolve` | 0.29 | 0.50 | +0.22 |
| `planetSystems.strip` | 0.07 | 0.18 | +0.10 |
| `forces` (halo field) | 0.16 | 0.20 | +0.04 |
| A's own rules (`smbh.friction`, `remnantLimits.sweep`, `halos.census`) | 0.001 | 0.006 | +0.005 |
| whole step (4,620 against 4,490 bodies) | 3.95 | 5.02 | +1.07 |

- **The tree pays three quarters of it, per body.** `BarnesHutGravity.build` takes every body with mass > 0 as a source (gas grains, stars, remnants and dark grains alike; only the softening is per kind), and block steps are off (`GRAVITY.blockSteps` false), so every body is evaluated every step. A has 3% fewer bodies here and still pays 29% more in the tree. The tree's own counter (`lastInteractions`, summed over 60 steps from each snapshot, `out/interactions-s2.jsonl`) shows why: each A body does 216.5 interactions per step against the base's 148.5 (+46%), because a massive body in A has on average 32.2 massive neighbours within 60 units, against 0.8 in the base.
- **A's rules themselves cost almost nothing** (+0.005 ms). The cost is what A is for: galaxies that hold together are dearer to simulate than galaxies that have come apart.
- **This contradicts the earlier estimate.** The option tables at the top of this review price A at "< 1%" (census-rate work and drag on ≤ 10 holes). That counted the cost of the rules only, and it holds for them. It missed the cost of keeping the galaxies whole, which late in the run is 24–57% at seed 2. B keeps galaxies whole the same way, so B inherits this cost on top of its own +3–6%.
- **Options for the owner** (none measured):
  1. a body budget under A (a lower `maxDust` or `maxBodies` in the box), which also coarsens the gas and the stars;
  2. the bit-identical speed package of `tmp/perf/perf.md` (threaded step ×0.70–0.78), which speeds the base as well, so it pays for A only against today's speed, not against the base of the day;
  3. accepting the late cost.
- **The late star lever** (`DISCS.starTime` 150 under A, from the same 180-min snapshot, lockstep to 290 min) does not help. A's stars go from 2,168 to 2,190 (the frozen design: 2,165 to 2,216; the base: 1,711 to 1,443), and the step ratio is 1.30–1.61×, no faster than the frozen design's 1.24–1.57×. Late star formation in A is not set by the disc rule's e-folding time.

**Fates** (seed 1, the frozen design, `harness/fate.ts`, `out/FATE-crunch-s1.jsonl` and `FATE-rip-s1.jsonl`): both end on the step the analytic a(t) sets, with no steps after the end, and the body count peaks at 4,542, under the 5,000 cap.

### 9.10 Build list for the implementer (after the split)

**The build waits on the owner's decision on the two FAILs (§9.1).** If the owner picks a body budget under A, that adds a step after step 8 and one re-gate of §9.9.

Each step is one commit, verified on a clean copy of the index (typecheck, the comment check, the affected tests, then the full suite once per batch). Steps 1–8 change nothing with the switch off: the goldens, `LONG_GOLDEN=1` and `?cosmos=0` must stay bit-identical after each one. Report line counts before and after for every file touched.

1. **Install point.** Already in the repo at 3c0d51b: `src/worker/gameRegion.ts` holds `cosmosFeatures` and `createGameRegion`, so no move is needed. Re-check the sizes cited below before each step, since other batches land meanwhile.
2. **The switch.** Plumb `galaxy?: 'classic' | 'a'`:
   - `UniverseOptions` and `UNIVERSE_OPTION_KEYS`; `universeKey` skips it at `'classic'`;
   - `parseGalaxy` (`ui/params.ts`), `configUniverseDefaults` and `optionsFromSearch` (`save/boot.ts`);
   - the `init` message (`worker/protocol.ts`), `client.ts`, `SimHostOptions` and `GameRegionOptions`;
   - `GALAXY_A_ID` state set in `createGameRegion`, and `src/features/galaxyA.ts` with `galaxyA(region)`.

   Tests: a key test that `'classic'` keys equal today's, and that `'a'` changes the key.
3. **`GALAXY_A` constants** in `config.ts` (§9.8 item 2), and the per-region A knobs (item 3): `growthHeld`, and `frictionSystem` with its wrapped distance.
4. **`remnantLimits.ts`** (§9.5):
   - `ventToHalo`, the 2 Hz sweep, `explode` and `collapseToHole`, and the `remnantCollapsed` event;
   - the `collapse` leftover branch in `stellarEvolution.ts`;
   - `feed.released -= mass` in `ventToHalo`;
   - the union-of-keys fix in `accrete` (`cosmosFeed.ts`), which is guarded so the classic path stays bit-identical.

   Install the feature in `gameRegion.ts` (`cosmosFeatures`) when `STELLAR.enabled`. It no-ops unless `galaxyA(region)`.
5. **`windOff`** at its three sites (item 5), with the `escaped` ledger field.
6. **`starPass`** in `starStar` (item 4). First check a cost that was not examined: `collisions.resolve` costs +0.21 ms per step late (§9.9, seed 2 at 180–185 min). Check whether a passing pair is re-tested every step while the two stars overlap; that share would be the rule's own cost, and a per-pair "passing" mark until they separate would remove it.
7. **`smbhCentral.ts`** (§9.6): home halo, sticky title, `smbhSticky` state, the `noteHoleMerge` hand-over, skipping `stellarGroups` under A, and the `runFacts` guard (`halos/census.ts`, 477 lines; the guard must not push it past 500).
8. **Merger rule** (item 8): `halos/mergeA.ts` and the two call sites in `census.ts`.
9. **Not examined either: `planetSystems.strip`**, +0.10 ms per step late. Check whether the strip pass scales with the number of neighbours in dense cores.
10. **Feed and UI** for `remnantCollapsed`: `FEED_TYPES` and `toFeedRecords` (`worker/feed.ts`), `messages.ts`, `feedText.ts`, `feedRules.ts` (notable), `toastPolicy.ts` (rate-limited), and the `NameBook` link. If any help text changes, the `CONTROLS`/`LEGEND` hashes in `cosmos-opening.test.ts` must be re-pinned on purpose.
11. **Tests for A** (new files, switch on):
    - a white dwarf pushed over 4.2 explodes within one sweep and leaves no remnant, and a neutron star over 7 becomes a hole of the same mass;
    - the whole-box identity of §9.5 item 6 (bodies + `held` + quasar hot halo + `escaped`) is constant over a 10-min A run;
    - a bound halo pair at 0.45 (r_t,A + r_t,B) merges under A and not under classic, and a pair straddling the box seam merges with its anchor at the wrapped barycentre;
    - a fast star pair passes through and a slow one merges;
    - the sticky title survives a hole at 0.3 r_t and changes after 3 censuses for a rival 1.25× heavier;
    - with the switch off, a 3-min state hash equals `DEFAULT_GOLDEN`'s seed-1 case.
12. **At the owner's reset** (after B): flip the default, re-pin `DEFAULT_GOLDEN`, `HALOS_OFF_GOLDEN` (if it moves), `SIM_FINGERPRINT` and the pins listed in CLAUDE.md, in one commit.


### 9.11 Limits and files

- **Seeds and windows.** The gates use seeds 1, 2 and 4103374828 over 290 min, one run each, with no replicates of the full runs. Each mechanism test is a paired resume from one snapshot. The merger fix is replicated from three snapshots of one merger.
- **Sequential ms are not speed.** The machine ran test suites and browser traces throughout. Speed comes only from the lockstep runs, read against the base-against-base lockstep noise measured in the same session.
- **Lockstep coverage.** 0–60 min at all three seeds, fresh from the bang, each A pair run straight after its noise pair. 180–290 min at seed 2 only, both sides resumed from 180-min snapshots of their own runs; the late noise pair ran just before it. 60–180 min, and late windows at seed 1 and the owner's seed, are not measured. The load drifted during the late runs (the base side took 3.65–4.20 ms per step); lockstep cancels that, and the late noise stayed at 0.995–1.001.
- **Specified, not gated:** venting (0 in every gate run, §9.5), the union-of-keys fix in `accrete` and the `released -= mass` line (neither is in the prototype).
- **Not measured:** disc heating (v/σ), the page side (`GalaxyTracker` was run in-process on the worker's frame), threads (all runs use threads 0), and phones.
- **The prototypes are not the deliverable.** They sit in `tmp/galaxyA/stage` behind a `PROTO` object driven by environment variables (`harness/knobs.ts`), and they are bit-identical to the repo with every switch off (state hash 628659bca197c2f8 at 3 min, seed 1). The design in §9.8 replaces `PROTO` with `GALAXY_A` and the `galaxy` option.
  - The frozen design is `q/hold/FINAL.env`. In it, `windLost` 1 is §9.8's escaping wind, `hold` 1 is §9.6's title rule, and `HALOS_mergeFraction` 3 is `mergeReach` 0.5.
  - `windPool`, `pairCore`, `systemFriction`, `leave`, `groupPasses` and `farGas` are screened arms that are not in the design.
- **Files** (all under `tmp/galaxyA/`):
  - `stage/` — the prototype copy; `stage/harness/trace.ts`, `knobs.ts`, `report.ts`, `tracking.ts`, `lockstepK.ts` (resumes from `LOAD`), `fate.ts` and `interactions.ts` (the tree's interaction count from a snapshot);
  - `base/`, `base2/` — pristine copies for lockstep;
  - `tools/` — `runner.sh` (job queue), `lockstep.sh`, `ana.py`, `fates.py`, `flips.py`, `q2.py`, `pre.py`, `gate.py`, `lock.py`;
  - `out/` — every run's JSONL: `T1`/`T2` (A knobs), `R-*` (paired replays), `P-*` (governor screen), `GATE-*`, `B-*` (base), `lock/` and `FATE-*`; `out/snap/` holds the snapshots.
