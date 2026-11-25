---
id: LB-72
title: Late galaxy A tree cost: a looser opening angle (re-pin)
kind: task
status: done
priority: P2
size: M
area: [sim, perf]
depends: []
owner:
created: 2026-11-21
done: 2026-11-25 bf199af
---
## Why

After the LB-28 patches, late galaxy A (180 to 290 min) is about 1.26 to 1.28 times slower than classic, and about 70% of the remaining gap at threads 0 is the Barnes-Hut tree. A's denser cores cost 45% more interactions per body. Only a change to the opening angle can shrink this, and that changes results.

## Done when

- θ 1.5 (−14% interactions; median force error 0.32% → 0.50%, p99 2.1% → 4.1%) and θ 1.7 (−24 to −26%, about 2.2 times the median error) are compared on three seeds. The comparison covers the gates (field share, retention, central flips, fates) and the late speed, measured with lockstep pairs.
- The chosen value lands behind a switch, or joins the A default flip (LB-61), with the pins listed.

## Notes

- Source: tmp/perfA/perf-A.md sections 4 and 6 (LB-28, 2026-11-21). Leaf size 16 and 32 do not help.
- 2026-11-25 landed (bf199af): theta 1.4 (advisor pick over 1.5, which crossed 1% rms force error in crowded 120-min cores): rms 0.46 to 0.85% to 120 game-min, strong-force p99 3.3 to 4.4%; kind-softening bound 0.01 -> 0.015 (median relative tree error 1.13% in the synthetic mixed scene at 1.4). Fresh-only dirty evaluation: only newly added bodies are evaluated (dropping it would leave new bodies half a kick with zero acceleration); 0 vs 6 helpers equal over 3,000 steps with 144 fresh-only evaluations. Wrapped halo distances in census, smbhCentral, absorb, friction and the field diagnostic. Re-pins: DEFAULT_GOLDEN cd7231e9eb152efd -> 056cb8eeaef466da, seed 1 at 3,000 steps 52360423fc3007b7 -> 426d430c2685b908, LONG 15ef5c911ea80a25 -> cc4b03a51a75a4a9 and 366c38731d72513f -> 5cff55f355f27477, galaxy-a-resume 0d70576126239e3d -> c80c858cdc4c4a30; RULES_VERSION stays 10.
