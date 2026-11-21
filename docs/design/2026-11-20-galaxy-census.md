> Advisory report (2026-11-20): census of stars and galaxies outside and inside galaxies, and why galaxies are counted late. Its figures are advisor measurements that need checking. Paths like `tmp/...` name job scratch files that are not in the repo.

# Galaxy census: what counts as a galaxy in Life-Born, against reality (2026-11-20)

Read-only study. Nothing in the repo was changed. Tools, outputs and probe runs are under `tmp/census/` (see §12).

## 0. Headline

- **After the first 10 minutes there are almost no untracked co-moving groups.** The binder misses nothing outside galaxies.
  - At 10, 20 and 40 min the field is 5.9 / 2.5 / 3.4% of stellar bodies (3-seed means).
  - Not one unbound co-moving group (stream, tidal tail, association) was found at any mark, in 6 seeds, at either link scale (cause d = 0).
  - Bound groups that the tracker skips outside galaxies (causes a2, a3) are 0–1 per seed after 10 min.
- **What the tracker does not count are two things, and neither needs a sim change.**
  1. **Galaxies it already has but hides (a1, the "established" rule), for the first 5–8 min.**
     - A galaxy is labelled only after 30 s *and* 15 tracker passes.
     - The page runs a pass every 2 s of wall time, or once 250 ms have passed and the sim has moved 16 s (`shouldRunTracker`). Speed is sim-s per wall-s, so passes are 2 / 4 / 8 sim-s apart at 1× / 2× / 4×, and 16 sim-s apart from 8× up. "Established" therefore takes 30 sim-s at 1–2×, 120 at 4× and 240 at 8× or more.
     - At 16 sim-s a pass, 52–64% of all stars at 4–6 min sit in tracked galaxies that show no label and no outline. At 8 s a pass it is 24% at 5 min.
     - This is one candidate for the "lots of groups flying that aren't galaxies" the owner saw, not a proven one. The owner was describing the build before the G2e binding fix. Spin-plan §14.6 measured the field at 40 min: 51–61% before G2e (link finder); 34–47% with the link finder on G2e frames; 4–8% by binding. This census reads 2–4%.
     - The candidates:
       - (i) the old pre-binding membership, already fixed;
       - (ii) hidden young galaxies (a1), still present at 4× and up;
       - (iii) the compact clumps below (c);
       - (iv) the stellar envelope beyond the outline (25–29% of members, shipped as outer reach in 49fa85e).
  2. **Compact self-bound star clumps inside galaxies (c).**
     - **Counts, 6 seeds:** 2.5 [0–6] at 20 min and 7.7 [5–11] at 40 min, holding 1–4% of stars.
       - Seeds 1–3: 4.3 [3–6] and 7.0 [5–9].
       - Seeds 4–6: 0.7 [0–1] and 8.3 [6–11].
     - **Size:** each has 5–8 stars, r50 about 9 units and σ about 1.
       - 27 of the 34 at 20–40 min are also under the tracker's 8-member minimum, so two rules block them.
     - **Where:** they count as members of their host. A third of them sit outside the host's outline.
     - **They are real.** A velocity-shuffled null gives about 1 per seed and never puts one beyond 1.04 host r50; 14 of the 36 real ones lie beyond 1.4.
     - **Most are brief, a minority lasts for minutes** (§5, per-frame chains).
       - Half of all clump sightings are gone 8 s later.
       - But 43% of sightings belong to clumps lasting ≥ 64 s, and 29% to clumps lasting ≥ 320 s (up to 18 min).
       - That is far beyond the ≈ 20 s a chance pair takes to drift apart at the link edge.
       - Shown only after 40 sim-s of continuous sightings, about 2 per seed are visible at 20–40 min; the null shows none.
- **Cause b (no analytic halo of its own) is not a rule.** The binder needs no halo; a halo only deepens the well when one lies inside the aperture. 33 of the 36 clumps have no halo of their own and are self-bound anyway.
- **Coordinator item 1: the clumps orbit inside a halo that moves differently.**
  - Against the nearest halo, their centre of mass moves at about 10 units (10σ; q25–q75 6.7–12.5σ), which is about 0.63 of the local escape speed.
  - 31 of 36 are bound to that halo.
  - They are satellites or clusters on orbits, not galaxies of their own.
- **Coordinator item 2: identity churn is low.** Over 40 min each seed has:
  - 13–19 galaxy identities;
  - 1–4 short-lived ones (under 2 min; up to 9 at 16 s a pass);
  - 0 splits, 0 merge-backs and 0 identity hops;
  - 2–8 merges and 0–2 dispersals.

  The zero splits and hops are partly built into the tracker, so they are not proof that galaxies are dynamically stable (§6).

  Every galaxy is born between 80 and 464 s, except one transient. After about 8 min no new galaxy forms; the count only falls through mergers, 12 → 7.
- **Against reality, one game star is about 1–3×10⁸ M☉ of stars.**
  - So the tracker's 8-star minimum is an SMC-to-LMC-class galaxy.
  - The clumps are M32-class compact systems by mass. By the Willman & Strader test they are star clusters: bound, with no dark matter needed.
  - Real classical dwarf spheroidals are 10⁻³–10⁻¹ of one body, globular clusters 10⁻⁵–10⁻², and ultra-faint dwarfs 10⁻⁶–10⁻³. None of them can be a group of bodies here.
- **Recommendation: a page-side definition fix, with no sim change, no save reset and no extra bodies.**
  - Show forming galaxies early: 30 s and 3 passes, or a dim "forming" label.
  - Outline established dwarfs from 8 members.
  - Add a star-cluster tier.
    - Fine phase-space clumps, self-bound, at least 0.5 host r50 from the centre.
    - Shown after 40 sim-s of continuous sightings and hidden after more than 24 s unseen. A 2-pass rule flickers: the median time on screen is 8 s.
    - It costs 0.35–0.8 ms median (≤ 1.1 ms p90) a run, against the tracker's 3.3–4.2 ms.
  - Add a satellite tag, and streams later.
- **Early-structure changes are not needed (cause d is 0). The real gap comes later: every galaxy is born by about 8 min, every dwarf has merged by 40 min, and satellites are 0–1 per seed.**
  - In a 2-seed, 20-min probe of minWave 250, δ0 0.40, tilt 0 and coolTime 150, every arm stays within the default's seed spread (9–14 against 10–12 galaxies at 20 min). Bodies peak at the bang's 4,542 in all of them, and CPU runs ×0.99–1.05.
  - Only tilt 0 hints at +1 dwarf, at no cost.
  - That gap is a question of merging and survival for the v2 review, not of initial power (§11).

## 1. Data and method

- **Frames.** `tmp/g45/b2/runs/s1–s6.frames` hold every body every 8 s from 0 to 2,400 s: id, kind, x, y, peculiar vx and vy, mass, age, halo rows, H, a and L. They were made with `tmp/g45/b2/tools/run.ts` on the `g45/b2/stage` copy.
  - That stage differs from HEAD 273e900 only in page, UI and feed files (`membership.ts`, `main.ts`, `render/*`, `ui/*`, `worker/feed.ts`, `simHost.ts` feed hook, `save/format.ts`).
  - `config.ts`, the sim, `tracker.ts`, `binding.ts` and `cluster.ts` are identical (`diff -rq`).
  - A fresh seed-1 run on the stage (`runs/B0`) reproduces the stored log body for body (4,373 at 60 s, 2,206 at 600 s, 2,243 at 1,200 s).
  - No new default sims were needed. M1 (§22 of the spin plan) is not in HEAD: `COSMOS.dmMass` is 30.
- **Tracker replay.**
  - `tools/replay.ts` feeds the frames to the real `GalaxyTracker`, at one pass per 8 s frame by default, so 600, 1,200 and 2,400 s are exact passes.
  - The 16 s cadence (the game's `RUN_SIM_STEP_S`, passes at 8 + 16k) is the sensitivity run, with marks at 600, 1,192 and 2,392 s.
- **Finder (tracker-independent, `tools/finder.ts`).**
  - **Phase-space friends-of-friends over stellar bodies** (stars, white dwarfs, neutron stars, holes, as the tracker). i and j link when (|Δr|/ℓx)² + (|Δu + H·Δr|/ℓv)² < 1, with the periodic minimum image and peculiar velocities plus the Hubble flow. A group needs at least 5 bodies.
  - **Two scales.**
    - **Fine** (primary): ℓx 48 units (3 star softening lengths) and ℓv 2.5.
    - **Coarse:** ℓx = 0.2 × the mean stellar spacing (the tracker's own link, 92–138 units) and ℓv 6 (the 1-D σ of a tracked dwarf is about 5).
  - **Iterative unbinding, twice per group.** Each round sets the centre by a shrinking circle and the frame by the mass-weighted velocity, with a softened direct sum at ε = 16 (the sim's stellar softening). At most 10% of the members, the most unbound first, are dropped per round.
    - **self:** the group's own bodies only;
    - **local:** plus gas and dark grains inside the group's extent, plus an analytic halo only if it is the group's own (anchor within max(r_s, r50) of the centre and the centre inside r_t). A host halo the group merely sits in is a tide, not binding, so it is left out.
- **Why ℓv 2.5 (the null).**
  - In `tools/scan.ts` and `census.ts NULL=k`, velocities are shuffled among the stellar members of the same tracker galaxy (or among field stars) and the finder is rerun.
  - At ℓx 48 and ℓv ≤ 2.5, self-bound groups of 5 or more vanish in the null (0–1.3 per seed, against 4–10 real at 20–40 min). At ℓv 3 the null rises to 20–30% of real.
  - The coarse scale does not discriminate: null ≈ real at every ℓv. Inside hot galaxies, chance groupings dominate; this is §20.4's σ ≈ v_c problem. Coarse groups are used only to find loose bound groups outside galaxies (a2, a3), and there are almost none.
- **Persistence.**
  - A group's ids are looked up 64 s earlier and later: what share of them sit in one group at the same scale. No null group reaches 0.5, but that holds by construction, since the null is reshuffled every frame.
  - Frame-to-frame lifetimes (§5) come from a rerun on every 8 s frame.
- **Matching and labels (`tools/census.ts`).** H is the tracker galaxy holding the most of a group's bound ids.
  - **tracked:** ≥ half the group are H's members, and the group holds ≥ half of H or is a non-compact patch inside H's r50 (a core fragment). The tracked rows are then split by H's state:
    - outlined: established and ≥ 12;
    - label only: established and 8–11;
    - **a1:** not established.
  - **c:** ≥ half are H's members, but the group is a compact self-bound clump (r50 < 0.25 × H's r50) or lies outside H's r50.
    - c-split: members, but spread over several galaxies.
    - c-link: non-members whose tracker link group is majority-owned by a host, so it can never seed.
  - **a2:** a bound group of mostly non-members with fewer than 8 bodies (`BIND.minMembers`).
  - **a3:** bound, 8 or more, but not seeded. The rows are:
    - fewer than 8 in one tracker link group (too loose);
    - the link group owned by a host (c-link);
    - the binder's own seed test fails, run on the link group's free stars with and without halos (`Binder.groups` with no previous galaxies).
  - **b:** a descriptive flag, bound with no analytic halo of its own. The binder has no halo rule (§2).
  - **d:** fails both unbinding tests and is mostly non-members.
    - stream or debris: ≥ half were members of one galaxy in the last 5 min;
    - association: otherwise.
- **Marks.** 5 min (304 s; there is no frame at 300 s), 10, 20 and 40 min, on seeds 1–3. Seeds 4–6 are the robustness check.

## 2. What counts as a galaxy in the game today (HEAD 273e900, box on)

| Rule | Value | Where |
|---|---|---|
| Stellar bodies | stars, white dwarfs, neutron stars, holes | `cluster.ts isStellar` |
| Link | spatial friends-of-friends at 0.2 × mean stellar spacing over the box: 96 / 112 / 134 units at 10 / 20 / 40 min (seed 1) | `cluster.ts` |
| Seed | a link group of ≥ 8 *free* stars becomes a galaxy if ≥ 8 and ≥ half are bound to a well built from them. The well holds stars, gas, holes and dark grains within 4 core radii, plus any analytic halo whose anchor is inside that aperture, less the box's mean density. **No halo is required.** | `binding.ts` |
| Owned link group | if ≥ half a link group's stars belong to one galaxy, the group cannot seed. Its bound free stars join the owner at once. | `binding.ts` |
| Incumbency | a member stays while bound to its galaxy's well. It leaves after 6 passes and 30 s unbound. A free star joins after 3 passes and 6 s bound. | `BIND` |
| Well merge | a well inside another's core radius, with its bulk bound to it, merges into it | `mergeWells` |
| Listed | any group of ≥ 8 | `tracker.list` |
| Labelled | "established": lived ≥ 30 s **and** ≥ 15 tracker passes | `tracker.lived`, `labels.ts` |
| Outlined | established and ≥ 12 members | `membership.ts` |
| Size class | DWARF < 20, STANDARD 20–80, GIANT > 80 | `morphology.ts` |
| Analytic halos (sim) | promoted from dark-grain FoF groups of ≥ 40 grains (≥ 1,200 mass) that hold for 3 censuses; at most 16. They are small: r_t is about the disc line (§20.3). | `features/halos/census.ts`, `HALOS` |

## 3. The cause table (seeds 1–3, 8 s passes; count / share of all stellar bodies; mean [min–max])

| cause (the rule that blocks it) | 5 min | 10 min | 20 min | 40 min |
|---|---|---|---|---|
| **a1.** the galaxy is already tracked but not "established" (no label, no outline) | **5.0 [2–7] / 23.5 [10.8–32.2]%** | 0 / 0% | 0 / 0% | 0 / 0% |
| a1 at 16 s a pass (the game's fast cadence; `tiers.ts`) | **≈ 10 of 10 / 64% (296 s)** | 1–2 / 5% | 0 | 0 |
| **a2.** a bound group of 5–7, under the 8-member minimum (coarse; null 0.7–1.7 groups at 5 min) | 1.3 [0–3] / 2.1 [0–4.6]% | 0.3 [0–1] / 0.4% | 0 | 0 |
| **a3.** bound and ≥ 8, but too loose for the link, with a host-owned link group, or failing the seed share | 0 | 0 | 0 | 0 |
| **b.** bound, no analytic halo of its own (a flag, fine scale; the binder has no halo rule) | 0 | 0.7 [0–2] / 0.7% | 4.0 [3–6] / 4.1% | 6.3 [4–8] / 3.0% |
| **c.** a compact self-bound clump inside a host, counted as host members (fine scale) | 0 | 0.7 [0–2] / 0.7 [0–2.0]% | **4.3 [3–6] / 4.3 [2.2–7.8]%** | **7.0 [5–9] / 3.3 [2.2–4.5]%** |
| – c, persistent (≥ half its ids together 64 s earlier) or beyond the host's r50 | 0 | 0.7 / 0.7% | 2.3 [2–3] / 2.8% | 4.3 [2–6] / 2.2% |
| – c, chance level (velocities shuffled within each host; 2 draws × 3 seeds) | 0.3 / 0.5% | 0.5 / 0.7% | 0.7 / 0.6% | 1.3 / 0.6% |
| – c persistent or beyond r50, chance level | 0 | 0 | 0.3 / 0.4% | 0 |
| **d.** an unbound co-moving group of mostly non-members (stream, debris, association), either scale | 0 | 0 | 0 | 0 |
| – unbound co-moving patches of current members (`unbound-inside`; coarse only; excluded from d): 16 in total at 10–40 min over 3 seeds, against 10 and 16 in two null draws | – | 1.7 [0–4] | 0.3 [0–1] | 3.3 [1–6] |
| label-only galaxies (established, 8–11) | 0 | 0.7 [0–2] / 1.3% | 0.3 [0–1] / 0.4% | 0 |
| **field** (in no tracked galaxy), % | 26.9 [24.1–30.9] | 5.9 [5.2–6.5] | 2.5 [2.1–3.0] | 3.4 [2.0–4.1] |
| stellar bodies | 319 [288–347] | 486 [447–537] | 781 [716–824] | 1,396 [1,362–1,456] |
| tracker galaxies | 10 [8–13] | 12 [10–14] | 11 [10–12] | 7 [6–9] |
| outlined (established, ≥ 12) | 5 [4–6] | 11 [10–12] | 10 [10–11] | 7 [6–9] |

**Reading.**
- **Before about 8 min (a1).**
  - The tracker has found the young galaxies but hides them.
  - At 16 s a pass, *no* galaxy is outlined at 4–5 min in any of the 3 seeds, while 50–68% of all stars are in tracked galaxies.
  - At 8 s a pass, 24% (5 min) are.
  - The rest (20–27%) is true field: young stars not yet in any link group of 8.
  - The early timeline (fraction of stellar bodies, mean of 3 seeds) and the effect of a softer rule, replayed on the same passes (`tiers.ts`):

  | t | field | hidden, today's rule | 30 s + 3 passes | 60 s + 3 passes | outlined / listed galaxies today |
  |---|---|---|---|---|---|
  | 3 min, 8 s a pass | 64% | 36% | 15% | 25% | 0 / 5.3 |
  | 4 min, 8 s | 41% | 47% | 6% | 17% | 1.3 / 9.0 |
  | 5 min, 8 s | 27% | 24% | 3% | 5% | 5.3 / 10.3 |
  | 6 min, 8 s | 21% | 9% | 2% | 3% | 9.0 / 11.3 |
  | 4 min, 16 s | 48% | 52% | 10% | 14% | 0 / 8.7 |
  | 5 min, 16 s | 36% | **64%** | 6% | 10% | **0 / 10.3** |
  | 6 min, 16 s | 25% | **60%** | 2% | 3% | 1.3 / 11.7 |
  | 8 min, 16 s | 11% | 16% | 1% | 1% | 8.3 / 13.0 |
  | 10 min, 16 s | 8% | 5% | 0% | 0% | 10.7 / 12.3 |

  How long a galaxy stays hidden depends on game speed:
  - at 1×, a pass every 2 sim-s: 15 passes take 30 s, and the rule bites little;
  - at 4×, every 8 sim-s: 120 s;
  - from 8× up, every 16 sim-s: 240 s, so 4 sim-minutes of hidden galaxies.
- **From 20 min on (c).**
  - What the tracker does not separate are compact clumps inside galaxies.
  - The finder sees no co-moving group of 5 or more outside galaxies (a2 = a3 = d = 0).
- **Cause b is empty as a rule.**
  - By code reading, every bound group the tracker could have missed would have been seeded without a halo: the seed well does not ask for one. No a3 group exists to test this on.
  - The flag row only shows that 33 of the 36 clumps have no analytic halo of their own: halos form from ≥ 40 dark grains (≥ 1,200 mass), far above a 5–8-star clump (about 65 mass).

## 4. Where the stellar bodies are, and group sizes

**Partition** (% of stellar bodies; seeds 1–3; c counts the fine clumps only, coarse groups are null-dominated):

| | 5 min | 10 min | 20 min | 40 min |
|---|---|---|---|---|
| in an outlined or labelled galaxy | 49.6 | 94.1 | 97.5 | 96.6 |
| – of which in a distinct fine clump (c) | 0 | 0.7 | 4.3 | 3.3 |
| in a tracked but hidden galaxy (a1) | 23.5 | 0 | 0 | 0 |
| in an untracked bound group (a2/a3) | 2.1 (about chance level) | 0.4 | 0 | 0 |
| field, in an unbound co-moving group (d) | 0 | 0 | 0 | 0 |
| field, alone | 24.8 | 5.5 | 2.5 | 3.4 |

**Sizes** (bodies per group; totals over seeds 1–3):

| | 5–7 | 8–11 | 12–19 | 20–49 | 50–99 | 100+ |
|---|---|---|---|---|---|---|
| 5 min, tracker galaxies (n = 31) | – | 2 | 14 | 14 | 1 | 0 |
| 5 min, a2 groups (n = 4) | 4 | 0 | 0 | 0 | 0 | 0 |
| 10 min, tracker galaxies (n = 36) | – | 2 | 6 | 18 | 10 | 0 |
| 10 min, c clumps (n = 2) | 2 | 0 | 0 | 0 | 0 | 0 |
| 20 min, tracker galaxies (n = 32) | – | 1 | 3 | 5 | 18 | 5 |
| 20 min, c clumps (n = 13) | 10 | 2 | 0 | 1 | 0 | 0 |
| 40 min, tracker galaxies (n = 22) | – | 0 | 0 | 3 | 3 | 16 |
| 40 min, c clumps (n = 21) | 17 | 4 | 0 | 0 | 0 | 0 |

- **Tracked galaxies grow from a 12–49 population at 5–10 min to 16 of 22 above 100 at 40 min. No tracked dwarf (under 20) is left at 40 min.**
  - Lifelines (`churn.ts`): every galaxy is born at 80–464 s, except one transient (seed 2, 1,904–2,040 s).
  - The 8–19-member dwarfs at 10 min merge into giants by 20–40 min.
- **Untracked groups are 5–11 bodies, with no tail.** The two populations do not overlap in size.
- **Tracked satellites are rare.** A satellite here is a galaxy bound to a ≥ 2× heavier one within 10 of its r50. There are 0 / 0–1 / 0–1 per seed at 10 / 20 / 40 min.
  - Most galaxies are bound to a heavier neighbour at 15–80 r50 (9–13 of 10–14 at 10 min). That is a bound group, like a local group, not satellites.

## 5. What the clumps (c) are, and coordinator item 1

The fine-scale c groups pooled over seeds 1–3 at 10 / 20 / 40 min: 36 groups (2 / 13 / 21). Seeds 4–6 give 28 and the same picture.

| measure | real (seeds 1–3) | real (seeds 4–6) | null (shuffled, seeds 1–3, 2 draws) |
|---|---|---|---|
| groups | 36 | 28 | 15 |
| self-bound with no help | 36 / 36 | 28 / 28 | 15 / 15 |
| own analytic halo | 3 | 3 | 8 |
| bodies, median [range] | 6 [5–29] | 6 [5–14] | 6 [5–10] |
| r50 (units), median [q25–q75] | 9.3 [6.6–15.9] | 11.7 [8.0–16.7] | 17–20 |
| σ1D, median | 1.01 | 1.11 | 1.2–1.4 |
| stellar mass, median | 67 | 63 | 113–213 |
| median member age vs all stars | 22–1,290, mostly 100–550 s (all stars: 530–1,010) | same | – |
| distance from host centre, host r50 | 1.14 [0.86–2.25], up to 11 | 1.14 [0.73–3.12] | 0.33–0.81, never beyond 1.04 |
| outside the outline (> 1.4 r50) | 14 / 36 | 12 / 28 | 0 |
| r50 / Jacobi radius in the host | 0.22 [0.08–0.61] | 0.19 | 0.46–0.59 |
| persistent (≥ 0.5 of ids together 64 s earlier; undercounts, see below) | 13 / 36 | 11 / 28 | 0 / 15 (by construction: reshuffled every frame) |
| nearest halo d / r_t | 0.80 [0.22–2.12]; within r_t 20 / 36 | 0.44; 17 / 28 | 0.08–0.21 |
| **v_rel to that halo (peculiar + H·Δr) / group σ1D** | **10.0 [6.7–12.5]**, range 3.4–18.7 | 9.6 [7.3–13.1] | 3.0–5.5 |
| v_rel (units) | 10.0 [7.3–11.8] | 10.1 | 3.5–6.9 |
| v_rel / v_esc of that halo at d | 0.63 [0.51–0.80] | 0.65 | 0.15–0.35 |
| bound to that halo (E_orb < 0) | 31 / 36 | 24 / 28 | 15 / 15 |
| missing halo anchors | 0 | 0 | 0 |

- **They are young, compact, self-bound birth clusters.**
  - About 6 stars, typically born within the last 100–500 s, inside an r50 of about 9 units.
  - That is smaller than the 16-unit star softening, so they are unresolved knots.
  - A few are old (median member age about 1,260 s, or 3.5 Gyr), which is globular-like.
- **They orbit their host.**
  - They move at about 10σ relative to the nearest halo, but at about 0.6 v_esc, so 31 of 36 are bound to it.
  - Their r50 is well inside their Jacobi radius (median 0.22), so they are tidally intact for now.
- **Lifetimes (per-frame chains, `tools/lifetimes.py`).**
  - **Method.** The census was rerun on every 8 s frame from 160 to 2,400 s: seeds 1–3, real and one null draw (`TAG=-life`, `-life-null1`). A chain carries a fine bound group to a later frame when the two share at least half the larger one's ids, with up to 2 missed frames.
  - The ±64 s test (13 of 36) undercounts: with 5–7 members, one missing link drops a group under the 5-body minimum.

  | clumps first classed c at 10–40 min (seeds 1–3) | real | null (reshuffled every frame) |
  |---|---|---|
  | c sightings / distinct chains | 3,239 / 1,459 | 713 / 694 |
  | sightings with ≥ half their ids in a fine group 8 s later | 55% | 4.5% |
  | chains spanning ≥ 16 / 64 / 160 / 320 / 640 s | 378 / 49 / 24 / 14 / 6 | 20 / 0 / 0 / 0 / 0 |
  | share of sightings in chains spanning ≥ 16 / 64 / 160 / 320 s | 67 / 43 / 37 / 29% | 5 / 0 / 0 / 0% |
  | longest | 1,072 s (18 min); 48 chains still alive at 40 min | 32 s |
  | sightings within 0.5 host r50 (nucleus-like) | 14% | 25% |

  - **There are two populations.**
    - Most clumps are 8–16 s knots: half of all chains last one frame.
    - A minority holds together for minutes, up to a quarter of an hour. That is about 2 per seed at any time after 20 min.
  - **The null's continuity is low by construction**, since each frame is reshuffled independently. The independent argument for the long chains is drift time: a chance pair at the link edge (Δv 2.5) separates by ℓx 48 in about 20 s, and these chains last 3–50 times that.
  - **Display rules.** Show a clump after N consecutive c sightings 8 s apart; hide it after 2 missed frames. "Visible" is the mean shown per seed at 20–40 min.

  | N (continuous span) | visible | episodes (3 seeds, 10–40 min) | median episode | null visible |
  |---|---|---|---|---|
  | 2 (8 s) | 3.2 | 274 | 8 s | 0.01 |
  | 3 (16 s) | 2.6 | 115 | 16 s | 0 |
  | 4 (24 s) | 2.4 | 61 | 48 s | 0 |
  | **6 (40 s)** | **2.1** | **34** | **192 s** | **0** |
  | 8 (56 s) | 1.9 | 28 | 200 s | 0 |

  - **Reading.** From N = 6, what is shown are the long-lived clumps (median 3 min on screen) and nothing from the null. The short knots are like real embedded clusters, most of which dissolve early ("infant mortality").
- **Answer to coordinator item 1.**
  - Yes. Each untracked bound group (c, and the b flag, which is the same set) sits in a halo that moves differently from it: v_rel ≈ 10σ_group ≈ 0.6 v_esc.
  - It is bound to that halo, and self-bound in its own right without one.
  - The nearest halo is usually the host's (median d ≈ 0.8 r_t). 16 of 36 lie beyond the halo's r_t, in the host's stellar envelope, because analytic halos end at about the disc line (§20.3).

## 6. Identity churn (coordinator item 2)

Per seed over 0–40 min (`census.ts`, `churn.ts`):
- **identities** (uids born);
- **formed** (announced);
- **short-lived** (gone within 120 s);
- **split** (a new uid with ≥ half its members from a galaxy that still lives);
- **merged / absorbed / dispersed** (tracker events);
- **merge-back** (an absorbed uid returns);
- **identity hop** (the plurality of a ≥ 12 galaxy's members sits in another uid while it still lives).

| seed (8 s a pass) | identities | formed | short-lived | splits | merged | absorbed | dispersed | merge-backs | identity hops | most alive |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 13 | 10 | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 11 |
| 2 | 17 | 15 | 1 | 0 | 6 | 1 | 0 | 0 | 0 | 15 |
| 3 | 14 | 12 | 2 | 0 | 2 | 0 | 1 | 0 | 0 | 12 |
| 4 | 19 | 15 | 4 | 0 | 4 | 1 | 1 | 0 | 0 | 14 |
| 5 | 17 | 16 | 1 | 0 | 5 | 0 | 2 | 0 | 0 | 15 |
| 6 | 19 | 17 | 2 | 0 | 8 | 0 | 1 | 0 | 0 | 15 |
| **16 s a pass:** 1 / 2 / 3 | 14 / 16 / 24 | 10 / 14 / 14 | 2 / 1 / **9** | 0 | 2 / 4 / 2 | 0 | 0 / 1 / 1 | 0 | 0 | 12 / 15 / 13 |

- **Identity is stable under the tracker's rules.** No splits, no merge-backs, no hops.
  - **These zeros are partly structural.** New galaxies seed only from free stars, and a galaxy keeps its uid while it holds half its members, so no single pass can produce a split or a hop.
  - A real breakup would show as members leaking out over several passes, then a later seed among the freed stars. After 8 min only one late birth happened (Fenone).
  - The v2 reviewer should read 0 as "no breakup-and-reseed seen", not as proof that bodies never separate.
  - Over 40 min, 14–42% of uids end in a merge or absorption.
- **Short-lived uids are 8–13-star link groups that appear for one to a dozen passes and disperse (or, once, merge), all in the first 7.5 min.** At 16 s a pass, seed 3 has 9 of them: coarser passes catch more marginal 8-star groups at the threshold.
- **All births are early.** Born at 80–464 s, except seed 2's Fenone (1,904–2,040 s, 10–14 stars, dispersed). The galaxy count then only falls (12 → 7 by 40 min). The game has no late dwarf formation and no lasting satellite population.

## 7. Robustness

Fine-scale c groups: count, mean [min–max], with their share of stellar bodies. In every row, a2, a3 and d stay at 0 after 10 min.

| variant | 10 min | 20 min | 40 min |
|---|---|---|---|
| primary (ℓx 48, ℓv 2.5, 8 s, seeds 1–3) | 0.7 [0–2] (0.7%) | 4.3 [3–6] (4.3%) | 7.0 [5–9] (3.3%) |
| seeds 4–6 | 0.3 [0–1] (0.4%) | 0.7 [0–1] (0.8%) | 8.3 [6–11] (4.3%) |
| ℓv 2 | 0.3 | 3.0 [0–6] | 4.7 [3–6] |
| ℓv 3 (null 20–30% of real) | 1.0 | 5.7 [3–8] | 9.3 [8–11] |
| ℓx 32 | 0.3 | 3.7 [2–6] | 5.3 [5–6] |
| ℓx 64 | 0.7 | 5.7 [4–7] | 10.0 [9–12] |
| 16 s a pass (600 / 1,192 / 2,392 s) | 0.7 | 4.7 [3–6] (5.0%) | 8.0 [5–11] (3.9%) |
| null draw 1 / draw 2 | 0.0 / 1.0 | 0.3 / 1.0 | 1.3 / 1.3 |

- **The coarse scale on its own (ℓx = the tracker link, ℓv 6):** it finds 5–12 "c" groups per seed, but its null finds 3–5. Inside hot galaxies it is not a co-motion finder.

## 8. Reality check

- **What a galaxy is.**
  - Willman & Strader (2012, AJ 144, 76): "a gravitationally bound collection of stars whose properties cannot be explained by a combination of baryons and Newton's laws of gravity."
  - In practice: a dynamical mass well above the stellar mass (dark matter), or a spread in [Fe/H], which needs a well deep enough to keep supernova ejecta.
  - A bound group that needs no dark matter is a star cluster, however large.
- **Simulations decide membership by self-binding** (SUBFIND / AHF / Rockstar): a (sub)halo with its stars inside the tidal radius. Stars stripped beyond it form a stream "of" their origin.
- **Dwarf galaxies.**
  - Roughly M★ ≲ 10⁹ M☉. Local Group census: McConnachie 2012, AJ 144, 4.
  - Classical dwarf spheroidals: 10⁵–10⁷ M☉ (Fornax about 2×10⁷), with M/L about 10–100.
  - Ultra-faint dwarfs: L_V ≲ 10⁵ L☉ (Simon 2019, ARA&A 57, 375). They are the most dark-matter-dominated systems known (M/L 10²–10³+).
- **Satellites.** Galaxies inside a host's virial radius: about 250–300 kpc for the Milky Way, which has about 60 known.
  - The Milky Way's include the LMC (M★ about 1.5–3×10⁹ M☉) and the SMC (about 3–5×10⁸).
  - M31's include M32 (about 10⁹ M☉ in r_e ≈ 0.1 kpc, a compact elliptical).
- **Tidal dwarf galaxies** form in the tails of interacting galaxies (Duc & Mirabel 1998; Bournaud et al. 2007; Lelli et al. 2015). They have M★ about 10⁸–10⁹ and little or no dark matter, so strictly they fail Willman & Strader.
- **Star clusters** need no dark matter.
  - Open clusters: 10²–10⁴ M☉, young, in the disc. Most embedded clusters dissolve within about 10–100 Myr ("infant mortality", Lada & Lada 2003, ARA&A 41, 57).
  - Globular clusters: 10⁴–10⁶ M☉, r_h ≈ 3 pc, about 12 Gyr old, M/L ≈ 2. The Milky Way has about 160 (Harris 1996/2010 catalogue).
  - Ultra-compact dwarfs: 10⁶–10⁸ M☉, r_e 10–100 pc. They bridge globulars and compact dwarfs (Drinkwater et al. 2003; Norris et al. 2014).
- **Associations** (OB/T): unbound groups of young stars that expand and dissolve within about 10–50 Myr (Blaauw 1964; Wright et al. 2020 review). They are co-moving but not bound.
- **Stellar streams** are tidal debris of dwarfs and globulars: Sagittarius, GD-1, Pal 5 (Johnston 1998; Helmi 2020, ARA&A 58, 205). They are unbound from the progenitor but coherent in phase space along its orbit.
- *These figures are quoted from memory and are rough, as in §20.9 of the spin plan.*

## 9. How much one game star is

| quantity | game | real anchor | conversion |
|---|---|---|---|
| biggest galaxy at 40 min | 250–600 bodies, M★ 2,400–4,800 mass units | Milky Way M★ ≈ 5–6×10¹⁰ M☉ | 1 mass unit ≈ 1–2×10⁷ M☉ |
| one stellar body (mean mass 9.5–15) | 1 body | – | **≈ 1–3×10⁸ M☉, a few ×10⁸ real stars** (the game's own fiction says 1 body = 1 star, `GAME_MASS_PER_SUN` 12) |
| galaxy r50 | 90–460 units | disc half-mass radius 3–6 kpc | 1 unit ≈ 10–40 pc; softening 16 ≈ 0.2–0.6 kpc |
| time | 1 sim-s | `YEARS_PER_GAME_SECOND` = 10¹⁰ / 3,600 | 2.8 Myr; 10 / 40 min ≈ 1.7 / 6.7 Gyr |

**Thresholds mapped:**
- **Tracker minimum, 8 bodies:** about 1–2×10⁹ M☉, between the SMC and LMC class. The binder cannot see anything smaller as a galaxy.
- **DWARF class, under 20 bodies:** under about 2–5×10⁹ M☉, the LMC and M33 class. In astronomy "dwarf" usually means under about 10⁹.
- **GIANT, over 80 bodies:** over about 10¹⁰ M☉.
- **The census clumps:** 5–8 bodies, about 65 mass units (6×10⁸–1.3×10⁹ M☉) inside r50 3–16 units (about 0.05–0.5 kpc). By mass and size they are M32-class compact systems, or giant clumps of clumpy high-redshift discs. By Willman & Strader they are star clusters: self-bound, and they need no dark matter.
- **What cannot be a group of bodies here:**
  - classical dwarf spheroidals (≤ 0.1 body);
  - globular clusters (10⁻⁵–10⁻² body) and ultra-faint dwarfs (10⁻⁶–10⁻³ body);
  - open clusters and associations (far below one body).

  If the game wants them (the owner asked for "globulars"), they must be game-fiction labels on clumps, or single bodies with a kind or flag. Physical N-body groups at this scale are not possible.

## 10. Proposed game definition (page-side tiers)

| tier | rule (box on) | how it is found | how it is shown | cost | today / evidence |
|---|---|---|---|---|---|
| **Forming galaxy** | in `tracker.list`, not yet established | as now | dim label "forming", no outline; or make "established" 30 s **and 3 passes** (not 15) | 0 | hides 52–64% of stars at 4–6 min at 16 s a pass; the softer rule cuts that to 2–10% (§3) |
| **Galaxy** | established tracker galaxy, ≥ 20 members | as now | as now | 0 | 7–12 per seed |
| **Dwarf galaxy** | established, 8–19 members, and bound only with dark matter (W&S): its own stars alone do not bind it (the census "local, not self" test) or its covering halo is ≥ its stars | tracker plus the existing unbinding on its members | outline from 8 members (today 12), "DWARF …" label; card line "held by dark matter" | about 0.1 ms (one unbinding per dwarf) | 8 dwarfs at 10 min, 0 at 40 min over 3 seeds; label-only (8–11) 0–2 per seed |
| **Satellite** | a galaxy bound to a ≥ 2× heavier galaxy within 10 of its r50 (two-body energy with the host's enclosed bodies plus halos) | page, O(G²) per pass | label suffix "· satellite of X"; card line | < 0.1 ms | 0–1 per seed (§4); the tier is mostly for the future |
| **Star cluster** (in the game's fiction; a compact clump physically) | fine phase-space FoF (ℓx 48, ℓv 2.5), ≥ 5 stellar bodies, **self-bound on its own**, r50 < ¼ of the host's r50, **≥ 0.5 host r50 from the host centre** (not the nucleus). Shown after **≥ 40 sim-s of continuous sightings** (≥ half its ids carried over each time) and hidden after more than 24 s unseen. The rule is time-based, since page passes are 2–16 sim-s apart. "Young cluster" if the members' median age is < about 600 s; "old (globular-like) cluster" if > about 1,200 s | page: a new pure `src/galaxies/clusters.ts` after `tracker.observe`, same cadence (or every 2nd pass). It reuses the frame; no binder change, and members stay the host's | a 1–2 px dim ring or tint at the cluster centre at galaxy zoom; tooltip "Young star cluster in X · 6 stars"; card line "N star clusters" | **0.35–0.82 ms median, 0.8–1.1 ms p90** per run on 300–1,450 stellar bodies (tracker 3.3–4.2 / 5–6.5 ms on the same replays) | classed c: 2.5 [0–6] at 20 min and 7.7 [5–11] at 40 min (6 seeds). Shown under the 40 s rule: about 2 per seed at 20–40 min, median 3 min on screen; null 0. A 2-pass rule flickers (median 8 s, §5). |
| **Stream** | a phase-space group (fine or coarse) that fails both unbinding tests, with ≥ half its ids members of one galaxy within the last 5 min | same pass | faint dotted trail, "stream of X" | in the same pass | **0 today** in 6 seeds; worth having only with tidal labels (§20.8 idea 4) or more mergers |
| **Outer reach** | members beyond the disc line | shipped (49fa85e) | – | – | 25–29% of members (§20) |

- **It all lives on the page.**
  - `galaxies/clusters.ts` (new, pure);
  - `tracker.ts` gets an established-rule tweak plus calling the cluster pass;
  - `membership.ts` / `galaxyBorders.ts` get the dwarf outline at ≥ 8 and the cluster rings;
  - `infoCard.ts` / `describe.ts` / `labels.ts` get the lines and the "forming" label.
- **No sim change, no save reset, no extra bodies.** Cluster state is under a minute of id memory and can be re-derived after a load. The saved galaxy state is unchanged.
- **Cost at the page.** At the 250 ms tracker floor, +0.5–1 ms a run is about 0.2–0.4% of the page thread. At 2 s a pass it is 0.05%.
- **The established tweak changes event timing too.** It controls the "formed" toasts and major-merge eligibility, so it should be done in the page (labels and outlines) and the event rules left alone. Otherwise 1–4 short-lived 8-star groups per seed would also be announced.

## 11. "More collisions in the first big-bang time" (probe)

**Verdict: not needed for the census, and no cheap initial-condition knob adds galaxies that last.**
- Cause d is 0, and outside galaxies there are no orphan groups to "collide" into galaxies.
- More early power mostly changes how fast the same 10–14 galaxies merge.

**Prior evidence (spin plan):**
- **§16.2:** the number of galaxies is set by the longest wave (maxWave L/3 → 4–7 galaxies ≥ 80 at 40 min). `haloGrains` 20 gave 8 galaxies and no dwarfs.
- **§16.4 (seed 1, 40 min):**
  - δ0 0.40 at tilt 0: 6–7 big and 1–2 dwarfs.
  - δ0 0.32 at tilt 0: 5 and 2.
  - Today's δ0 0.32 at tilt −1: 4 and 2, with the strongest threads.
  - tilt −2 lost galaxies.
- **§22.2:** δ0 0.40 and 0.45 (on M1) made 5–10 min slower (×1.29 and ×1.36).

**This probe.** `tools/early.sh`, the default box with config overridden in memory only (`CFG_COSMOS_*`, no file change). Seeds 1 and 2 ran to 20 min, one sim at a time, with frames every 8 s, then went through the same tracker replay and census.

| arm | change | galaxies at 10 min, s1 / s2 (dwarfs < 20) | galaxies at 20 min, s1 / s2 (dwarfs) | outlined at 20 min | field at 20 min | fine clumps at 20 min | stellar bodies at 20 min | CPU s to 20 min, s1 / s2 | body peak |
|---|---|---|---|---|---|---|---|---|---|
| B0 | default | 10 (0) / 14 (6) | 10 (0) / 12 (3) | 10 / 11 | 2.1 / 3.0% | 3 / 4 | 716 / 804 | 89.4 / 89.9 | 4,542 / 4,542 |
| E1 | minWave 450 → 250 (power down to 2.3 grain spacings; total rms kept) | 12 (1) / 11 (1) | 11 (1) / 11 (2) | 11 / 11 | 4.3 / 2.6% | 2 / 1 | 721 / 780 | 89.4 / 89.5 (×1.00) | 4,542 / 4,542 |
| E2 | δ0 0.32 → 0.40 (all modes ×1.25) | 12 (2) / 13 (5) | 9 (0) / 10 (0) | 9 / 10 | 2.2 / 2.9% | 3 / 3 | 735 / 836 | 91.1 / 96.0 (×1.04) | 4,542 / 4,544 |
| E3 | tilt −1 → 0 (flat: relatively more small-scale power) | 13 (4) / 16 (6) | 10 (1) / 14 (4) | 10 / 13 | 2.9 / 2.9% | 2 / 1 | 752 / 727 | 86.5 / 91.4 (×0.99) | 4,542 / 4,542 |
| E4 | coolTime 300 → 150 (earlier cooling) | 12 (2) / 13 (4) | 10 (0) / 11 (2) | 10 / 11 | 2.5 / 2.2% | 4 / 2 | 724 / 812 | 93.8 / 95.5 (×1.05) | 4,542 / 4,542 |

- **The seed-to-seed spread of the default (10 against 14 galaxies at 10 min) is as large as any arm's effect.**
- **Only the flat spectrum (E3) gives more at 20 min:** +0 / +2 galaxies, +1 dwarf on average.
  - It costs nothing in speed or bodies.
  - §16.4 says it weakens the cosmic web's threads (gas thread share 0.35 / 0.28 / 0.18 against 0.39 / 0.38 / 0.32 at 30 / 45 / 60 s).
  - Whether its extra dwarfs survive to 40 min was not tested. In today's box every dwarf present at 10 min has merged by 40 min.
- **A higher δ0 (E2) makes galaxies merge sooner:** fewer at 20 min, no dwarfs, ×1.04 CPU.
- **Small-scale modes (E1) and earlier cooling (E4) are neutral within the noise.** E4 costs ×1.05 CPU.
- **Star counts stay within ±5%.** The field and the census are unchanged: d = 0, a2 and a3 ≈ 0, and 1–4 clumps at 20 min.
- **Body peak.** The bang's 4,542 bodies (dark grains plus gas, which no arm changes) are the peak of every Λ run. The crunch peak (4,941 against the 5,000 cap) comes from the crunch's packed bursts at 30–60 min and could not be measured in a 20-min probe.
  - E2's +2 at 20 min (4,544) hints that a stronger δ0 adds early bursts.
  - Any arm that raises gas cooling (E4) or early clumping (E2) should get a crunch check before adoption.
- **What would change the galaxy count.** The census shows the late shortfall is dwarfs and satellites, not galaxies. Every galaxy forms in the first 8 min and the count only falls through mergers (§4, §6). Keeping dwarfs alive is a merging and dynamical-friction question, or a late-formation one (new halos from reservoir gas). That belongs to the galaxy-model v2 review, not to the bang's initial power.

## 12. Limits

- **Snapshot cadence.** Frames are 8 s apart. Clump lifetimes are measured frame to frame (§5), but at 1× the page's 2 s passes may flicker more at the 5-body threshold, so the time-based display rule should be checked at that cadence.
- **Process note.** One read-only `git log --oneline -1` ran early in the study, before the no-git rule was noticed. Nothing in the repo was changed.
- **The fine scale ignores loose, hot groups.** These are dwarf-like groups with σ ≈ 5 outside galaxies. The coarse scale covers them; outside galaxies it found only a2 groups of 5–7 at 5–10 min, at about the null level.
- **The c clumps are smaller than the stellar softening (16).** Their binding is computed with the sim's own softened kernel, so their internal structure is not physical. Their existence and orbits are.
- **Approximations.**
  - The background sheet (mean density) is left out of the unbinding; §20 showed it moves 3 of 2,366 stars.
  - The Jacobi estimate is spherical and static.
- **Satellite test.** The 10 r50 limit is a stand-in for a host R200. Analytic halos here end at about the disc line, so there is no game R200 to use.
- **Real-galaxy figures** are from memory and rough.

## 13. Files and how to rerun

All under `tmp/census/`:
- **`tools/frames.ts`:** the frame reader.
- **`tools/replay.ts`:** the tracker replay (env `ROOT`, `RUNS`).
- **`tools/finder.ts`:** the phase-space FoF and unbinding.
- **`tools/census.ts`:** the driver.
  - Env: `SEED`, `CADENCE`, `MARKS`, `FINE=lx,lv`, `COARSE=b,lv`, `NULL=k`, `TAG`, `RUNS`.
  - It writes `out/s<seed><tag>.json`.
- **`tools/scan.ts`:** the scale scan against the null.
- **`tools/tiers.ts`:** the early timeline, the alternative established rules and satellites.
- **`tools/churn.ts`:** galaxy lifelines.
- **`tools/ages.ts`:** clump ages.
- **`tools/lifetimes.py [gap] [seeds]`:** clump chains, lifetimes and display rules (§5).
- **`tools/agg.py [tag] [seeds]`:** the full tables.
- **`tools/final.py`:** the §3 table.
- **`tools/run.ts`:** a copy of the g45 runner that also logs the body peak and CPU.
- **`tools/early.sh`:** the probe arms, one sim at a time.
- **`tools/probe.py`:** the probe table.
- **`tools/shot.ts`:** SVG panels of the hosts with their clumps: `shots/s1-2400.svg` (with a PNG preview) and `shots/s3-1200.svg`. The panel centre is approximate, taken as the stellar centroid near the clumps.
- **Outputs:**
  - `out/s{1..6}.json` (primary);
  - `out/s{1..3}-{e,null1,null2,c16,lv2,lv3,lx32,lx64,early,early-null1}.json`;
  - `out/tiers-*.json`;
  - `runs/<arm>/` (probe frames and logs);
  - `out/s{1,2}-<arm>.json`;
  - `out/s{1..3}-{life,life-null1}.json` (every 8 s frame).
- **Rerun:**

  ```
  cd tools
  for s in 1 2 3; do for n in 1 2; do SEED=$s NULL=$n TAG=-null$n MARKS=304,600,1200,2400 bun census.ts; done; SEED=$s TAG=-e MARKS=304,600,1200,2400 bun census.ts; done
  python3 final.py
  M=$(python3 -c "print(','.join(str(8*k) for k in range(20,301)))")
  for s in 1 2 3; do SEED=$s TAG=-life PERSIST=8 MARKS=$M bun census.ts; SEED=$s NULL=1 TAG=-life-null1 PERSIST=8 MARKS=$M bun census.ts; done
  python3 lifetimes.py 2
  ```
