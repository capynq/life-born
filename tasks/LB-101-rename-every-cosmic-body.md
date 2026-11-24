---
id: LB-101
title: Rename every cosmic body
kind: task
status: doing
priority: P1
size: M
area: [ui, names]
depends: []
owner: fix24d builder (Sonnet)
created: 2026-11-24
done:
---
## Why
Owner, 2026-11-24: "We should be able to rename every cosmic body". Today only stars can be renamed.

## Done when
- Planets, moons, rogue planets, white dwarfs, neutron stars and pulsars, black holes and galaxies can be renamed from their card, the same way as a star.
- The name shows everywhere the body's name shows (card, labels, breadcrumb, Saved rows, Story, toasts, tour caption, finder).
- A name follows the body through its changes where the body keeps its identity (a star that becomes a white dwarf keeps a name the player gave it, as today), and survives save, resume and a universe file.
- Old saves load unchanged.

## Notes
- Galaxy identity is page-side (uid is a page counter; the default name comes from identityOf(worldSeed, anchorId)); key a galaxy name by what survives a reload.
