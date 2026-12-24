# HUD and UI

DOM HUD, help, settings, feed, toasts and cards. New settings go in `settings.ts` (optional field, default, control; stored only when it differs).

## URL params (`params.ts`, `src/save/boot.ts`)

- `seed`, `speed`, `autobang`, `debug`, `threads`, `resume=0`, `director=0`. `speed` takes a multiplier and snaps to the nearest clock stop.
- Universe options: `fate=lambda|freeze|crunch|rip`, `world`, `voids`, `spin`.
- Labs: `lab=bench|profile|gravity|stellar|systems|planets`.

## Clock

- The player picks years per second on one track of 28 stops in four bands (Orbits 3 months to 5 yr, Peoples 10 to 500 yr, Stars 1 to 250 kyr, Galaxies 694 kyr to 180 Myr, the nine old multipliers; default 2.8 Myr, today's 1x). `[` and `]` step a stop, `{` and `}` jump a band (`docs/design/2026-11-25-years-per-second.md`).
- The control has one width in every state: lag, an open ask, the hold and their pace show as one mark in a kept slot, the words in its tooltip.
- Below 1 kyr/s the age reads in whole years, below 1 yr/s in months.
- The hold rules are in `src/app/CLAUDE.md`.

## The low card

What is selected shows on one card on the bottom bar: a people, a world, a star, a pair, a galaxy, watch mode, a question and the settings. A row of picture keys (star, worlds, shield, moons) replaces tabs. A star's swarm takes the place of its story, which then heads the panel behind "more" (`besideSwarm`). A question is `askCard.ts` with `src/app/askDesk.ts`; watching is `lifeCard.ts` and `lifeTrack.ts`; the rail is `civRail.ts` with `rail*.ts`. Numbers in words go through `formatCount.ts`, `timeScale.ts` and `describeFormat.ts` (grouped from 1,000, trillions from 1,000 billion).

## Tips and toasts

Both stand in one column (`.notices`), the tip lowest, under every window and at one place with or without a card. `Hints` owns whether the player wants tips (`lifeborn.tips`, apart from the basics being known, `lifeborn.onboarding`): ask `hints.on` before a new tip, and never for an answer to something the player did. A tip shown once keeps its own key, not marked while tips are off; `onShowTips` in `main.ts` brings every one back. The line that says how to begin is no tip: it stands before every Bang, in quiet mode too. Words, one line each, are in `tips.constants.ts`.

## Pictures

- Button icons are 10 x 10 letter grids in palette tones (`icons.constants.ts`, `iconTones.constants.ts`).
- The clock track is a painted strip, one picture a band and one dot a stop (`clockStrip*.ts`); the dots belong to the slider, the pictures are band buttons, names in tooltips and labels.
- Every story row has a 21 x 21 scene from `scenes/`, painted one step a turn and cached.
- Shields: a charge from seed and civ id (`shieldCharge.ts`, 60 drawings in `shieldCharges.constants.ts`), a shape from the home world's kind or a torn banner for a breakaway, a gem once among the stars, grey and cracked when gone; `shieldImage.ts` caches by look. Origins come from `civRows` and, for ended peoples, the `civEpitaphs` columns parent, slot, ice and stars.
- Portraits are painted by `faces/` in slices (clothes follow the map hue, as the shield does) and shown by `civPortrait.ts`, still while paused or under reduced motion.
- Star faces on cards use the map's own surface (`starFace.ts`); black hole and neutron star words are `remnantWords.ts`.
- A world's picture in the card's row carries its station (top left) and its colony (bottom right): `stripWorks.ts`, looks in `stripWorksRule.ts`, laid over the picture so that the row keeps its width. The words for works under the pointer are in `worksText.ts`.

## Rare things in the finder (LB-144)

Under the galaxy rows the finder (G) has a tile for each rare kind there is now: names, tips and first-toast words in `rareKinds.constants.ts`, pictures in `rarePicture.ts` (the game's own painters, made a slice a frame, ahead with the panel closed), the bar that steps through a kind in `rareStep.ts`, rules in `rareList.css`. The words of a pointed or chosen tile stand in the heading line, not in a tooltip, which would cover the row above. The bar is up during play, so it takes no key from the page: only its own focused buttons hear the arrows. It closes when the selection leaves the body it went to, not when that body stops being rare. A new kind is a name here and an entry in `src/app/rare/rareKinds.ts`.

## Guides

Every `[?]` button has a guide: `guides.ts`, words in `guideText.ts`, pictures in `public/guide` shot by `bun run guide-shots` (see `scripts/CLAUDE.md`). Re-shoot after changing a window a guide shows; `tests/guides.test.ts` checks each has a guide, a picture and words.

Help text is pinned: see `.claude/rules/tests.md`.
