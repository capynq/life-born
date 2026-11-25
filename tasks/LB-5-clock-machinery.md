---
id: LB-5
title: Clock: world time inside a step, scale set by focus
kind: task
status: done
priority: P1
size: L
area: [clock, sim, ui]
depends: [LB-29]
owner:
created: 2026-11-21
done: 2026-11-25 707eeda
---
## Why

The owner decided the clock follows what is alive at the focus: about 1 Myr/s for galaxies, about 1 kyr/s for a galaxy with spreading civilisations, about 1 yr/s for a civilisation world in focus, and a slowdown to years at a saved civilisation turning point. Today the worker clamps speed to 0 to 64x, and one sim step is about 92,600 years.

## Done when

- An optional absolute world-year key on StampedCommand, sorted in applyDueCommands. SAVE_FORMAT stays 1.
- Autosave, the toast speed gate, the skip ETA and the galaxy "established" age (30 sim-s) work at world focus.
- Orbits and spin in the close-up run on a world clock for visuals; picks stay on epochTime.
- The HUD focus line says what one second means right now.
- A choice saved at years per second replays exactly (a resume test).

## Notes

- 2026-11-21 (advisor): moved after the physics batch and just before LB-9. Nothing can set a rate below cosmic until a civilisation exists, so the fixes cannot be tested live; the world-year key depends on a civ tick loop in the worker that has no design yet; orbits and spin freeze at 1 yr/s on either clock; and the "1 s = ..." HUD line already shipped (8ec73b6). Needs a civ-tick design first. Owner question: agree to the reorder (default: yes).

- Source: [clock probe](../docs/design/2026-11-21-clock-probe.md) and plan page v2, "The clock".
- Decision: [docs/decisions.md](../docs/decisions.md) 2026-11-21 (clock rule).
- 2026-11-22 swarm audit: L04-2 in LB-83; L12-civ-11, L12-civ-12 in LB-91.
- 2026-11-22 decision: colony ships at about 0.01 c; a galaxy with spreading civilisations runs at about 0.1 Myr/s (not 1 kyr/s), a system with a civilisation at about 1 kyr/s, a civilisation world at about 1 yr/s. Hops are scheduled on world-year timestamps.
- 2026-11-24 design: [civ clock](../docs/design/2026-11-24-civ-clock.md). An integer world-year is the master key; physics steps and civ ticks interleave as a pure function of it, so the rate and focus change only wall-clock pacing (a Region.step catch-up hook plus the worker's accumulator). Civ work is tiered by civ state (step, event, fine), never by focus. Patches P1 engine and P2 worker pacing can land before civilisations with a test-only probe feature and no re-pin; P3 page after P2; LB-9 brings the civ model. Four owner questions (turning-point deadline, spin and orbits at slow rungs, who may slow the clock, binding caps).
- 2026-11-24 owner: turning-point deadline then the civ decides; true orbits with a gentle decorative spin; only held focus and an open ask slow the clock; when caps bind, updates get coarser (by sim counts, never wall time), not "wait for a slot".
- 2026-11-24 P1 engine (7ed40e9) and P2 worker pacing (c92a193) landed, no re-pin. Deviations: the civ loop anchors at Region.startEpoch (first year Y(1)); CivLoop.keyed(type) tells SimHost which commands to key by year; runTo has no time budget (LB-9's loop slices). Left: P3 page (PaceControl, rung dev param, HUD line, SpeedLag, visual clock) and P4 stepless frames.
- 2026-11-25 P3 page landed (707eeda): PaceControl, rung= dev param and __lifeborn.setRung/paceInfo, the focus line at every rung (cosmic 2.8 MILLION YEARS at 1x, galaxy 100 THOUSAND, system 1 THOUSAND, world 1 YEAR; 3 MONTHS at 0.25x), SpeedLag only when a step is due, FrameClock sparse path, VisualClock (ctx.systemTime; picks read it, equal to epochTime at cosmic), decorative spin on the focus world at about 1 turn a minute, the fate ETA at slow rungs, first-run galaxy backdating. Trace: cosmic identical to base; --rung world stable but for the galaxy-forms/other timing flip also seen on base under load. Open picks (builder): below cosmic the time scale replaces a selection's fact; spin TAU/60; lag not judged with no step due. Only the focus planet or moon turns. P4 stepless frames not done: measured fillFrame plus events 0.21 ms per frame at 3,429 bodies (about 1 to 2% of a worker core), revisit only if LB-9 shows the worker busy at the world rung. LB-5 done; the focus-to-rung resolver and asks belong to LB-9.
- 2026-11-25 owner: the player picks years per second in the bottom panel (LB-118); the focus-driven PaceControl slowdown built in P3 is superseded and goes in LB-118.
