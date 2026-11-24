---
id: LB-62
title: Galaxy B: galaxy records in the sim, with dwarfs and subhalos
kind: task
status: next
priority: P1
size: XL
area: [galaxies, sim]
depends: [LB-61]
owner:
created: 2026-11-21
done:
---
## Why

Galaxies are page-side today: identity, membership and names come from a friends-of-friends pass on the page and can depend on speed. Option B makes galaxies sim-side records, with dwarfs and subhalos, so identity, mergers and bookmarks are stable.

## Done when

- Galaxy records live in the sim (as the default, no switch), with dwarfs and subhalos, gated on three seeds (field share, retention, speed within the agreed budget).
- Galaxy bookmarks can use the sim record (unblocks LB-11).

## Notes

- Split out of LB-6 on 2026-11-21: with saves surviving updates (LB-4) each piece can land behind its own switch, off path bit-identical, and flip on its own.
- Source: [galaxy model v2](../docs/design/2026-11-21-galaxy-model-v2.md) option B.
- 2026-11-22 swarm audit: L12-civ-14 in LB-91.
- 2026-11-22: the "behind its own switch" plan above is superseded. No behaviour switches (owner, 2026-11-22, docs/decisions.md): it lands as the default; if it turns out bad, revert the commit.
- 2026-11-24 owner: minimal records first (stable key, members, star count, mergers, built on the halos); dwarfs and subhalos later as their own step.
- 2026-11-24 recheck: about half exists. Halo records (src/features/halos/model.ts:14-28) carry a sim-only uid that is stable except on merge (mergedFrom), starCount, stellarMass, centralHoleId; computed by the census, identical at any speed. Gaps: starCount uses an unwrapped Math.hypot (census.ts:435) in the periodic box; members are dark grains, no per-star owner, so nested halos double count; no established rule; halos need 40 grains, so small dwarfs have none; the frame ships at most 16 halos.
