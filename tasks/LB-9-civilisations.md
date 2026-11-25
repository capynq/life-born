---
id: LB-9
title: Civilisations: globe growth, turning points, trade and endings
kind: task
status: next
priority: P1
size: XL
area: [civs, economy, ui, sim]
depends: [LB-7, LB-29, LB-5]
owner:
created: 2026-11-21
done:
---
## Why

Civilisations are the next layer after life. The owner decided they are mostly peaceful, the leader holds most of the galaxy, and the first civilisation appears about 30 to 45 minutes in at 1x speed, zoomed out.

## Done when

- The first civilisation appears about 30 to 45 minutes in at 1x speed, zoomed out, on three seeds.
- Settlements grow into city lights that can cover the globe, visible in the close-up.
- There are 3 to 6 turning points per civilisation. A saved civilisation slows to years per second and asks; others decide for themselves.
- Colonies favour rich systems (rings, asteroid belts, icy moons, the star). Mining, storage and trade links exist, and shortages can cause conflict.
- Territory is tinted on the galaxy map, and endings are self-made, cosmic, by another civilisation, or fading out. A dead civilisation becomes a story entry with no fail screen.

## Notes

- Sources: [colonies](../docs/design/2026-11-21-colonies.md), [game design](../docs/design/2026-11-21-game-design.md), plan page v2 "Civilisations".
- Needs the probe in LB-29 first. Clock: LB-5.
- 2026-11-22 swarm audit: L10-6 in LB-88; L12-civ-10, L12-civ-8, L12-civ-7 in LB-91.
- 2026-11-22 decision: colony ships at about 0.01 c (one hop 160 to 370 kyr between lights 480 to 1,120 pc apart; a galaxy crossing 13 to 31 Myr). See docs/decisions.md and the colony table in docs/design/2026-11-22-swarm-audit.md.
- 2026-11-23 owner: a colony is a neighbouring light the civilisation settles; a territory tint spreads light to light on the galaxy map at the 0.1 Myr/s rung, and the home globe fills with settlements (docs/decisions.md).
- 2026-11-24: budgets and the coarsening curve from LB-29 (docs/design/2026-11-24-trade-scope.md section 9); the clock from LB-5 (docs/design/2026-11-24-civ-clock.md); life from LB-7 (minds at about 0.1 to 0.15 per long-lived world, so many civilisations: size the caps).
- 2026-11-24 from the life replay: plan for 5 to 9 new civilisations per 10 game-min after 60 min and 7 to 15 alive at 60 min; fine ticks at 2 us or less, or a count-keyed queue. LB-9's design must settle whether the 20,000-year fine window is per civilisation or per turning point. Do not size anything on the 90-min figures (they read high).
- 2026-11-25 from the capture pack and readers (tmp/capture/readers): after First minds (about 35 game-min on seed 1) the screen goes quiet; no toasts from about 37 to 55 min and the map reads static from about 45 min. That window is what civilisations must fill: the design must say what the player sees and hears from the first minds onward (no new toasts for their own sake; civ events carry the late game).
- 2026-11-25 design: [civilisations](../docs/design/2026-11-25-civilisations.md). One civ per minds world; four home stages, then waves of colonies at 0.01 c with long pauses (a pulse per civ about every 45 s at cosmic speed), so the 37 to 55 min window is filled by the population, waves, contact and four firsts. Up to six turning points (filter, leap, contact, crisis, shortage, dusk); a saved civ asks and the paced worker stops at the year the ask opens. The fine band is year-resolved keys with no per-year ticks (the window is per turning point, costed per key). State in feature state `civs` (typed light columns, key heap), no body writes, RULES_VERSION 12, back-fill at the load year. Budget on the LB-29 count curve. Advisor table A1 to A32; six owner questions; patches C1 pure, C2 calibrate, C3 sim, C3b speed, C4 map and pace, C5 cards and asks, C6 globe, C7 later.
- 2026-11-25 owner answers on the design (docs/decisions.md 2026-11-25): stage behaviour patterns replace the wave rule; the player picks years per second (LB-118), no focus-driven rungs; asks to saved worlds only; under-ice civs leave after a slower leap. The design doc gets one revision pass with these and the rev-civ review.
- 2026-11-25 design revision 2 ([civilisations](../docs/design/2026-11-25-civilisations.md), with the owner answers and the rev-civ review): four slow variables per civ (cohesion, prosperity, reach, tension) drive one stage pattern at a time (home: famine, plague, war, uprising, golden age, stagnation, boom then collapse; stars: expansion boom, overreach and retreat, breakaway, civil war, long stagnation, trade boom then shortage, dark age and recovery, golden age); star patterns of 20 Myr to 1 Gyr carry 37 to 55 min at the default rate; breakaways are new civs, bounded by 10 lights each and a civ-tier stride. A civ ends only at its third turning point or later (one owner question on two physics exceptions). Every turning point resolves at its deadline with the same draw, watched or not; the hold and the 1 yr/s ceiling need `setPace {scale, player}`. New patch C2m: a page-only map mock of the C2 replay at the default, 16x and 32x, shown to the owner before the sim build C3.
- 2026-11-25 C1 pure model landed (see git log). Synthetic census (2,000-light graph, 100 foundings): alive at 60 min 20 to 28 and at 90 min 54 to 67 (targets 8 to 14 and 25 to 45), first contact 39 to 46 min, a galaxy united never, star pattern changes about 1.3 per 10 s through 37 to 55 min; worst single step 0.21 to 0.58 ms (over the 0.3 ms rule; C3b). Builder fixes taken as obvious errors (review in C2): K size term as a target, inward P relaxes to 0.5, new tGap tension term. Next: C2 civTune on real light graphs, then C2m map mock for the owner.
- 2026-11-25 C2 round 1 landed, provisional (scripts/civTune). Pooled p50 at 100 salts x 3 seeds: contact 51.4, a galaxy united 55.3, first lost 50.5, alive 9 at 60 and 33 at 90, breakaways 13; all in band. Not met: the rhythm of civs with 2+ lights, 0.23 per 10 s (0.00 on seed 3), and seed 3 alone (contact 64, united 66). Open: the replay graph has about 25% fewer open lights than LB-29 counted; a third of minds homes have no same-galaxy light within reach 40. Round 2 checks both and picks from reach 40/60 x star pattern rates x1/x1.5.
- 2026-11-25 C2 done (10195b0, probes; 2f06492, lab=civmock). The owner approved the rhythm from the mock: build C3. Seed 3 misses the quiet floor (0.67 vs 0.75; its first civs are stranded). 1 map unit = 163 ly. Probe contacts are 11 to 15 per run but rarely the first contact. For C4: probe rings read like home rings; civ hues repeat (amber #0 and #8 on seed 1); captions are not filtered by view. For C3: a sim-against-replay check before any digest is pinned (the reference mark alone moves united by about 5 min). For C3b: the worst single step (launch bursts up to 14 ms at 250 civs in civ-cost, an artificial burst; 0.11 to 0.21 ms arrival steps in the replay).
- 2026-11-25 C3 landed (dcdf6d9): civs in the sim, RULES 12, minds fixture. Sim vs replay: medians in band; the sim settles more than the approved mock (seed 3 at 60 min 259 vs 7 to 75) because live positions let a home on a plunging orbit meet its galaxy core (frozen positions give 98; the rest is a leap draw keyed by year, the sim founding one step later). Speed +1.0% / +3.1% at 60 / 90 min. Browser smoke: civs at about 39 game-min at the top rate, no page errors. Open for C3b: the refresh every 300 steps costs 2 to 3 ms (identical cell-grid build; worst 3.3 to 4.8 ms), frame tables rebuild 0.12 to 0.44 ms most frames, coarsening (now from about 1,450 lights) is unexercised before 90 min.
- 2026-11-25 C3b landed (see git log): within +5% at every window, no pin moved. The refresh stays 1.5 to 2.4 ms every 300 steps; accepted (amortised about 0.008 ms per step, inside the worker's 8 ms slices; a staggered build would change results). Stage and pattern key clusters reach 2.3 ms in one step, left uncut. The coarse fixture (seed 3, 5,850 s) sits 333 steps before the cadence crossing; a re-pin can move the crossing, then remake it with make-save-fixture --seed 3 on the re-pinned tree. Sim rhythm (civTune gate): pattern band 0.47 / 0.36 / 0.36, quiet floor 0.97 / 0.92 / 0.61 on seeds 1 / 2 / 3. Light period p > 1 is unreached by 120 min. Next: C4 map, then C5 cards and asks.
- 2026-11-26 C4 landed (cb62c48): the civ map, page only; the mock lab removed. The owner keeps the faint level. Layer cost about 0.45 ms p50 in a crowded galaxy, at the 0.5 ms budget with thin headroom as lights grow. Pattern phase after a resume starts at phase 0 until the next civPattern event. Pattern lines live on the card (C5), not the map. Next: C5 cards and asks.
