# Galaxy records in the sim (LB-62, minimal B)

> Design note, 2026-11-24, galaxyB. Base: HEAD 875131f (applies cleanly on 60b0271). Patches: `galaxyB-sim.patch` (code and tests) and `galaxyB-claude-md.patch` (three CLAUDE.md lines, kept apart for the owner). Probe and readout data in `probe/`, cost run in `cost/`.
> Scope: the owner's minimal B — a sim record per galaxy built on the halos (stable key, members, star count, mergers), enough for minds odds, bookmarks and names. Dwarfs and subhalos are a later step.

## 1. The record

One record per halo, in feature state `galaxyRecords` (`src/features/galaxyRecords`), updated by one system (`galaxyRecords.census`, `pre`, order -8, every 2 game-s, right after `halos.census` and `halos.facts`).

| field | meaning |
|---|---|
| `key` | the halo uid (sim-side, saved, never reused) |
| `stars` | owned live stars (`Kind.Star`) |
| `remnants`, `holes` | owned white dwarfs plus neutron stars; owned black holes |
| `stellarMass` | mass of owned stars and remnants (holes excluded, like the halo facts) |
| `peakStars` | the most stars the record has held |
| `members` | owned stellar body ids (stars, remnants, holes), ascending |
| `since` | epoch s when the current run of >= 12 stars began, -1 below |
| `establishedAt`, `bigAt` | epoch s when established / first big (sticky), -1 before |
| `mergedFrom` | `{key, time, stars, peakStars}` of each record that merged into this one |

State: `{ records, successor }`. `successor[lostKey] = keptKey` for every halo merger (`-1` if a halo vanished without one, which no code path does today). `liveKeyOf(state, key)` follows it to a live key. Constants live in `GALAXY_RECORDS` (`src/config.ts`): `reach 3, minStars 12, holdSeconds 30, bigStars 80, rateHz 0.5`.

## 2. The owner rule: one galaxy per stellar body

A stellar body (star, white dwarf, neutron star, black hole) belongs to the halo it sits deepest in, measured in that halo's own size: the smallest `q = d / r_t`, with `d` the **wrapped** distance to the halo anchor, provided `q < reach` (3). Ties go to the older halo (records are in uid order, only a strictly smaller q wins). One pure function serves both users: `ownerAt` / `ownersOf` in `src/features/halos/owner.ts`.

- **Nested halos.** A satellite halo inside a host owns the stars near its own centre: around it, the region where `d_sat / r_t,sat < d_host / r_t,host` is a circle smaller than its r_t when it sits inside the host. That is a crude tidal cut, with no memory. Stars of the host passing through it switch to it while inside; there is no hysteresis.
- **Overlap.** Two equal halos split at the bisector; a bigger halo claims more of the overlap.
- **Why distance only.** Adding a bound test (`E < 0` in the analytic halo, peculiar velocities) did not change the big count at 3 r_t at any mark on any seed (probe). Distance only also lets the page reproduce the rule exactly from the halo rows it already gets (x, y, r_t), with no per-body column.
- **Why 3 r_t.** r_t holds only 58-81% of the stars of the page's big galaxies (the page binds members out to 4× its friends-of-friends core). At 3 r_t the record holds 74-102% of the page's star count (median 87%, 53 galaxy-marks), and 96-100% of the record's members sit in that page galaxy (purity), except 73% and 85% in two cases at 40 min where one record also holds a smaller page galaxy that the page keeps apart. This is the `R_out ≈ 3-4 r_t` membership radius of the galaxy-model-v2 review, used for membership only, not for any force.

**The halo facts use the same rule at reach 1.** `halos.facts` (moved from `census.ts` to `facts.ts`) now counts each body once and wraps distances, which closes two gaps of the recheck (`census.ts:435` unwrapped `Math.hypot`; overlapping halos double counting). The halo's `starCount` still counts stars, white dwarfs and neutron stars, as before; live stars and the established rule live on the galaxy record. The other two gaps: the 40-grain promotion floor waits for the dwarf step, and the frame's 16-halo limit loses nothing, because promotion already caps the halos at `maxHalos` 16. Its `starCount`, `stellarMass` and `gasMass` are read only by the frame (`halos` column 6, which the galaxy card divides into its dark-halo and central-hole lines) and by nobody in the sim, so this is the one page-visible change in the patch, and only where halos overlap or straddle the seam.

## 3. The key and merger lineage

- The key is the halo uid: assigned at promotion in sim order, saved, independent of speed, threads and the page.
- On a halo merger the heavier halo keeps its uid (existing `mergeInto`). The records follow the `halosMerged` event synchronously, inside the halo census: the survivor appends `{key, time, stars, peakStars}` of the lost record, `successor[lost] = kept`, and the lost record ends. Chains within one census (A into B, then B into C) resolve because each event is applied in order.
- A record created for a halo that already has `mergedFrom` entries (a save made before records) seeds `successor` from them, so old keys still resolve; the record's own `mergedFrom` starts empty because those merges were never seen with star counts.
- Later dwarf records without a halo can draw keys from the same counter (`halos.nextUid`) so keys never collide.

## 4. What "big" counts, and the established rule

- **Big counts live stars only** (`Kind.Star`), the "N STARS" line of the galaxy card; remnants and holes are kept separately. The page's GIANT size class counts all stellar members (> 80), 1-13% more than its stars (median 5%).
- **Established:** a record that has held >= 12 stars (the page's `MERGE_MIN_MEMBERS`) on every pass for 30 game-s (the page's `MERGE_MIN_AGE_S`). Sticky. A run of stars already present when a record is first created counts from its halo's `bornAt`, so a save from before this patch settles its galaxies on its first pass.
- **Big:** an established record with `stars >= 80`. `bigAt` (first time) and `peakStars` are sticky; `stars` is live.
- On seed 1 the live big count is 0, 2, 7 and 5 at 10, 20, 30 and 40 min (`bun scripts/galaxyRecords.ts`), so the 30-min mark sits on the steep rise and before most mergers. See question Q2 for what LB-7 should read.

## 5. Probe on HEAD: is "one big galaxy in two" measurable?

Headless, bun, threads 0, fresh bang. The "page" columns are the page tracker (`GalaxyTracker`) fed with frames in bun at a 2 game-s cadence (the 1× page) and, separately, at a 16 game-s cadence (what the page does above about 8×). Records are computed on HEAD from halo records and bodies with the owner rule above, for several reaches; "q<3" is what the patch builds (its readout reproduces the probe's q<3 star counts exactly on seed 1 at all four marks). "Big" = 80+ live stars.

| seed | min | halos | page galaxies (2 s) | page big, 2 s / 16 s | record big, 1 r_t | 2 r_t | 3 r_t (built) | HEAD halo starCount >= 80 | record / page stars (big page) | page members in its record | record members in its page galaxy |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 10 | 11 | 10 | 0 / 0 | 0 | 0 | 0 | 0 | - | - | - |
| 1 | 20 | 11 | 10 | 5 / 2 | 0 | 1 | 2 | 0 | 0.82-0.96 | 0.81-0.94 | 0.98-1.00 |
| 1 | 30 | 9 | 8 | 8 / 8 | 6 | 7 | 7 | 7 | 0.82-0.94 | 0.79-0.93 | 0.98-1.00 |
| 1 | 40 | 6 | 6 | 5 / 5 | 5 | 5 | 5 | 5 | 0.83-1.02 | 0.76-0.92 | 0.73-1.00 |
| 2 | 10 | 15 | 11 | 1 / 1 | 0 | 0 | 0 | 0 | 0.83-0.83 | 0.84-0.84 | 1.00-1.00 |
| 2 | 20 | 11 | 11 | 4 / 5 | 2 | 2 | 3 | 2 | 0.83-0.94 | 0.83-0.94 | 0.99-1.00 |
| 2 | 30 | 8 | 8 | 6 / 6 | 3 | 4 | 5 | 4 | 0.86-0.93 | 0.86-0.93 | 0.98-1.00 |
| 2 | 40 | 7 | 7 | 6 / 6 | 4 | 4 | 4 | 4 | 0.81-0.94 | 0.80-0.93 | 0.99-1.00 |
| 2649322170 | 10 | 13 | 13 | 0 / 0 | 0 | 0 | 0 | 0 | - | - | - |
| 2649322170 | 20 | 10 | 11 | 6 / 4 | 1 | 3 | 4 | 1 | 0.74-0.95 | 0.73-0.90 | 0.96-1.00 |
| 2649322170 | 30 | 8 | 8 | 6 / 6 | 6 | 6 | 6 | 6 | 0.78-0.89 | 0.77-0.88 | 0.99-1.00 |
| 2649322170 | 40 | 7 | 8 | 6 / 6 | 6 | 6 | 6 | 6 | 0.79-0.98 | 0.68-0.91 | 0.85-1.00 |

What it says:
- **Measurable.** On HEAD 875131f, at 30 min the records hold 7, 5 and 6 big galaxies on the three seeds (page: 8, 6, 6), so "minds in one big galaxy in two" means about three galaxies per seed, judged on a speed-independent count. Every result-changing batch (LB-85, LB-65, LB-66) moves these numbers; `scripts/galaxyRecords.ts` re-measures them.
- **One to one for big galaxies.** At 3 r_t no record is the best match of two big page galaxies at any mark; each big page galaxy's record holds 68-94% of its members. At 10-40 min every page galaxy has a majority inside one record, except one on seed 2649322170 at 20 and 30 min; three times (seed 1 at 40 min, seed 2649322170 at 20 and 40 min) one record holds the majority of two page galaxies, a big one and a smaller neighbour.
- **The page count is speed-dependent; the record is not.** At 20 min the page tracker finds 5 / 4 / 6 big galaxies at the 1× cadence but 2 / 5 / 4 at the 16 s cadence.
- **Undercount.** The record's star count is 0.74-1.02 of the page's for the same galaxy (median 0.87). Some galaxies the card shows at 80-95 stars are not big for the record (seed 2 at 40 min: page 6, records 4). See Q1.
- **HEAD's halo `starCount` is not the measure.** Within r_t, unwrapped, remnants included and double counted, it gives 7 / 4 / 6 at 30 min but 0 / 2 / 1 at 20 min.

## 6. How the page should take identity from it (second patch, not built)

Two findings shape it (probe `names.ts`, `early.ts`):
- Today almost no page galaxy is halo-named: at 10-40 min 0-1 per seed carry `identityOf(seed, haloKey(uid))`; the rest are named from their anchor (central hole or lowest member id).
- The first wave is seen and announced before its halo exists: of 11 / 13 / 13 galaxies announced in the first 15 min (seeds 1, 2, 2649322170, first halos at 150-170 s), only 3 / 6 / 4 had a record holding their majority when announced, and 1 / 2 / 0 when first seen.

So key-derived names would rename nearly every galaxy once, a minute or two after it is announced. The plan is provisional-then-adopt:
1. **Matching.** Each tracker run, the page computes the owner of each stellar body from the halo rows with the same `ownerAt` (reach 3) and gives each page galaxy the record key holding >= 50% of its stellar members (none otherwise). It differs from the sim's members only at the edges (float32 rows, and the page's frame is not the sim's 2 s pass), which can hardly move a majority. No new frame column.
2. **Names.** A key->name store in the tracker state (page save). When a page galaxy first maps to a key with no stored name, the key takes the galaxy's current name (lock). A page galaxy that maps to a key with a stored name shows that name, so re-detections, splits and reloads keep it at any speed. Record-less galaxies keep today's anchor names. Names for galaxies announced after their halo are the locked first-sight name too, so the look does not change.
3. **Renames (LB-101).** `rename(uid, name)` writes the key's entry when the galaxy has one (and `autoNames` keeps the key's previous name); aliases stay as today. A lost key's name stays in the store for "merged into X".
4. **Bookmarks (LB-11).** Save `{kind: 'galaxy', key}` and resolve with `liveKeyOf`. The page needs the successor map: ship it as a small second table (`[lost, kept]` pairs, under 50 in a run) or keep a page map from the `halosMerged` feed records; the table is simpler after a load.
5. **Tracker.** Keeps its geometry (members, outline, centroid, morphology, label placement) and its own uids, toasts and heirs, so the look is unchanged. Optional later: "merged" story rows from the sim lineage, which is exact and speed-independent.
6. **Old saves.** The first adoption pass locks each saved page galaxy's name onto its key. Galaxies the page saved but that have no record keep their saved names as today.
7. **Cost on the page:** N stellar bodies × at most 16 halos per tracker run (2 s wall), well under 1 ms.

## 7. Save shape

- New feature-state key `galaxyRecords` (`{records, successor}`), so `RULES_VERSION` 8 -> 9 with `migrations[8]` a no-op. An older save restores tolerantly, keeps the fresh empty state and backfills on its first pass, 2 game-s after load: one record per halo, keyed by its uid, `since` from the halo birth, `successor` from halo `mergedFrom`. Tested on both fixtures (save-0d09c47: 15 halos, no mergers yet; save-f4c5694: none), on a current save with the key removed (same keys, stars and members as the straight run) and, for the lineage seeding, on a bare region.
- `tests/save-components.test.ts` now also pins the construction-time feature-state keys, so the next added key fails loudly; `RULES_VERSION` pin 8 -> 9; `tests/save-startup.test.ts` rules-7 upgrade steps `[7]` -> `[7, 8]`; `tests/worker.test.ts` frame buffers 29 -> 30 (the new `galaxies` table, twice in the file).
- `HaloRecord` keeps its shape; its `starCount`/`stellarMass`/`gasMass` change meaning slightly (owned within r_t) and refresh on the first facts pass.
- Size: members are at most every stellar body once (about 2,500 ids at 2 h), tens of kB uncompressed.
- **Collision:** LB-85 (in flight) and LB-66 (cap 6,000, with its re-pin) may also bump the rules. This patch moves no golden, so landing order does not matter for hashes; only `RULES_VERSION`, `migrations[8]`, the `[7, 8]` steps pin and the `FEATURE_STATE` pin need merging, and whichever lands second takes the next number.

## 8. Frame and readouts

- `frame.galaxies`: one row of 8 float32 per record (key, stars, remnants, holes, stellarMass, peakStars, establishedAt, bigAt), at most 16 rows; decode with `galaxyRowsOf`. No members and no positions: the halo rows carry the anchor and r_t.
- Dev hook `window.__lifeborn.galaxyRecords()` (typechecked; not run in a browser).
- Headless: `SEEDS=1,2 DURATION=2400 EVERY=600 THREADS=0 bun scripts/galaxyRecords.ts` prints, per mark, records, established, big, a digest and one line per established record with its lineage.

## 9. Hash-neutral

The records and the halo facts write only their own feature state; no sim system reads `starCount`, `stellarMass` or `gasMass` (grep over `src/features`, `src/worker`, `src/sim`, `src/engine`), and no RNG is drawn. Evidence: `DEFAULT_GOLDEN` (`cd7231e9eb152efd`), the seed-1 pin, both `LONG_GOLDEN` pins, `galaxy-a-resume` (body hash and a digest of all feature state, records included), `determinism`, `names-events-golden` and `resume-exact` all pass unchanged; the lockstep cost run below compares body hashes of HEAD, the patch and a HEAD twin every 900 steps to 72,000; and the readout reproduces the HEAD probe's 3 r_t star counts exactly. No golden moved; `SIM_FINGERPRINT` stays.

## 10. Cost

Lockstep in one bun process (`cost/lockM.ts`, the speed24 harness): HEAD, the patch and a HEAD twin, fresh bang, seed 1, 0 helpers, one step each in rotating order, 0-40 game-min, load 6-7. Body hashes equal in all three arms at all 81 checks (every 900 steps; step 36,000 is the LONG pin `bc444a60bb8208bc`, step 72,000 `bc98abbe97ab356a`).

| window | HEAD ms/step | patch / HEAD | twin / HEAD | `galaxyRecords.census` ms/step | `halos.facts` ms/step, patch (HEAD) | stars |
|---|---|---|---|---|---|---|
| 0-10 min | 1.970 | 0.995 | 1.003 | 0.0013 | 0.0015 (0.0105) | 308 |
| 10-20 min | 1.628 | 0.996 | 1.005 | 0.0022 | 0.0021 (0.0137) | 681 |
| 20-30 min | 2.176 | 0.996 | 1.003 | 0.0027 | 0.0027 (0.0153) | 910 |
| 30-40 min | 2.806 | 0.999 | 1.003 | 0.0037 | 0.0028 (0.0144) | 1,297 |

The records cost 0.0013-0.0037 ms a step (0.07-0.13%). The halo facts got about 5-7 times cheaper (one pass over stars and gas with squared distances, instead of a `Math.hypot` over every body per halo), which more than pays for them: the patch is at or under HEAD in every window, inside the twin's noise. The cost grows with stellar bodies × halos (at most 16), so it stays small at the 6,000 cap. Frame cost: 16 rows × 8 floats.

## 11. Limits

- Records exist only where halos do. All big page galaxies have one today, but small galaxies without a halo (and every galaxy before about 150-170 s) have none until the dwarf step.
- No hysteresis: a star at equal q between two halos, or at q ≈ 3, can change owner at each 2 s pass; counts jitter by a few at the edge. `bigAt` and `peakStars` are sticky, so "has been big" does not flicker.
- Distance only: unbound stars passing within 3 r_t count. The bound variant gave the same big counts.
- Times are epoch seconds at the pass that saw them (2 s granularity), except merges, which are exact.
- Not fixed here, because the sim reads them and fixing them moves goldens (a candidate for the LB-66 re-pin batch): unwrapped distances in `census.ts` `insideAnyHalo`, `capturePass`, `drainPass`, `encounterPass`, `groupStats` (r50), and in `smbhCentral.ts` `hostMassWithin` (host mass for the central hole). The cosmos seam sits in the emptiest strip, so these rarely bite.

## 12. Questions for the owner

- **Q1 Reach and the card.** Keep 3 r_t (the record reads about 0.87 of the card's star count), widen to 4 r_t, or have the galaxy card show the record's count once the page adopts it, so "80 stars" is one number? Recommended: 3 r_t now, and the card shows the record's count in the page patch.
- **Q2 What LB-7 reads as big.** (a) `stars >= 80` at exactly 30:00 (seed 1: 7); (b) reached 80 stars by 30 min (`bigAt <= 1800`), tallied on the live keys when minds are counted, so a big galaxy that merges later counts once, through its survivor, with its worlds and minds (seed 1: 7 at 30 min, which fold into 4 survivors by 40 min); (c) `peakStars >= 80` at any time. Recommended (b): it does not flicker and it follows mergers. The readout prints the live count (a) and each record's `bigAt`.
- **Q3 Names.** Lock-at-first-sight (no visible renames; which name an early galaxy gets can still depend on the tracker's cadence) or pure key names (fully stable; one rename per early galaxy when its halo appears) or no label until the record is established (later labels). Recommended: lock-at-first-sight.
- **Q4 Hysteresis.** Add a hold band (keep the previous owner while q < 1.2 × reach) only if edge flicker shows in the UI.
