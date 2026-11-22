---
id: LB-64
title: Planets form in real time, with a system history strip
kind: task
status: done
priority: P1
size: XL
area: [planets, sim, ui]
depends: []
owner:
created: 2026-11-21
done: 2026-11-22 0663ec2
---
## Why

The owner decided planets grow in real time from a disc, cheaply, with a visible system timeline, instead of appearing ready-made. Today planets are derived from hash32(seed, starId), and bookmarks store a star id plus a planet index.

## Done when

- A design, after a read-only probe, says how planets form over time, what the sim stores per system, how cheap it is, and how old saves and bookmarks keep their worlds.
- The star card shows a system history strip.

## Notes

- Split out of LB-6 on 2026-11-21: with saves surviving updates (LB-4) each piece can land behind its own switch, off path bit-identical, and flip on its own.
- Probe done (2026-11-21, tmp/planets-rt/probe.md). Every reader keys planets on the seeded slot index (bookmarks, names, feed, resume, close-up, habitable cache), so formation must keep the slot list and only change when each slot appears. 10 to 100 Myr is 3.6 to 36 game-s.
- Plan: first a page-only, hash-neutral slice behind a switch, where each slot gets a seeded formation time after the star's birth (giants first, rocky later) and the strip shows forming then present. Then a sim-side per-star formation record fed by the birth neighbourhood (dust mass and sigma, binary regime, rocky share; metallicity once LB-63 lands), which needs LB-67 first.
- Advisor (2026-11-21): do not build a page-only slice. The sim would still strip or release slots the page has not shown. Instead: one pure rule in src/systems (a slot is formed when f(seed, sysId, index) <= host age), "unformed" as a slot status beside "lost" at the lostCause/isLost choke point, one UniverseOptions switch (with it on, sim strip and release skip unformed slots; off is bit-identical), a history strip derived from formation time plus mask and cut, and no toasts. Disc inputs come later as a stored record with a rules bump. A read-only rule probe (age semantics, host changes, direct readers, old-save ages) runs first; the build waits for LB-68 (shared host.ts and habitability.ts).

- Rule probe (tmp/planets-rt/rule-probe.md):
  - bodies.age is game-s since the body was created, and it resets on every new body. The white-dwarf copy and the merger copy move a record to a body whose age has reset, so formed slots would read as unformed again. The rule therefore needs a birth time on the record: an optional bornAt field set at starBorn, which the spread copies carry. Missing means fully formed, so old saves need no migration. The field is a shape change, so it bumps RULES_VERSION (LB-67).
  - About 16 page readers index spec.planets directly with no lost check. Sim strip and release use isLost only.
  - The first star is born at about 34 game-s, so a 36 game-s rocky window leaves the earliest rocky slots unformed until about 70 game-s.
- Design: [real-time planets](../docs/design/2026-11-21-real-time-planets.md). It covers one pure rule (formsAt), record.bornAt behind ?planets=forming, a sysForming frame column so that only the sim evaluates the rule, slotStatus with a forming state, the card history line and a dim dust ring. There are four owner questions with defaults. It builds after LB-61.
- 2026-11-22: steps 1 and 2 landed behind ?planets=forming: a9a3f3b (sim: formsAt, bornAt, never-formed slots, the sysForming frame word) and dd68999 (page: slotStatus forming and never, visible slots in every drawing or counting reader, the dashed strip, the history line, the dust ring). Verify: full 2,117 pass / 5 skip / 0 fail; LONG 9/0; build OK. With the switch off, 15/15 hashes equal base at 0, 2 and 6 helpers.
- Left: the owner looks (seed 2, ?planets=forming, a young star at about 35-40 game-s), then the flip (a RULES_VERSION bump and re-pins). Follow-ups: the Story first "The first planets form"; a remnant's "Myr to go" uses frame.age, which resets on a white-dwarf or merger copy; hidden binary orbits of an already-formed slot still read as lost, as before.
- 2026-11-22 swarm audit: L12-civ-3 in LB-91.
- 2026-11-22: becomes the default with its switch deleted in LB-93; close this task with that commit.
- Default since 0663ec2 (LB-93): planets form in real time for every universe; the switch is gone.
