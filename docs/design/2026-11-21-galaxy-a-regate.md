> Advisory report (Opus re-gate of galaxy model A, measured at 1ecefa1; the sim is unchanged at f4c5694). Paths under tmp/ are scratch work outside the repo. Figures are measurements on three seeds; the owner's decision is in docs/decisions.md.

# Galaxy model A re-gate, as built at 1ecefa1 (2026-11-21)

Measurement only: no repo change, no retune of `GALAXY_A`. **HEAD has since moved to f4c5694** (16 commits). None of them touches `src/sim`, `src/features`, `src/engine`, `src/worker` or `src/config.ts`, and `src/save/format.ts` changed only page-state types, so every sim figure here holds at f4c5694. One caveat: `GalaxyTracker` now marks a galaxy established after 3 runs (`ANNOUNCE_RUNS`) in place of 15. The page-tracker rows (field share, retention) were measured with 1ecefa1's tracker and were not rerun. The repo working tree is clean. Everything is under `tmp/regateA/` (scratch, outside the repo) (`out/`, `q/log/`, `tools/`, `stage/harness/`).

## 0. Verdict in one screen

**A as built behaves as the prototype design did. It passes every gate except births, which fails at every seed. It fails the same way for the prototype design, so this is the design's profile, not a port defect. The owner must decide on births. The late speed cost reproduces the accepted figure and raises no flag.**

| gate | target | result |
|---|---|---|
| stellar bodies within 2 r_t at 290 min | ≥ 50% | **pass**: 86.3% / 83.2% / 86.9% (bases 3.5% / 16.7% / 7.5%) |
| **new stars born per 10-min window against the base** | ±20%; base < 30: \|A − base\| ≤ 6 | **FAIL**: 25 / 26 / 23 of 29 windows out |
| field share (≥ 60 min) | ≤ 10% | **pass**: 3.4% / 3.8% / 1.7% |
| 10-min retention | ≥ 90% | **pass**: 97.5% / 97.6% / 98.1% (min 91.9%) |
| central flips | ≥ 10× fewer | **pass**: 76× / 39× / 70× (7 / 14 / 8 flips) |
| heaviest white dwarf / neutron star | ≤ 4.2 / ≤ 7 | **pass**: 4.2 / 6.951 at most, unrounded |
| unmatched star removals | 0 | **pass**: 0 / 0 / 0 |
| speed 0–60 min, lockstep | within 10% | **pass**: 0.90× [0.74–1.05] (noise 0.998× [0.986–1.023]) |
| speed 180–290 min, seed 2, lockstep | accepted 1.34× [1.24–1.57]; flag if mean > 1.45× or a window > 1.7× | **as accepted, no flag**: 1.34× [1.23–1.57] (noise 0.997×) |
| fates, seed 1 | on time, peak < 5,000 | **pass**: crunch 3,598.533, rip 3,899.633, 0 steps after; peak 4,542 |

- **Port validity.** At classic, the ported harness reproduces the stored bases exactly at all three seeds, at every one of the 29 marks.
  - At seed 1, A's 10-min rows match the prototype exactly through 40 min (dynamics to 37.8 min), including the smoke figure (540 stars, 1,986 bodies). `tune`'s "14 halos" is 11 census halos plus 3 leftover dark clumps.
  - The runs then part through port details that only re-seed the chaos, not the design.
    - The first is undeclared: the merge barycentre's floating-point form in `mergeInto`. Reverted alone, it gives the prototype's dynamics hash through step 84,600 at seed 1.
    - The second is deviation 1: the sweep in id order, which changes new ids when two remnants trip in one sweep.
    - The third is `mergeReach`'s arithmetic form, also floating point only. I never tested it alone; it was always reverted together with the barycentre.
  - With all three reverted in a scratch copy (`X_BARY`, `X_REACH`, `X_SWEEP`), the port reproduces the prototype bit for bit: all 290 min at seed 1, and 0–60 min at seed 2 and at the owner's seed.
  - Deviations 2–6 change nothing observable.
- **Births: why it fails** (§3).
  - **The prototype fails it the same way at every seed.** Under `added`, the prototype's own gate runs, against the same bases, have 26 / 27 / 23 windows out; the port has 23 / 25 / 24. Under `born`, the prototype's exact seed-1 trajectory (the scratch run with all three reverts) has 26 out; the port has 25.
  - **Early and mid run, A forms 0.51–0.82× the base's stars per epoch.** It holds about as many stars, because `starPass` ends the base's collide-to-gas-and-reform turnover and half of all ejecta leave as wind. The base removes 1.5–3× as many stars.
  - **Late (from 140–220 min, by seed), the base forms 0–22 per window and A forms 15–59.** That is the same "base stops forming" situation as §9.7.
  - **The small-count rule does not change the verdict.** It rescues one window under each counter.
  - **Cumulative births over 0–290 min** are 0.81 / 0.75 / 0.67× the base.
- **For the owner to decide** (I measured these; I do not recommend one):
  1. Accept births as failing for A.
  2. Re-word the gate again. Candidates, computed from these runs:
     - cumulative births within ±20%: seed 1 is inside at the 10, 20 and 60–100 marks and again from about 260 (0.80–0.81), with a low of 0.70 at 120; seed 2 is inside only at 10 and 20 (0.80), and the owner's seed at 10, 30 and 40; they end at 0.75 and 0.67;
     - births only while the base forms ≥ 30 per window: still 12 / 12 / 15 windows out, mostly A at 0.3–0.8×;
     - stars held, the old row: 1.05–1.12× mean, with 9 / 12 / 5 marks out, mostly from 190–250 min on.
  3. Retune, which is out of scope here. For scale, I computed births (`added`) for the prototype's §9.7 governor-screen runs (`galaxyA/out/P-g*-s1.jsonl`, seed 1, 0–60 min, against the same base). In those arms the wind cooled back through the halo feed, unlike the frozen design, where it is lost.
     - g2, wind 0.3 without `starPass`: 0.93–1.17× through 50 min, then 2.07× at 60. Dropping `starPass` undoes Q1's core fix.
     - g3, `starPass` + wind 0.3: 0.84–1.32×, with stars 1.08–1.41×.
     - g4, `starPass` + wind 0.5: 0.76–1.04×.
     - The port's A: 0.60–1.38×.

     No early lever touches the late windows, where the base forms almost nothing.
- **Also worth knowing.**
  - Seed 2 has 14 flips against the prototype's 9. That is still 39×, the same kinds, and 12 of them come in the first hour.
  - Venting and the union-of-keys fix never acted (≤ 2e-14), so they remain specified but ungated, as in §9.11.
  - The machine was busy (load 4–10). The early-speed noise quartiles widened, but the medians held.


## 1. Setup and validation

**Copies.** `stage/` and `base2/` are `git checkout-index -a` copies of HEAD 1ecefa1 (the repo index was clean and `src/` is identical to the repo), each with the repo's `node_modules` symlinked. `scratch/` is a third copy used only for the bisect in §5. Nothing in the repo was touched.

**Harness port** (`stage/harness/`, `tsc`-clean via `stage/tsconfig.harness.json`): the prototype's `trace.ts`, `report.ts`, `tracking.ts`, `lockstepK.ts`, `fate.ts` and `interactions.ts`, with:
- `knobs.ts` and `PROTO` replaced by `galaxy.ts`. `GALAXY=a|classic` goes to the real `SimHost({ galaxy })` option, fresh and resumed. A snapshot carries the `galaxyA` flag in `featureState`; I checked that a resumed A host has `galaxyA(region) === true` and a resumed classic one `false`.
- `feedHeld` (removed from `cosmos.ts` by the split) is computed in the harness from `feedState` (pool + owed + due).
- The ledger reads the port's `remnantLimits` state (`ventedToHalo`, `ventedToPool`, `birthVented`, `escaped`) and counts `typeIa` and `remnantCollapsed` events. The port no longer keeps those two counters itself.
- **Births.** A `starBorn` counter per window (`born`) covers both birth paths, `ignite` and `applyAssemblies`. The §9.7 ledger form, `added` = Δstars + stars removed, is recorded next to it. `added` − `born` is the stars made by slow star–star merges (`spawnRemnant`, which emits no `starBorn`). Those are 0 under A in every window, and 0–92 per window in the base. The verdict uses `born`. The two forms give the same verdict (§3).
- New columns that change nothing else: unrounded `maxWDx` / `maxNSx`, `overWD` / `overNS` (bodies over the limit at the mark), `boxBaryons` (every non-dark body + held + hot + escaped) and feed key counts.
- The prototype's `tools/*.py`, repointed to `regateA`. New tools: `cmp.py` (row-by-row comparison), `gate2.py`, `births.py`, `summary.py`, `runner.sh`, `lockstep.sh` and `wait.sh`.

**Validation 1: classic reproduces the stored bases exactly.** These are full-length runs with the ported harness at classic, compared on every sim-derived column the two files share. Timing, harness-only keys and the new columns are excluded.

| seed | stored base | shared keys | marks equal | other rows |
|---|---|---|---|---|
| 1 | `review/out/long-s1.jsonl` (§8 harness) | 26 | 29 of 29 | – |
| 1 | `galaxyA/out/B-s1-base120.jsonl` (prototype harness) | 32 | 12 of 12 | window ledger, removals and flips equal |
| 2 | `galaxyA/out/B-s2-base.jsonl` (prototype harness) | 32 | 29 of 29 | all 545 flip, 14 track, 586 encounter, 11 merge and 4 follow rows identical |
| 4103374828 | `review/out/gate-own-base.jsonl` (§8 harness) | 26 | 29 of 29 | – |

The port is proven, and the stored bases stay valid. The stored seed-1 and owner bases have no removal counts, so they cannot give births. I reran all three bases with births recorded (`out/B-s1.jsonl`, `B-s2.jsonl`, `B-own.jsonl`). Their bodies match the stored rows exactly, as the table shows. The gates below use these new bases.

**Validation 2: A at seed 1 against the prototype.**
- At 10 min the port's A run equals the prototype's `galaxyA/out/GATE-s1.jsonl` on all 32 keys, the window ledger, the removal counts, and the flip, track and encounter rows. That is stars 540, bodies 1,986, 11 census halos, escaped 386.13.
- The 10-min rows stay identical through 40 min. The dynamics part earlier: the step-by-step hash first differs at step 68,100 (37.8 min), the census that merged two halo pairs (§5). The rounded rows show it from the 46-min encounter log and the 50-min mark.
- **The smoke figure.** Stars 540 and bodies 1,986 match. `tune`'s "halos 14" is a different counter. `haloCatalog` (`scripts/tune/snapshot.ts`) lists the census records plus the leftover friends-of-friends clumps of unabsorbed dark grains. At 600 s that is 11 records plus 3 clumps; checked in-process.
- **Where the runs part.** The first difference in the 10-min rows is at the 50-min mark at seed 1, the 20-min mark at seed 2, and 10 min (one dust grain) at the owner's seed. §5 traces each one to two port details, neither of which changes the design. With both reverted, the port reproduces the prototype bit for bit.
- **After the split the runs are statistically the same.** A against the prototype at 290 min:

| seed | stars at 290 (port / proto) | share within 2 r_t | field share ≥ 60 min | retention | flips | births 0–290 (port / proto, `added`) |
|---|---|---|---|---|---|---|
| 1 | 2,126 / 2,181 | 86.3% / 85.7% | 3.4% / 3.3% | 97.5% / 97.5% | 7 / 7 | 4,831 / 4,422 |
| 2 | 2,096 / 2,216 | 83.2% / 83.1% | 3.8% / 3.1% | 97.6% / 97.9% | 14 / 9 | 4,424 / 4,382 |
| 4103374828 | 2,322 / 2,475 | 86.9% / 88.3% | 1.7% / 1.5% | 98.1% / 98.3% | 8 / 6 | 4,981 / 5,051 |

## 2. Gate table (§9.9 format, births replacing the old stars row)

Fresh runs from the bang of A as built (`GALAXY=a`, HEAD 1ecefa1), one per seed, 0–290 min. Each run has the page's `GalaxyTracker` in-process (`out/GATE-s1.jsonl`, `GATE-s2.jsonl`, `GATE-own.jsonl`). The bases are the reruns validated in §1 (`out/B-s1.jsonl`, `B-s2.jsonl`, `B-own.jsonl`). Figures are means over the 29 ten-minute marks or windows, with [min–max]. A window is named by its end mark: "50" is 40–50 min.

| gate | target | seed 1 | seed 2 | owner (4103374828) | result |
|---|---|---|---|---|---|
| stellar bodies within 2 r_t at 290 min | ≥ 50% at every seed | **86.3%** (base 3.5%) | **83.2%** (base 16.7%) | **86.9%** (base 7.5%) | **pass** |
| **new stars born per 10-min window, against the base's births** | within ±20%; when the base has < 30, \|A − base\| ≤ 6 | **25 of 29 out.** Base ≥ 30 (16 windows): 0.85× [0.21–1.46], median 0.81, 12 out (20, 30, 50–80, 100–150). Base < 30 (13 windows, from 170): all 13 out, A − base +9 to +58 | **26 of 29 out.** Base ≥ 30 (14): 0.84× [0.44–1.79], median 0.76, 12 out (10, 30, 50–140). Base < 30 (15, from 150): 14 out, +3 to +39 | **23 of 29 out.** Base ≥ 30 (21): 0.69× [0.24–1.79], median 0.65, 15 out (20, 50–110, 130, 140, 160–190, 210). Base < 30 (8, from 220): all 8 out, +11 to +37 | **fail** at every seed |
| field share (page tracker, ≥ 60 min) | ≤ 10% | 3.4% [2.5–3.9] (base 34.8%, reaching 77.3%) | 3.8% [1.4–4.5] (base reaches 52.5%) | 1.7% [1.0–2.1] (base reaches 74.0%) | **pass** |
| 10-min retention (page tracker) | ≥ 90% | 97.5% [91.9–99.9] | 97.6% [92.4–99.9] | 98.1% [95.0–100] | **pass** |
| central flips over 290 min | ≥ 10× fewer | 531 → 7 (76×) | 545 → 14 (39×) | 563 → 8 (70×) | **pass** |
| heaviest white dwarf / neutron star at any 10-min mark (unrounded) | ≤ 4.2 / ≤ 7 | 4.2 / 6.951 | 4.2 / 4.7305 | 4.2 / 6.7 | **pass** (0 bodies over a limit at any mark) |
| star removals not matched to an event | 0 | 0 | 0 | 0 | **pass** |
| speed per window, lockstep: 0–60 min | within 10% of base | 0.93× [0.85–1.05] | 0.90× [0.84–1.00] | 0.88× [0.74–1.00] | **pass** (A is faster early) |
| speed per window, lockstep: 180–290 min (accepted: 1.34× [1.24–1.57]) | flag if mean > 1.45× or any window > 1.7× | not run | **1.34× [1.23–1.57]** (prototype 1.34× [1.24–1.57]; noise 0.997× [0.994–1.000]) | not run | **as accepted**, no flag (mean ≤ 1.45×, every window ≤ 1.7×) |
| fates on time, body peak under 5,000 | crunch and rip at the analytic end | crunch at 3,598.533 s (turnaround 1,800.000), rip at 3,899.633 s (galaxies torn 3,872.500, systems 3,898.767); 0 steps after the end; body peak 4,542 in both | not run | not run | **pass** |

**Context rows** (not gates):
- **Stars held**, the old row, against the base: 1.07× [0.81–1.29] with 9 marks out (10, 80, 90, 240–290); 1.12× [0.79–1.45] with 12 out (60, 190–290); 1.05× [0.88–1.28] with 5 out (250–290). That is the same late overshoot as §9.9.
- **Whole-box mass identity under A**: 27,000 at every mark at all three seeds (stars + gas + remnants + holes + held + hot + escaped). Escaped at 290 min: 13,485 / 13,629 / 12,604.
- **Venting**: ≤ 2e-14 at every seed (rounding only). The vent path, the union-of-keys fix and `released -= mass` never acted, as in the prototype (§9.5).
- **Census halos at 60 / 120 / 290 min**: A 3/3/3, 6/5/5 and 5/5/5; base 4/3/3, 6/5/5 and 5/4/2.
- **Body peak**: 4,775 / 4,728 / 4,900 (base 4,940 / 4,848 / 4,940).

## 3. Births per window, A against base (raw)

`born` counts `starBorn` events (both birth paths). `added` = Δstars + removed, the §9.7 ledger form. A's two columns are equal in every window, because under A no slow star–star merge leaves a star. The verdict column applies the owner's rule to `born`. "cum." is total births since the bang, A over base.

**Does the verdict depend on the small-count rule?** No. It rescues one window under `born` (seed 2, 220–230: 15 against 12) and one under `added` (seed 1, 170–180: 16 against 10). Every other small-count window misses by more than 6. The gate fails at every seed with or without the rule, and with either births counter (`added`: 23 / 25 / 24 windows out).

### Seed 1

| window (min) | A born | base born | A/base | verdict | A added | base added | A removed | base removed | cum. born A/base |
|---|---|---|---|---|---|---|---|---|---|
| 0–10 | 573 | 662 | 0.87 | pass | 573 | 662 | 33 | 227 | 0.87 |
| 10–20 | 408 | 527 | 0.77 | OUT | 408 | 527 | 215 | 279 | 0.83 |
| 20–30 | 438 | 634 | 0.69 | OUT | 438 | 634 | 250 | 226 | 0.78 |
| 30–40 | 466 | 552 | 0.84 | pass | 466 | 552 | 254 | 339 | 0.79 |
| 40–50 | 365 | 608 | 0.60 | OUT | 365 | 608 | 252 | 430 | 0.75 |
| 50–60 | 491 | 357 | 1.38 | OUT | 491 | 357 | 213 | 335 | 0.82 |
| 60–70 | 359 | 292 | 1.23 | OUT | 359 | 292 | 183 | 303 | 0.85 |
| 70–80 | 170 | 245 | 0.69 | OUT | 170 | 245 | 98 | 290 | 0.84 |
| 80–90 | 153 | 168 | 0.91 | pass | 153 | 168 | 92 | 182 | 0.85 |
| 90–100 | 125 | 358 | 0.35 | OUT | 125 | 361 | 145 | 136 | 0.81 |
| 100–110 | 154 | 744 | 0.21 | OUT | 154 | 836 | 158 | 403 | 0.72 |
| 110–120 | 158 | 340 | 0.46 | OUT | 158 | 364 | 159 | 223 | 0.70 |
| 120–130 | 163 | 132 | 1.23 | OUT | 163 | 145 | 138 | 197 | 0.72 |
| 130–140 | 143 | 98 | 1.46 | OUT | 143 | 103 | 95 | 152 | 0.73 |
| 140–150 | 109 | 141 | 0.77 | OUT | 109 | 155 | 53 | 167 | 0.73 |
| 150–160 | 88 | 76 | 1.16 | pass | 88 | 79 | 33 | 94 | 0.74 |
| 160–170 | 49 | 14 | 3.50 | OUT (small) | 49 | 18 | 20 | 91 | 0.74 |
| 170–180 | 16 | 7 | 2.29 | OUT (small) | 16 | 10 | 19 | 63 | 0.74 |
| 180–190 | 44 | 6 | 7.33 | OUT (small) | 44 | 8 | 30 | 72 | 0.75 |
| 190–200 | 25 | 3 | 8.33 | OUT (small) | 25 | 3 | 32 | 29 | 0.75 |
| 200–210 | 58 | 0 | – | OUT (small) | 58 | 1 | 34 | 61 | 0.76 |
| 210–220 | 48 | 0 | – | OUT (small) | 48 | 3 | 42 | 34 | 0.77 |
| 220–230 | 50 | 1 | 50.00 | OUT (small) | 50 | 2 | 32 | 42 | 0.78 |
| 230–240 | 40 | 1 | 40.00 | OUT (small) | 40 | 1 | 30 | 27 | 0.79 |
| 240–250 | 26 | 0 | – | OUT (small) | 26 | 0 | 16 | 22 | 0.79 |
| 250–260 | 41 | 0 | – | OUT (small) | 41 | 0 | 26 | 16 | 0.80 |
| 260–270 | 26 | 0 | – | OUT (small) | 26 | 0 | 16 | 16 | 0.80 |
| 270–280 | 23 | 0 | – | OUT (small) | 23 | 0 | 18 | 9 | 0.81 |
| 280–290 | 22 | 1 | 22.00 | OUT (small) | 22 | 1 | 19 | 24 | 0.81 |

### Seed 2

| window (min) | A born | base born | A/base | verdict | A added | base added | A removed | base removed | cum. born A/base |
|---|---|---|---|---|---|---|---|---|---|
| 0–10 | 580 | 726 | 0.80 | OUT | 580 | 726 | 57 | 200 | 0.80 |
| 10–20 | 432 | 533 | 0.81 | pass | 432 | 533 | 191 | 284 | 0.80 |
| 20–30 | 387 | 561 | 0.69 | OUT | 387 | 561 | 244 | 258 | 0.77 |
| 30–40 | 460 | 542 | 0.85 | pass | 460 | 542 | 288 | 318 | 0.79 |
| 40–50 | 399 | 548 | 0.73 | OUT | 399 | 548 | 215 | 467 | 0.78 |
| 50–60 | 472 | 1058 | 0.45 | OUT | 472 | 1060 | 278 | 594 | 0.69 |
| 60–70 | 427 | 537 | 0.80 | OUT | 427 | 537 | 205 | 486 | 0.70 |
| 70–80 | 193 | 435 | 0.44 | OUT | 193 | 436 | 100 | 408 | 0.68 |
| 80–90 | 164 | 362 | 0.45 | OUT | 164 | 373 | 70 | 301 | 0.66 |
| 90–100 | 81 | 174 | 0.47 | OUT | 81 | 182 | 56 | 131 | 0.66 |
| 100–110 | 93 | 70 | 1.33 | OUT | 93 | 78 | 65 | 126 | 0.66 |
| 110–120 | 71 | 104 | 0.68 | OUT | 71 | 113 | 42 | 124 | 0.67 |
| 120–130 | 84 | 47 | 1.79 | OUT | 84 | 49 | 43 | 106 | 0.67 |
| 130–140 | 50 | 35 | 1.43 | OUT | 50 | 39 | 39 | 82 | 0.68 |
| 140–150 | 59 | 20 | 2.95 | OUT (small) | 59 | 24 | 37 | 78 | 0.69 |
| 150–160 | 51 | 12 | 4.25 | OUT (small) | 51 | 13 | 32 | 62 | 0.69 |
| 160–170 | 42 | 10 | 4.20 | OUT (small) | 42 | 13 | 35 | 48 | 0.70 |
| 170–180 | 40 | 12 | 3.33 | OUT (small) | 40 | 15 | 24 | 47 | 0.71 |
| 180–190 | 40 | 14 | 2.86 | OUT (small) | 40 | 18 | 25 | 50 | 0.71 |
| 190–200 | 38 | 22 | 1.73 | OUT (small) | 38 | 25 | 37 | 65 | 0.72 |
| 200–210 | 32 | 8 | 4.00 | OUT (small) | 32 | 8 | 31 | 43 | 0.72 |
| 210–220 | 38 | 10 | 3.80 | OUT (small) | 38 | 11 | 33 | 31 | 0.72 |
| 220–230 | 15 | 12 | 1.25 | pass (small) | 15 | 13 | 29 | 33 | 0.73 |
| 230–240 | 31 | 21 | 1.48 | OUT (small) | 31 | 22 | 33 | 39 | 0.73 |
| 240–250 | 36 | 9 | 4.00 | OUT (small) | 36 | 11 | 31 | 43 | 0.73 |
| 250–260 | 31 | 1 | 31.00 | OUT (small) | 31 | 1 | 26 | 23 | 0.74 |
| 260–270 | 26 | 2 | 13.00 | OUT (small) | 26 | 2 | 20 | 28 | 0.74 |
| 270–280 | 29 | 0 | – | OUT (small) | 29 | 0 | 19 | 17 | 0.75 |
| 280–290 | 23 | 0 | – | OUT (small) | 23 | 0 | 23 | 18 | 0.75 |

### Seed 4103374828

| window (min) | A born | base born | A/base | verdict | A added | base added | A removed | base removed | cum. born A/base |
|---|---|---|---|---|---|---|---|---|---|
| 0–10 | 570 | 702 | 0.81 | pass | 570 | 702 | 65 | 232 | 0.81 |
| 10–20 | 424 | 580 | 0.73 | OUT | 424 | 580 | 208 | 269 | 0.78 |
| 20–30 | 482 | 535 | 0.90 | pass | 482 | 535 | 196 | 293 | 0.81 |
| 30–40 | 526 | 619 | 0.85 | pass | 526 | 619 | 309 | 390 | 0.82 |
| 40–50 | 467 | 748 | 0.62 | OUT | 467 | 748 | 310 | 459 | 0.78 |
| 50–60 | 583 | 939 | 0.62 | OUT | 583 | 942 | 258 | 555 | 0.74 |
| 60–70 | 345 | 741 | 0.47 | OUT | 345 | 745 | 205 | 621 | 0.70 |
| 70–80 | 238 | 307 | 0.78 | OUT | 238 | 309 | 127 | 382 | 0.70 |
| 80–90 | 156 | 502 | 0.31 | OUT | 156 | 510 | 119 | 328 | 0.67 |
| 90–100 | 126 | 410 | 0.31 | OUT | 126 | 427 | 96 | 298 | 0.64 |
| 100–110 | 112 | 146 | 0.77 | OUT | 112 | 153 | 81 | 179 | 0.65 |
| 110–120 | 143 | 158 | 0.91 | pass | 143 | 169 | 50 | 202 | 0.65 |
| 120–130 | 78 | 133 | 0.59 | OUT | 78 | 141 | 63 | 163 | 0.65 |
| 130–140 | 105 | 162 | 0.65 | OUT | 105 | 175 | 37 | 172 | 0.65 |
| 140–150 | 64 | 71 | 0.90 | pass | 64 | 79 | 41 | 145 | 0.65 |
| 150–160 | 63 | 120 | 0.53 | OUT | 63 | 134 | 38 | 164 | 0.65 |
| 160–170 | 58 | 115 | 0.50 | OUT | 58 | 122 | 34 | 98 | 0.65 |
| 170–180 | 32 | 135 | 0.24 | OUT | 32 | 147 | 32 | 109 | 0.64 |
| 180–190 | 46 | 155 | 0.30 | OUT | 46 | 185 | 47 | 190 | 0.63 |
| 190–200 | 43 | 52 | 0.83 | pass | 43 | 61 | 36 | 94 | 0.64 |
| 200–210 | 61 | 34 | 1.79 | OUT | 61 | 45 | 48 | 93 | 0.64 |
| 210–220 | 49 | 20 | 2.45 | OUT (small) | 49 | 22 | 24 | 63 | 0.65 |
| 220–230 | 30 | 9 | 3.33 | OUT (small) | 30 | 12 | 36 | 76 | 0.65 |
| 230–240 | 21 | 10 | 2.10 | OUT (small) | 21 | 11 | 32 | 49 | 0.65 |
| 240–250 | 34 | 2 | 17.00 | OUT (small) | 34 | 5 | 31 | 39 | 0.66 |
| 250–260 | 29 | 2 | 14.50 | OUT (small) | 29 | 2 | 29 | 33 | 0.66 |
| 260–270 | 27 | 0 | – | OUT (small) | 27 | 0 | 42 | 26 | 0.66 |
| 270–280 | 38 | 1 | 38.00 | OUT (small) | 38 | 1 | 42 | 30 | 0.67 |
| 280–290 | 31 | 1 | 31.00 | OUT (small) | 31 | 1 | 23 | 21 | 0.67 |

**Why births fail, by epoch** (sums over the epoch; stars at its end):

| seed | epoch (min) | born A / base | stars removed A / base | stars held at the end, A / base |
|---|---|---|---|---|
| 1 | 0–60 | 2,741 / 3,340 (0.82) | 1,217 / 1,836 | 1,524 / 1,504 |
| 1 | 60–180 | 1,687 / 2,615 (0.65) | 1,193 / 2,301 | 2,018 / 1,979 |
| 1 | 180–290 | 403 / 12 | 295 / 352 | 2,126 / 1,646 |
| 2 | 0–60 | 2,730 / 3,968 (0.69) | 1,273 / 2,121 | 1,457 / 1,849 |
| 2 | 60–180 | 1,355 / 1,818 (0.75) | 748 / 1,999 | 2,064 / 1,722 |
| 2 | 180–290 | 339 / 99 | 307 / 390 | 2,096 / 1,443 |
| owner | 0–60 | 3,052 / 4,123 (0.74) | 1,346 / 2,198 | 1,706 / 1,928 |
| owner | 60–180 | 1,520 / 3,000 (0.51) | 923 / 2,861 | 2,303 / 2,178 |
| owner | 180–290 | 409 / 286 | 390 / 714 | 2,322 / 1,809 |

- **Early and mid run, A forms 0.5–0.8× the base's stars and holds about as many.** The base destroys 1.5–3× as many stars, mostly in star–star contacts that turn them to gas, which then re-forms stars. A's `starPass` stops most of that turnover (§9.3), and its wind removes half of all ejecta for good (§9.7). So A needs fewer births to hold the same stars. The base's births also come in bursts (seed 1: 168 → 358 → 744 → 340 over 80–120 min), which a single-window ±20% band cannot follow.
- **Late, the base stops forming stars and A does not.** From the 160–170 window at seed 1 and the 140–150 window at seed 2, the base forms 0–22 per window, with its gas spread through the field at the dust cap. A forms 15–59 per window in its intact discs. At the owner's seed this starts at 210–220: base 0–20, A 21–49. This is the situation of §9.7.
- **The prototype design fails this gate the same way, at every seed.**
  - Under `added`, the prototype's gate runs (`galaxyA/out/GATE-s1`, `GATE-s2`, `GATE-own`) against the same validated bases have 26 / 27 / 23 windows out. The port has 23 / 25 / 24.
  - Under `born`, the prototype's exact seed-1 trajectory, the scratch run with all three reverts (`out/X-bary-s1.jsonl`, §5), has 26 of 29 out, 13 of them small-count, against the port's 25 (`out/births-proto-s1.md`).
  - Total births over 0–290 are within 1–9% of the prototype's (§1).
  - This is the design's profile, not a port deviation (§5).
- **Cumulative births** stay at 0.70–0.87× the base at seed 1, ending at 0.81. They end at 0.75 at seed 2 and 0.67 at the owner's seed.

## 4. Lockstep speed

The method is §9.9's. The base side (stage copy, classic) and the B side alternate 900-step blocks in two processes (`tools/lockstep.sh`, `stage/harness/lockstepK.ts`). Each figure is the median of the block ratios B / base. The noise pair is the base against the pristine `base2` copy, run just before its A pair. Threads are 0 throughout.

The machine was busier than in the prototype session: load average 4–10 from other agents' browsers and suites. Per-window noise medians stayed within 0.986–1.023, but block quartiles widened to 0.926–1.115, against 0.988–1.007 before. Every hash matched in the noise pairs.

**0–60 min, fresh from the bang** (`out/lock/noise-*`, `lock-*`):

| window (min) | noise s1 | noise s2 | noise owner | A s1 | A s2 | A owner | A mean |
|---|---|---|---|---|---|---|---|
| 0–2 | 1.010 | 0.998 | 0.991 | 0.981 | 0.996 | 0.996 | 0.991 |
| 2–5 | 1.023 | 0.996 | 0.996 | 0.931 | 0.910 | 0.913 | 0.918 |
| 5–10 | 0.991 | 0.996 | 0.991 | 0.885 | 0.858 | 0.848 | 0.863 |
| 10–20 | 0.994 | 0.994 | 0.986 | 0.847 | 0.837 | 0.743 | 0.809 |
| 20–30 | 0.992 | 0.999 | 1.004 | 0.878 | 0.871 | 0.841 | 0.863 |
| 30–40 | 0.987 | 0.998 | 1.012 | 0.913 | 0.880 | 0.866 | 0.886 |
| 40–60 | 1.001 | 0.998 | 0.997 | 1.053 | 0.915 | 0.946 | 0.971 |
| mean | 1.000 | 0.997 | 0.997 | 0.927 | 0.895 | 0.879 | 0.900 |

- Noise over all 21 cells: 0.998× [0.986–1.023]. A: 0.90× [0.74–1.05], against the prototype's 0.92× [0.81–1.04].
- The one window above 1.0 by more than the noise is seed 1, 40–60 min, at 1.053; the prototype had 1.039 there. It is within the 10% gate.

**180–290 min, seed 2**: both sides resumed from 180-min snapshots of their own gate runs (`out/snap/base/s2-t10800.bin` from `B-s2`, `out/snap/a/s2-t10800.bin` from `GATE-s2`). The late noise pair ran just before (`out/lock/noiselate-*`, `late-*`). The resumed base side retraces `B-s2`'s stars exactly (1,711 → 1,443).

| window (min) | noise (base vs base2) | A vs base (port) | prototype A (§9.9) | ms/step base → A | mean bodies base / A |
|---|---|---|---|---|---|
| 180–182 | 0.996 | 1.236 | 1.26 | 4.20 → 5.18 | 4,627 / 4,426 |
| 182–185 | 1.000 | 1.236 | 1.28 | 4.17 → 5.13 | 4,620 / 4,421 |
| 185–190 | 1.000 | 1.234 | 1.24 | 4.19 → 5.19 | 4,607 / 4,422 |
| 190–200 | 0.998 | 1.255 | 1.29 | 4.25 → 5.40 | 4,590 / 4,443 |
| 200–210 | 0.997 | 1.302 | 1.29 | 4.24 → 5.52 | 4,557 / 4,472 |
| 210–220 | 0.998 | 1.332 | 1.33 | 4.07 → 5.41 | 4,527 / 4,508 |
| 220–240 | 0.998 | 1.368 | 1.36 | 4.13 → 5.69 | 4,509 / 4,564 |
| 240–270 | 0.996 | 1.490 | 1.48 | 3.94 → 5.84 | 4,477 / 4,683 |
| 270–290 | 0.994 | 1.574 | 1.57 | 3.98 → 6.22 | 4,441 / 4,712 |
| mean of windows | 0.997 [0.994–1.000] | **1.336 [1.234–1.574]** | 1.34 [1.24–1.57] | | |

- **This is the cost the owner accepted, reproduced.** The mean of the window ratios is 1.34× against the accepted 1.34×, and every window is within 0.04 of the prototype's.
- **No flag.** The mean is under 1.45× and no window is over 1.7×. Two single windows, 240–270 (1.49) and 270–290 (1.57), sit above 1.45, as they did in the prototype (1.48 and 1.57).
- **Weighted by time** the 110 min average 1.41× (prototype, same weighting: 1.41×). The "1.34×" in both is the unweighted mean of the nine windows.
- As in §9.9, the gap widens because the base gets cheaper as its galaxies come apart (4.20 → 3.98 ms) while A gets dearer (5.18 → 6.22 ms). The body counts are within 6% of each other, and A's run up to 4,712.


## 5. Bisect: port against prototype

**The failing gate (births) is not a port effect.** The prototype's own frozen-design runs fail it the same way (§3). The bisect therefore asked a narrower question: where, and why, does the port's trajectory leave the prototype's? I compared step-by-step dynamics hashes (`stage/harness/hashsteps.ts`: id, kind, x, y, vx, vy and mass every 30 steps, plus events) against the frozen prototype (`galaxyA/stage` with `q/hold/FINAL.env`). The deviations were toggled one at a time in `scratch/`, never in the repo.

1. **A seventh, undeclared difference: the merge barycentre's arithmetic.** It explains the first divergence at seed 1. At seeds 2 and 4103374828 it is one of the two causes (item 2); I did not check which of the two comes first in the unmodified port there.
   - The port's `mergeInto` (`halos/census.ts`) under A does `x_keep += M_lost·dx / M_t`. The prototype did `(M_keep·x_keep + M_lost·(x_keep + dx)) / M_t`. The two are equal in exact arithmetic and differ in the last bit.
   - At seed 1 the first dynamics difference is at step 68,100. That is the census at step 68,099 (2,270 s), which merged halos 7→2 and 9→10. The hash is equal at every 30-step check from step 60,000 to 68,070, and all 57 earlier remnant and merger events match.
   - Reverting only the barycentre (`X_BARY=proto`) makes the dynamics hash equal the prototype's at every check from step 60,000 to 84,600.
   - Reverting it together with `mergeReach`'s arithmetic form (`3·(r_s,A + r_s,B)` against `0.5·(r_t,A + r_t,B)`, also only floating point) reproduces the prototype's whole seed-1 gate run exactly. That covers all 29 marks and every flip, track, encounter, merge and follow row (`out/X-bary-s1.jsonl`).
2. **Deviation 1, the sweep in id order.** It is the next divergence at seed 2.
   - With item 1 reverted, the seed-2 dynamics part at step 21,104 (703 s). One 2 Hz sweep then held a white dwarf over 4.2 (id 6552) and a neutron star over 7 (id 8620).
   - The prototype went in index order and collapsed the neutron star first, so its hole got id 11820. The port goes in id order and explodes the white dwarf first. Its ejecta take the next ids, and the hole gets 11830.
   - Different ids give a different body order, and the floating-point sums diverge.
   - With items 1 and 2 both reverted (`X_SWEEP=index`), the port reproduces the prototype exactly through 60 min at seed 2 and at the owner's seed (`out/X-bs-s2-60.jsonl`, `X-bs-s4103374828-60.jsonl`). Without them, the owner's seed already differs by one dust grain at 10 min.
3. **Deviations 2–6 changed nothing observable.** I did not isolate the `mergeReach` form (item 1) on its own.
   - Deviations 2 and 6 change only signatures.
   - Deviation 3: `bodies.seed` is never read by sim code (grep). The hole seed moves the 16-column state hash from the first collapse on, but not the dynamics.
   - Deviation 4: venting was ≤ 2e-14 in every run, so the union-of-keys fix and `released -= mass` never acted.
   - Deviation 5: the frozen design already had `groupPath` false, and the dropped debounce served only the group path.
- **None of these differences is a design change.** Each only re-seeds the N-body chaos at one event. After the split, port and prototype are statistically the same (§1 table: stars at 290 min 2–6% lower in the port, the same shares, field shares, retention and births profile).
- Seed 2's 14 flips (prototype 9) are 7 rank changes, 3 host switches at halo mergers, 2 radius crossings and 2 first titles. Twelve of them come in the first hour, and they are the same kinds as §9.6. One hole, 12359, makes 4 of them.
- Matching the prototype bit for bit would mean adopting its two arithmetic forms and its index-order sweep. That would move A's pinned hash (`galaxy-a-resume`, 672e401fb5117eb3) and gain nothing, so I do not suggest it.

## 6. Fates (seed 1, A)

`stage/harness/fate.ts` at seed 1, `GALAXY=a` (`out/FATE-crunch-s1.jsonl`, `FATE-rip-s1.jsonl`). Classic runs of the same harness are for reference (`out/FATE-*-s1-classic.jsonl`).

| fate | analytic milestones | A (port) | prototype A (§9.9) | classic (same harness) |
|---|---|---|---|---|
| crunch | turnaround 1,800, crunch 3,598.536 | turnaround 1,800.000, crunch at 3,598.533 (the last step before the analytic end), 0 steps after | identical | identical |
| rip | galaxies torn 3,872.521, systems 3,898.775, rip 3,899.667 | torn 3,872.500, systems 3,898.767, rip 3,899.633, 0 steps after | identical | identical |
| body peak | under 5,000 | 4,542 in both (the bang peak; at most 4,373 at the marks) | 4,542 | crunch 4,941, rip 4,823 |

- **No bad bodies and nothing over the cap.** The four runs (A and classic, crunch and rip) have no non-finite value and no body over the cap at any of their 215–220 marks. One body sits momentarily outside the box at 3–4 marks per run, as in the prototype's runs (4 marks each).
- **The rip tears what A built.** At the rip, 7 of the 949 tagged bound galaxy stars are still bound (0.7%), against the prototype's 6 of 892. The 2 tagged hole–star cores are both unbound.
