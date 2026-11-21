---
id: LB-1
title: Codex: fix the first hand-back
kind: task
status: done
priority: P0
size: M
area: [ui, codex]
depends: []
owner:
created: 2026-11-21
done: 2026-11-21 45300fe
---
## Why

The first Codex build (HUD, bottom-left panel, icon tabs, dev log behind ?debug) was sent back. Toasts show behind an open Codex, Saved tiles are too big, only stars can be saved, Your stars is not merged, cards have no star portrait, Story shows "!!" text rows, the focus line repeats the crumb, and there is no new-entry dot.

## Done when

- Toasts never render under an open Codex.
- Saved tiles fit the HUD width, and remnants, planets and moons can be saved.
- Your stars is merged into Saved, and the star card shows a portrait.
- Story has no "!!" rows, the focus line no longer repeats the crumb, and a new-entry dot shows.
- A browser check covers the saved-body toast, and pins are re-pinned on purpose with the suite passing.

## Notes

- Source: plan page v2, Codex section; woolly plan, "Codex first hand-back".
- Decisions: [docs/decisions.md](../docs/decisions.md) 2026-11-21 (Codex, Screen).
- Landed as 8ec73b6 (calmer HUD, toasts and story), a20725e (the Codex panel) and 45300fe (saved bodies, portraits, polish). Leftovers: LB-55, LB-56, and the browser checks added to LB-52.
