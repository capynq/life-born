---
id: LB-72
title: Late galaxy A tree cost: a looser opening angle (re-pin)
kind: task
status: backlog
priority: P2
size: M
area: [sim, perf]
depends: []
owner:
created: 2026-11-21
done:
---
## Why

After the LB-28 patches, late galaxy A (180 to 290 min) is about 1.26 to 1.28 times slower than classic, and about 70% of the remaining gap at threads 0 is the Barnes-Hut tree. A's denser cores cost 45% more interactions per body. Only a change to the opening angle can shrink this, and that changes results.

## Done when

- θ 1.5 (−14% interactions; median force error 0.32% → 0.50%, p99 2.1% → 4.1%) and θ 1.7 (−24 to −26%, about 2.2 times the median error) are compared on three seeds. The comparison covers the gates (field share, retention, central flips, fates) and the late speed, measured with lockstep pairs.
- The chosen value lands behind a switch, or joins the A default flip (LB-61), with the pins listed.

## Notes

- Source: tmp/perfA/perf-A.md sections 4 and 6 (LB-28, 2026-11-21). Leaf size 16 and 32 do not help.
