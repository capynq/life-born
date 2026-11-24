# Trade scope probe: settled lights, links and cadence (LB-29)

> Probe report, 2026-11-24 (prober lb29). Input to LB-9 and the civ clock design ([civ-clock](2026-11-24-civ-clock.md) section 6). Headless bun, no civ model: a stub loop on real lights. Tree: HEAD 60b0271. Scripts and raw rows: `/Users/capynq/.claude/jobs/29385350/tmp/lb29/` (`out/*.jsonl`).

## 0. Verdict

- **Headline.** The design's 500 settled lights, 2,000 links (K=4), trade every 8 steps hold within 10% in every window at 0 and 6 helpers, seeds 1 to 3, if LB-9's step and trade code stays under about 0.16 us per light all in (typed code is 0.04 to 0.07, the heavy bracket 0.135: both pass). Under the one constant of 0.08 ms for lights + trade, typed code reaches about 1,000 lights (K=4, cadence 8) and heavy code about 550; beyond that the curve of section 8 coarsens. Measured margin: even every open light settled (up to 2,040) stayed at or under 7.5% of a step with typed code in every cell, so the constant is conservative for typed code.
- **The step tier and trade are cheap if LB-9 writes them like the stub, and bind if it writes them like objects.** A typed-column stub costs 0.04 to 0.07 us per light per step all in (links K=4, every 8 steps) and about 0.011 us per link update. Settling every open light (900 at min 30, up to 1,840 at min 60, up to 2,040 at min 120) adds at most 7.5% of a step at 6 helpers and at most 3% at 0 helpers (one 5.3% outlier chunk). An object-based bracket (uncached host lookups, record reads, pow, a hash draw, K neighbour reads) costs 0.125 to 0.17 us per light and goes over 10% at 6 helpers from about 900 lights.
- **The budget is tighter than 0.2 ms at 6 helpers.** 10% of a step is 0.120 to 0.143 ms at min 30 (seeds 1 to 3), 0.18 to 0.22 at min 60 and 0.203 to 0.207 at min 120; at 0 helpers 0.22 to 0.50. The design's 0.2 ms is right except around min 30 with helpers; there the cap is 0.12 ms for all civ work.
- **Cadence absorbs the links, but only the links.** With K at most 8, trade cadence 4 vs 32 moves the total by under 35% (the per-light update dominates). Up to about 500 lights cadence alone (4 to 8) is enough; past the point where the lights alone fill the budget, the lights must coarsen too (section 8).
- Idle cost is 0.04 to 0.09 us per step (0.00004 to 0.00009 ms) for the stub body, over 200 times under the 0.02 ms target. The stub is read-only: all 20 lockstep end hashes are identical across the three arms.

## 1. Stub model

A post system `civStub` registered in the scheduler of the restored region (so scheduler and cache effects are real).
- **Lights.** The N live `Kind.Star` bodies with a `planetSystems` record that still has a surviving planet (`systemOfStar(seed, id).planets`, `mask`), nearest by wrapped distance (`wrapDelta`) to a mid-list seed star: a spreading civ is local. "Open lights" below counts these.
- **Per light per step** (typed columns, the cheap end): cached host index validated against `bodies.id` (fallback `bodies.indexOf`), reads of host kind, mass, age, flags, the record mask (`recordOf`), one neighbour's settled and tech; four field updates and a stage step.
- **Links.** K nearest settled lights per light, so L = N x K directed link entries (the design's 500 lights, 2,000 links is K=4). **Per link update:** two cached host indices, `wrapDelta` on x and y, `sqrt`, a stock flow between two lights, a volume counter. Staggered: link e updates when step mod cadence = e mod cadence (flat load). A burst variant (all links on one step in cadence) is also measured.
- **Heavy bracket** (`stubHeavy.ts`): array of record objects, `bodies.indexOf` for host and both link ends every time, `pow` for luminosity and lifetime, mask popcount, K neighbour object reads, `hash32` draw per light, `exp` falloff per link. It stands for "LB-9 written naively".
- **Light period `p`** (curve validation only; `lp` in the scripts): lights update every p-th step in a stagger, rates scaled by p.

## 2. Method and noise

- Saves of seeds 1, 2, 3 written at game-min 30, 60, 120 (bang at step 0, 0 helpers, v8 serialised), restored into `SimHost` at 0 and 6 helpers. Helpers engaged: `gravityThreads` 6 on every arm and about 320 of 360 steps pooled per chunk.
- **Sweep** (stub's own `performance.now` time per step, 60 warm-up steps then 300 to 400 steps per point): N in {50, 200, 500, 1000, 3000 capped}, K in {2, 4, 8}, cadence in {4, 8, 32}, plus bursts; a fresh restore per (K, cadence) group, so a window drifts at most about 2 game-min. Seed 1: 2 reps, minimum taken; seeds 2, 3: 1 rep (JIT prewarmed). Points over 0.6 ms were to be pruned; none were.
- **Lockstep** (arms A base, B base twin, C base + stub; 300-step chunks, order rotated, R = 6 rounds, 600 warm-up steps; three restored hosts in one process): cost is wall ms per step. Combos: idle, 200, 500, all lights at K4/c8 and K8/c4, 500 burst (seed 1); idle, 500, all K4/c8, all K8/c4 (seeds 2, 3). **Drift:** a lockstep window runs 12 to 18 game-min past its mark (min 30 reads 30 to about 48).
- **Noise (92 lockstep rows):** |B - A| / A has median 0.36%, p90 0.92%, one 5.9%; per-chunk sd of A median 1.8%. The 10% test is C - A against that spread. Added minus self time has median +0.003 ms (sd 0.02): stub cache pollution of the sim is negligible, so the stub's self time is the cost.
- **Slow chunks, cause not identified.** Single chunks run 1.3 to 4.5x over the model: 7 of the 54 curve chunks (13%), and some lockstep chunks. The 12 lockstep all-lights K4/c8 rows are all at or under 0.067 us per light, the in-situ coefficient used below, so that coefficient absorbs the ordinary chunks but not the slow 13%. They recur at 0 and 6 helpers in runs with the same process history (windows 30, 60, 120 in one process) and vanished when min 120 was rerun alone (1,800 lights K4/c4: 0.44 ms, rerun 0.073 to 0.080; typed K8/c4, seed 2, min 60: 0.23, rerun 0.077; heavy at 6 helpers, min 120: 0.73, rerun 0.245). They last a whole chunk (worst step 0.70 ms against a 0.44 mean), so they are not one pause, and arm A is unaffected in the same chunk. A branch-counting rerun found stale-index fallbacks (0 to 400 per 400 steps, under 0.1%), no host that is not a Star and no missing record, so no rare branch explains them. Treat them as stub or JIT state, but LB-9 should expect 2 to 4x chunks and keep the 0.12 ms ceiling with that in mind.

## 3. Base, lights, budget (idle chunk ms per step; 10% in brackets)

| Window | 0 helpers | 6 helpers | Open lights (stars) seeds 1 to 3 |
|---|---|---|---|
| min 30 | 2.18 to 2.66 (0.22 to 0.27) | 1.20 to 1.43 (**0.120** to 0.143) | 893 to 948 (1,085 to 1,142) |
| min 60 | 4.03 to 4.82 (0.40 to 0.48) | 1.80 to 2.15 (0.18 to 0.22) | 1,547 to 1,839 (1,906 to 2,253) |
| min 120 | 4.80 to 5.01 (0.48 to 0.50) | 2.03 to 2.07 (0.203 to 0.207) | 1,806 to 2,038 (2,470 to 2,708) |

N = 1,000 exists only at min 60 and 120, and N = 3,000 never: it means "all open lights" (900, 1,550 to 1,840, 1,800 to 2,040). Per-light fits: typed a = 0.028 to 0.051 us, b = 0.008 to 0.012 us; heavy a = 0.099 to 0.120 us, b = 0.023 to 0.029 us (R2 0.80 to 0.99).

## 4. Sweep, typed stub: ms per step added (worst of 3 seeds x 2 helper counts)

| K / cadence | N=50 | N=200 | N=500 | N=1000 | all lights (900 to 2,040) |
|---|---|---|---|---|---|
| 2 / 8 | 0.004 | 0.016 | 0.038 | 0.071 | 0.126 |
| 4 / 4 | 0.007 | 0.018 | 0.035 | 0.059 | 0.107 |
| 4 / 8 | 0.006 | 0.018 | 0.034 | 0.058 | 0.097 |
| 4 / 32 | 0.006 | 0.017 | 0.040 | 0.060 | 0.096 |
| 8 / 4 | 0.007 | 0.021 | 0.046 | 0.078 | 0.140 |
| 8 / 32 | 0.006 | 0.017 | 0.033 | 0.054 | 0.097 |

As a share of each cell's own 10%: at most 67% (all lights, K2/c4, one outlier chunk), 52% at N = 1,000 at worst, typically 20 to 45%. **Heavy stub (seed 1, sweep):** N=200 0.03 to 0.05 (one 0.16 first-window outlier), N=500 0.08 to 0.10, N=1,000 0.14 to 0.19, all lights 0.22 to 0.32 ms; 52 to 76% of the 10% at N=500, 93 to 135% at 1,000, 112 to 167% at all lights.
Worst single step (N at least 900): staggered median 0.107, p90 0.175 ms; burst median 0.164, p90 0.278 ms. Burst is the same mean but a 1.5x spike on the trade step; stagger it.

## 5. Lockstep, C minus A as a percent of A (0 / 6 helpers)

| Case | min 30 | min 60 | min 120 |
|---|---|---|---|
| idle | -0.2 to 0.3 / -0.6 to 0.6 | -0.9 to -0.1 / -0.5 to 0.6 | -0.1 to 0.9 / -0.3 to 0.7 |
| typed 500, K4/c8 | 0.6 to 3.3 / 1.4 to 6.3 | 0.2 to 0.8 / 2.0 to 3.6 | 0.5 to 0.8 / 1.6 to 2.9 |
| typed all lights, K4/c8 | 1.0 to 2.2 / 2.6 to 3.9 | 0.1 to 1.1 / 3.0 to 5.9 | 1.6 to 3.0 / 4.4 to 6.6 |
| typed all lights, K8/c4 | 2.2 to 2.4 / 4.4 to 5.0 | 1.3 to 5.3 / 5.0 to 14.3 | 1.8 to 2.9 / 7.2 to 7.5 |
| heavy 500, K4/c8 (seed 1) | 2.3 / 7.0 | 1.6 / 5.2 | 1.4 / 3.3 |
| heavy all lights, K4/c8 | 5.5 / **11.8** | 4.8 / **12.2** | 5.0 / **13.0** |
| heavy all lights, K8/c4 | 5.7 / **14.6** | 6.4 / **15.7** | 7.1 / **16.3** |

Rows are the min and max over seeds 1 to 3 for typed. The high ends 5.3% and 14.3% (K8/c4, seed 2, min 60) are the outlier of section 2 (rerun 2.8%); the 3.3% and 6.3% at 500 lights, min 30, are seed 1's first-window JIT effect (prewarmed rerun 0.7% and 2.2%). Heavy rows are seed 1 only (R = 4); the 6 helper min 120 cells reran at 13.2 / 12.9 and 16.3% after a 39 / 28% first reading.

## 6. Fine tier, snapshot, frame

**Fine-tier burst** (1e4 ticks of a stub world, seed 1, 0 helpers, min 60 and 120; `SimHost.advance(1000, 8)` slices; base slice median 9 to 10.5 ms, p99 13.7 to 14.6 ms, max 14 to 15.5):

| us per tick | Burst in one step: that step / worst slice | Cap 1,024 ticks per step | Cap 256 | Cap 64 |
|---|---|---|---|---|
| 0.5 | 5 to 11 ms / 13 to 15 ms (no hitch) | 0.5 ms per step, slice 11.8 to 13.4 | 0.15 ms | 0.04 to 0.19 ms |
| 2 | 20 to 21 ms / 23 to 26 ms (**hitch +10**) | 2.1 ms, slice 13.4 to 13.8 | 0.55 to 0.65 ms, slice 15 to 16 | 0.14 to 0.22 ms |
| 5 | 50 to 52 ms / 54 to 57 ms (**hitch +40**) | 5.1 to 5.5 ms, slice 11.9 to 13.4 | 1.3 to 1.5 ms, slice 13 to 15 | 0.36 to 0.39 ms, slice 17 to 19 |

A cap of 1,024 ticks per step keeps every slice inside the base spread, but is 5 ms of civ work in a step at 5 us per tick. **Rule:** ticks per step at most `floor(300 / us per tick)` (600, 150, 60 ticks for 0.5, 2, 5 us: 0.3 ms per step), so 1e4 ticks drain in 17 to 170 steps. **Window average:** fine plus events get 0.02 ms per step, which is 360 ms per 10 game-min (18,000 steps): 720k, 180k, 72k fine ticks at 0.5, 2, 5 us, that is 36, 9, 3.6 civs at the design's 20,000 world-years each per 10 game-min; bursts above that must queue (counts again).

**snapshot() and structuredClone** (seed 1, ms; min 30 / 60 / 120). Base: snapshot 2.1 / 3.4 / 4.8, clone 2.0 / 3.3 / 4.3, serialised 1.2 / 1.9 / 2.6 MB. 1,024 log entries: +0.6 / +0.4 / +0.5 ms, +77 KB. Civ records (14 fields, 4 links): N=500 +0.5 / +0.6 / +0.4; N=1,000 +1.2 / +1.4 / +1.2; N=3,000 +3.6 / +3.8 / +3.8 ms each for snapshot and for clone, +0.27 KB per record (+0.8 MB at 3,000). So at 3,000 records and min 120 a save costs about 9 ms to snapshot and 9 ms to clone, once per save, not per step.

**fillFrame** (0.35 / 0.49 / 0.49 ms for 2.5k / 4.1k / 4.6k bodies; frame has 16 to 18 KB of the new columns at Uint8 + Uint8 + Uint16, 24 KB at 6,000 bodies). Extra 3 columns per frame: dense `Int32Array` id-to-slot lookup 0.006 to 0.028 ms (2 to 6%); `Map.get` 0.02 to 0.065 ms (up to 13%); sparse (zero-fill, then N `indexOf`) 0.002 ms at N=50, 0.006 to 0.017 at 500, 0.04 to 0.075 at 3,000. At 1x there are 2 frames per step: at most 0.056 ms per step dense (typically 0.02), 0.13 `Map`. Use sparse below N=500, dense above; never `Map`.

## 7. Caps (lights N, links K per light, trade cadence)

Rule applied: **U = 0.08 ms per step is one constant for lights + trade, set by the strictest helper column** (two thirds of 0.120, the 6 helper min 30 cell). It does not depend on helper count or window (a schedule keyed to either would differ between machines); the other cells (0.14 to 0.5 ms) are headroom, not input. The rest of the 0.12 ms: fine tier and events 0.02 ms averaged (above), frame columns 0.02 ms, idle 0.0001 ms. Cap = min(N_max, open lights now).

| Coefficients (us) | K2/c8 | K4/c4 | K4/c8 | K4/c32 | K8/c4 | K8/c8 | K8/c32 |
|---|---|---|---|---|---|---|---|
| typed stub in situ a=0.07, b=0.015 | 1,084 | 941 | 1,032 | 1,113 | 800 | 941 | 1,084 |
| heavy stub a=0.13, b=0.03 | 581 | 500 | 551 | 598 | 421 | 500 | 581 |
| design low a=0.2, b=0.1 | 355 | 266 | 320 | 376 | 200 | 266 | 355 |
| design high a=0.4, b=0.3 | 168 | 114 | 145 | 182 | 80 | 114 | 168 |

**Measured answer for the sweep grid** (every window within 10%, 0 and 6 helpers, seeds 1 to 3): typed stub: N=50, 200, 500 and "1,000" and "3,000" (= every open light) at all nine (K, cadence) pairs, with the worst lockstep result 7.5% (K8/c4, min 120, 6 helpers). Heavy stub: N=50 and 200 at all pairs; N=500 at all pairs; N=1,000 and all lights fail at 6 helpers (11.8 to 16.3%) but pass at 0 helpers (4.8 to 7.1%).
**At the design's own estimate (a 0.2 to 0.4 us, b 0.1 to 0.3 us) 500 lights x 4 links at cadence 8 cost 0.125 to 0.275 ms:** over U = 0.08 everywhere. The low estimate would fit the 10% of the 0 helper cells and of 6 helpers at min 60 and later (0.18 to 0.5); the high estimate only at 0 helpers, min 60 and later (0.4 to 0.5). With U fixed, the design's 500 lights and 2,000 links are reachable at cadence 8 only if LB-9 lands at or under the heavy coefficients; otherwise the curve gives p / c of 2 / 7 (low) or 4 / 20 (high).

## 8. Coefficients LB-9 must stay under, and the coarsening curve

**Per-light and per-link ceilings** (all in, per light, K=4, cadence 8: a + 0.5 b), for B_t = 0.08 ms: 0.32 us at 250 lights, 0.16 us at 500, 0.08 us at 1,000, 0.04 us at 2,000. Measured: typed 0.04 to 0.067, heavy 0.125 to 0.17. So 500 lights fits any code up to the heavy bracket; 1,000 fits only code near the typed stub; 2,000 lights (min 120 only) cost typed code 0.08 to 0.13 ms (7.5% measured) and heavy code 0.25 to 0.34 ms (13 to 16%), so heavy code needs the curve. A step-tier per-light budget of `a <= 0.12 us` and per link update `b <= 0.03 us` keeps 500 lights, K=4, cadence 8 under 0.08 ms. Idle: at most 0.02 ms (measured 0.00009).

**Curve (counts only, whole steps, no wall time).** Cost units (1 unit = 10 ns): W_L per light update, W_K per link update, U = 8,000 (0.08 ms), L = N x K, N and L the settled-light and link counts at that step (so the schedule is a pure function of sim state and the goldens stay valid).
1. **Cadence first:** `c` = the smallest whole number in 4 to 256 with `W_L x N + W_K x L / c <= U`, lights every step (`p` = 1).
2. **Then lights:** if no c fits, `p = ceil(W_L x N / (0.75 x U))` (each light updates every p-th step, staggered by index, rates scaled by p), then `c` = the smallest in 4 to 256 with `W_L x N / p + W_K x L / c <= U`; raise p by one while none fits.
Every cell the cap table of section 7 passes comes out at p = 1 with c at or under its column's cadence (checked at N_max for typed and heavy, K4/c8, K4/c32, K8/c32).

Table of p / c. Typed weights W_L = 7, W_K = 1.5 (the in-situ 0.07 and 0.015 us of section 7); heavy W_L = 13, W_K = 3; design low (20, 10); design high (40, 30). LB-9 must refit its own weights.

| N | 100 | 200 | 500 | 1,000 | 2,000 |
|---|---|---|---|---|---|
| typed K=4 | 1 / 4 | 1 / 4 | 1 / 4 | 1 / 6 | 3 / 4 |
| typed K=8 | 1 / 4 | 1 / 4 | 1 / 4 | 1 / 12 | 3 / 8 |
| heavy K=4 | 1 / 4 | 1 / 4 | 1 / 4 | 3 / 4 | 5 / 9 |
| heavy K=8 | 1 / 4 | 1 / 4 | 1 / 8 | 3 / 7 | 5 / 18 |
| design low K=4 | 1 / 4 | 1 / 4 | 2 / 7 | 4 / 14 | 7 / 35 |
| design high K=4 | 1 / 4 | 2 / 6 | 4 / 20 | 7 / 53 | 14 / 105 |


**Validation** (typed stub, seed 1, 54 points with p 1 to 3, cadence 4 to 8, K 4 and 8, 0 and 6 helpers; larger p and cadence above 32 are extrapolated, only linear scaling of b x K / c was checked at c 4 to 32): measured / (0.045 N / p + 0.011 L / c) has median 0.94, p90 2.1; the seven points above 1.3 are the slow chunks of section 2 (the first point at min 30, and the 1,000 and 1,800 light points at min 120, identical at 0 and 6 helpers). The model is the right shape; p 2 to 3 cuts the cost about in proportion. The stub is not the heavy bracket: LB-9 must refit W_L and W_K on its own code with `tune`/lockstep and put them in `GAME_SIM`.

## 9. What LB-9 must respect

- **Counts only:** `p` and `c` come from settled-light and link counts (and sim steps), never from timers. A step's civ work must be a function of sim state, not of how long the last step took.
- **Typed columns and cached host indices** (validate `bodies.id[idx] === id`, fall back to `indexOf`); no per-step `Map` lookups, `pow`, or allocation per light; a dead host is removed by an event, not discovered by a miss every step.
- **Stagger trade** (link e on step = e mod c); a burst of all links on one step is 1.5x the worst step.
- **Fine tier:** at most `floor(300 / us per tick)` ticks per step (section 6); do not run a 1e4-tick burst in one step (hitch +10 ms at 2 us, +40 ms at 5 us).
- **Idle:** an empty civ feature must stay under 0.02 ms (the stub body measured 0.00005 to 0.00009 ms; scheduler dispatch is one loop pass and was not timed apart; lockstep idle sits at -0.9 to +0.9%, inside noise).
- **Frame:** sparse column fill below 500 settled lights, dense slot table above; never `Map` in `fillFrame`. Save: add about 1.2 ms per 1,000 records to snapshot and to clone, +0.27 KB each.
- **Budget:** all civ work at most 0.12 ms per step in every cell (10% of the strictest cell, 6 helpers at min 30): lights + trade 0.08 (one constant, never keyed to helpers or window), fine + events 0.02 averaged, frame columns 0.02. Frame columns are a per-frame cost: at 1x there are 2 frames per step and 28 to 31 ms of slack, so it is free; at step-bound speeds (64x) there are at most 0.3 frames per step (60 per s over 200 steps per s), so 0.056 ms dense x 0.3 = 0.017 ms per step. A 10% step cost is 10% of speed at 64x. Both ms-per-step units cover 1x and 64x.
- Re-run `lock.ts` with LB-9's real code (HEAVY switch shows how) before raising any cap; this probe's stub is the cheap end and its coefficients are not LB-9's.

## 10. Files

Scripts in `/Users/capynq/.claude/jobs/29385350/tmp/lb29/`: `gen.ts` (saves, `snap/`), `stub.ts`, `stubHeavy.ts`, `stubP.ts`, `sweep.ts`, `sweepH.ts`, `lock.ts`, `micro.ts`, `curve.ts`, `common.ts`; analysis `report.py`, `agg.py`, `fit.py`, `curve.py`. Raw: `out/sweep-s*-t*.jsonl`, `out/heavy-*.jsonl`, `out/lock-*.jsonl`, `out/lockw-*`, `out/lockh*-*.jsonl`, `out/lockr-s2-t0.jsonl`, `out/micro-s1.jsonl`, `out/curve-s1-t*.jsonl`, `out/curve-dbg-s1.jsonl` (branch counts), `out/old1/` (first, superseded seed 1 sweep).
