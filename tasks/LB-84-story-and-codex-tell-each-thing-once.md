---
id: LB-84
title: Story and Codex tell each thing once
kind: task
status: done
priority: P2
size: M
area: [story, codex, ui]
depends: []
owner:
created: 2026-11-22
done: 2026-11-22 2fce19c
---
## Why
Batch D of the 2026-11-22 swarm audit (docs/design/2026-11-22-swarm-audit.md). What the player sees today: A bookmarked star that dies leaves a dead row. Saved and late-era toasts are logged a second time as Story rows. First merger and first quasar each toast twice. Firsts shown only as toasts never reach the Story. A saved world thrown out of its system gets no word at all.

## Done when
- Bookmarks follow a star into its remnant. Each first fires once and lands in the Story. A saved body's change of fate (rogue, lost, engulfed, remnant) is a saved event with a toast and a row.
- Rule: One trigger per first; toasts are never logged twice; bookmarks follow the names remap.
- Every item in Notes is fixed, or dropped with a reason written here.

## Notes
Scope: page only.

Items (severity, recheck verdict, audit id):
- high, confirmed, L08-2: Bookmarked star that becomes a remnant leaves a dead bookmark
- high, confirmed, L08-4+L08-6+L08-19: Saved and late-era toasts are logged again as Story rows, with the wrong time
- medium, confirmed, L08-7+L08-13: First merger and first quasar each toast twice, from different triggers
- medium, confirmed, L08-8: Firsts announced as toasts never reach the Story or Timeline
- medium, confirmed, L08-18: Repeat merging keys on text only, so unrelated events merge
- medium, confirmed, L13-2: A saved world going rogue gets no toast and no Story row
- low, confirmed, L08-15: Log and Story badges count different rows
- low, confirmed, L08-16: A saved first shows the Saved icon, not the First icon
- low, confirmed, L11b-3: Two firsts toast in the same frame at first light
- low, confirmed, R-1: "The central black holes merge" appears twice in the Story

Refuted in the recheck, not bugs: L08-17 (Story nearly empty in default play, about 3 rows in 1200 game-s), L13-7 ("Click a star's name to make it yours" repeats on every arrival).
- Done in 2fce19c. Fixed: L08-2, L08-4+L08-6+L08-19, L08-7+L08-13, L08-18, L13-2, L08-15, L08-16, L11b-3. Partly: L08-8 (firstNova, firstTidal, first red giant reach Story/Timeline; white dwarf, pulsar, stellar black hole and star collision firsts need a multi-pin design, dropped for now; three view-dependent tutorial toasts dropped). R-1: not a duplicate (two real central mergers); rows now take the galaxy name. Verify: full 2,281 pass, 5 real fails in binary-page fixed by test-only update (first nova pinned); timing-only fails pass alone; build OK.
- Reopened by the 2026-11-22 evening review (tmp/review22, frozen f784890): L08-2 partly: a saved binary white dwarf is not followed into its remnant, and a saved star that becomes a black hole has its row renamed with no named row or toast (FX-S).
- Fix round 2026-11-23 (verify: full 2,308 / 3 skip / 1 text pin fixed and rerun; LONG 5/0; build OK; 0/2/6 hashes equal): a0861f5 L08-2: a saved star keeps its row and name and says how it ended (merged into X, exploded as a white dwarf supernova), with named toasts; 220b362 saved planets of an exploded star keep their names, rogues read as rogues.
