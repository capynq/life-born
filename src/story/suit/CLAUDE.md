# The pieces of his suit

What he can put on over the white suit, one of each `Kind`: the glass (the night-eye mask), the cloth (the gust cloak); the back and the boots have none yet. No page, no number, no word: one sees it on him, on the things about him, and in the hologram of Q.

## What must stay true

- He stays the same small white figure. A piece is drawn over the drawing he has: `look/small.ts` and `look/smallCloak.ts` on the letters of the small one, `look/near.ts` and `look/open.ts` on the limbs of the near one, from every side, as he walks, lies, climbs and swims.
- E puts on what lies before him, and what he wore of that kind lies there instead (`wear.ts`). The mask comes off by E held for `DOFFS.holds` seconds with nothing else before him, or by the left button held on himself as long without moving, a ring filling round the drawn key or mouse (`doff.ts`, `look/doffing.ts`); never by a tap or a click, which is a shake of his head, nor by a pull for a leap, taken back or not.
- What nobody finds by himself is told, one key at a time (`hints/`): the mask off as soon as villagers flee from him and the first time he wears it, the second press of Space until he has sailed twice. While hunters are at him nothing is told that is not about them.
- `Suit` (`suit.ts`) holds all of it and saves it in optional fields of the gear. A piece left somewhere lies there for good (`lies.ts`). A world left is no loss: what he once wore is remembered (`wore`), so nothing offers him a second one.
- Nothing by chance: all of `offer/` and the wind go by `hash` of the universe, the world and the spot.
- `calm`: the cloth leans with the wind and does not flutter. Nothing else of the suit moves faster than a look out of a door (2.6 s).
- Look pieces are baked in steps (`thought/ready.ts` for the pictures of the wish); the open canopy as one drawing (`look/baked.ts`), the near mask by a table of its face (`look/near.ts`). Measured in Chrome, painted with and without: both on him 0.15 to 0.2 ms a frame, the open canopy with the mask 0.25 to 0.4, from afar under 0.1.

## The mask

- `mask/asOne.ts` is a hunt of its own kind: they come, go round him and smell at him, then go beside him, and lie down where he stays. What gives him away is a `Slip`: fire or a lamp, haste, his bare face, their hunger, a blow. He has one pace only, so haste is running off while they smell at him, and later a leap. Only a pack with one of them near him (`KIN.sees`) joins him; elsewhere a hunt goes on. When they doubt him one sees it: a step back, hackles up, ears laid back, for `TURNS.s` seconds, in which all but a blow can be made good. Then they are on him, and not fooled again that night (`Pack.seen`).
- What he lays down for them feeds them as ever (`hunters/tools/food.ts`).
- `mask/dread.ts` is a `Threat` like the others of `danger/`, so a village runs in, bars its doors and forgets as it always does; `mask/peeps.ts` are the eyes between the boards. The mask off, it is over in seconds.
- `mask/sight.ts`: the dark of the evening has more light left and few colours, laid by `evening/paintEvening.ts` in the same pass.

## The cloak

- `cloak/sail.ts`: a second press of Space in the air, held, opens it, by the mouse a second click held (`cloak/second.ts`); let go, it closes. A leap with the key held on stays a plain leap. How far it takes him is the pull of the world, its wind (`cloak/wind.ts`, slow gusts, more under a storm), its patches and its tears. No air, no sail. The cloth shows the wind before he leaps (`cloak/drape.ts`).
- The camera stays on him while he hangs there (`leap/springs.ts`, `eye`).
- `cloak/tear.ts`: a hard landing and fire. Where his suit is mended, so is the cloak (`hurt/care.ts`).

## Where they come from

- `offer/reach.ts`: what can be had on the first three worlds with ground of this star. One of the two always can: where there is neither den nor wreck nor village, the staff of a dead hunter stands on dead ground.
- `offer/first.ts`: which one this universe offers first, and which deed earns the cloak: a gift, or something bad turned from them (three gifts to one village do too). Neither before his first mending; the second after the first, or by another star.
- `offer/found.ts` lays the mask by the den, a wreck, or where a hunter died; `offer/given.ts` has one of the village bear the cloak to him (`village/meet/giving.ts`) and each other village that likes him sew its patch.
- The wishes `mask` and `cloak` (`wish/wishes.ts`) come where one lies in his sight, or where a village would give it.

## To look at it

`&suit` puts both beside him, with `&line` he can put them on at once; `&dusk` for the hunters, `&river` for water to cross. Tests: `story-suit*.test.ts`.
