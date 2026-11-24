---
id: LB-62
title: Galaxy B: galaxy records in the sim, with dwarfs and subhalos
kind: task
status: done
priority: P1
size: XL
area: [galaxies, sim]
depends: [LB-61]
owner:
created: 2026-11-21
done: 2026-11-24 25457fb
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
- 2026-11-24 owner: record count on the card; big = reached 80 stars by 30 min and still exists; names locked at first sight and linked to the record key.
- 2026-11-24 sim half landed (galaxyB, hash-neutral; design docs/design/2026-11-24-galaxy-records.md): galaxyRecords feature state (RULES_VERSION 9), owner rule src/features/halos/owner.ts (smallest wrapped d/r_t, reach 3), established 12 stars for 30 s, big at 80 (bigAt), lineage via successor/liveKeyOf, frame.galaxies rows, dev hook galaxyRecords(), scripts/galaxyRecords.ts. halos.facts now counts each body once with wrapped distances (card dark-halo and hole-share lines can change where halos overlap or straddle the edge). Probe on 875131f: big records at 30 min 7 / 5 / 6 on seeds 1 / 2 / 2649322170. Left for the LB-66 re-pin: unwrapped distances in census.ts (insideAnyHalo, capturePass, drainPass, encounterPass, groupStats r50) and smbhCentral.ts hostMassWithin. Next: page adoption (names locked at first sight and linked to the key, record count on the card, LB-101 renames and bookmarks by key).
- 2026-11-24 page adoption landed (adopt62): each tracker pass links a page galaxy to the record holding at least half its stellar members (the sim owner rule on the frame's halo rows); the first galaxy to link locks its name on the key; a merger survivor takes the kept key's name (even when the other outline is larger); renames key by the record; the card's star, dead-star and hole counts and the finder rank follow the record (outer halo, mass, planets, age, size class, sparkline, labels and the HUD count stay on the outline). For about a minute after a merger the absorbed outline still shows its own count. isBigRecord(row, 1800) in src/galaxies/recordLink.ts is the LB-7 helper. Galaxy bookmarks wait for LB-11 (tracker.keyOf, liveKeyOf ready). Trace: only the new galaxy-link step differs; base flake: galaxy-card labels sometimes include TEXT. Dwarfs and subhalos remain for a later step.
