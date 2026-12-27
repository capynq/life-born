# Force

The core every tool and weapon stands on. A `Blow` (`force.ts`) is one of the forces (heat, cut, push, pull, water, grow, shock, ward) at a cell, with a way, a reach, a strength and who it is by. A thing answers a force; it never knows which piece of gear sent it. No mode: a press uses gear only where the thing pressed answers.

## An answerer

A class in a file of its own, beside what it speaks for, added with `hands.answerers.add` (examples: `hands/weld/torch.ts`, `hands/things/pushed.ts`, `village/meet/answers.ts`).

- `aim(force, x, y, reach)`: the `Target` under a place of the picture, or null; `reach` is of the piece that asks. `off` says how near; the nearest of all wins (a piece that `spares` passes the living by). Asked on a press and on `F` only; a glint before the press must ask at most every few frames.
- `Target`: `at`; `stand` and `near(from)` (where he walks to first); `hit(blow, dt)`, each step while the button or key is down; `over()` ends it; `begin(blow)` once; `atOnce` if a press on it has always meant this; `seen()` where it is in the picture if it is not on the ground; `goes(blow)` where a blow would send it.
- `ahead(force, from)`: what `F` turns the force on from there, wherever it is seen. Only while the pointer does not lead: else `F` goes to what that is on (`Tool`), and too far off `hands/press/afar.ts` shows where his reach ends.
- `around(force, at, reach)`: who a sent blow reaches. Without it, sent blows pass the thing by.
- `rest(dt)`: what goes on by itself, healing for one.

## A press

Where the mouse's press already means something (take, ask, give, scoop, home, lift, the torch's seam), that is the short press, and gear has the thing only held past `HELD_S` (`base/press.constants.ts`; `either.ts`, `hands/press/empty.ts`). Else gear answers at once. The living are aimed at only by the piece in his hand.

A use ends when the target gets out of reach by more than `BLOWS.slack`; by the mouse he walks after it, unless it lives. `Hands.halt` ends it wherever he leaves off.

## Sent blows

A chain is `answerers.send(blow)` from inside `hit`, taken up in the next step, `BLOWS.most` a frame (`force.constants.ts`). Pass the blow on (`{ ...blow }`): it keeps who did it, counts a hop, loses strength and ends after `BLOWS.hops`. A full queue lets the weakest go, by bare strength, so a push (cells a second) outranks heat.

## The living

A target with `harms: true` is struck by hand only after a wind-up that letting go calls off (`use.ts`); the core holds to this, not the gear. A sent blow needs none: the first blow had one, or was careless. `hurt.ts` keeps `by` apart from whether it was by hand: a chain of his is his deed, noted smaller (`DEEDS.careless`). Deeds are kept in `deeds/deeds.ts`, by ground and cell (`Deeds.at`), which a sleep does not wipe.

## A new piece

One row in `gear/pieces.constants.ts`: its forces, reach and strength (for a push, cells a second); `charge`, seconds until it is thrown at full strength; `load` if it is borne and thrown (its code reads the row), `always` if never taken off, `spares` if it is not turned on the living. `Gear.wear` puts it on. It acts wherever something answers its force: the press and the `E` key go through `Hands.pickAt`, and `hands/errands.ts` walks him there. Keys 1 to 4 only say which worn piece wins. Her places (`SHIP_PLACES`) are used through `gear/aboard.ts`: `fromShip` turns a piece of hers on a thing with no hand and no press, never on the living, and `strokeOf` gives its blow to who holds it. Her `always` rows are not written into a save.
