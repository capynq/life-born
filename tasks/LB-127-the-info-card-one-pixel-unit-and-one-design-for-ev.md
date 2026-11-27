---
id: LB-127
title: The info card: one pixel unit and one design for every picture
kind: task
status: review
priority: P1
size: M
area: [ui]
depends: []
owner: claude
created: 2026-11-27
done:
---
## Why

The owner (2026-11-27): "make sure all the ui in the body info card is designed consistent and in the same high enough resolution". An inventory of the card found one art pixel shown at anything from 1.00 to 5.14 CSS px on the same card, many of them fractions and some stretched unevenly: portraits and strip slots at 3.00, the orbit band at 3.15, the 9x9 icons at 14, 16, 18, 22, 24, 27 and 30 px by selector and state, the 7x8 civ emblem stretched to 36x36, sparklines at 1.00. The portraits and strip ignore the UI scale setting (an inline size beats the stylesheet). Style differs too: the planet portrait is boxed and the star is not, some pictures are dithered and some are smooth gradients, borders are 1 or 2 px with ad hoc colours, and ladder state is shown by icon size.

## Done when

- Every picture on the card shows its art at one whole number of CSS px per art pixel (2 at UI scale 1), with square pixels, sized from one constant; a test fails on a hand-typed size or a fractional ratio.
- Procedural pictures are re-rendered with more art pixels (portraits about 72, strip slots about 21, a larger emblem), and gain real detail.
- One portrait treatment, one rendering style, border tokens, one icon row layout and one ladder language across every kind and tab; the card scales as a whole at UI scales 1.25 and 1.5.
- The hand row's layout and state defects from the browser pass (LB-8 note of 2026-11-27) are fixed.
- Judged on real screenshots of every kind and tab; the `[?]` guide pictures are re-shot afterwards.

## Notes

- 2026-11-27 builder card1 started (page only). It first makes a contact sheet of the card at units 1, 2 and 3 to confirm the pick of 2. The share bar for the galaxy card (LB-124 polish) lands from another builder in its own module; the guide fix round and re-shoot follow both.
- 2026-11-27 landed. Unit 2 (confirmed on a sheet of units 1, 2 and 3 sent to the owner): `--card-unit = floor(2 x scale x dpr) / dpr`, one CSS rule sizes every picture from its art size. Portraits 48 -> 72 art px, strip 14 -> 21, sprites all 18 px (were 14 to 30), head emblem drawn at 14x16, sparklines at the unit; stars gained granulation, the hole ring is centred. One frame, dither everywhere, `--line-frame` / `--line-rule` / `--attn` tokens, one `.card-row`, one `CardLadder` (underline for now, dim for not yet). Hand fixes: height held under the pointer (was -85, -38, -23 px over 5 s), waiting state while pending, temperature eases, water told once. Card update 0.287 -> 0.342 ms. Full suite 3,289 pass; trace unchanged; no pins.
- Left: the budget after a reload with a pending command still overstates until it lands (needs a field in the saved `hand` page state); the hole ring is small and dim; a binary shows one star; the galaxy card's top picture is a sparkline; the moon card was not shot; with the pointer away the card still drops 165 px once when "Done" closes; at device ratio 1 and UI scale 1.25 the pictures do not grow. Other windows break the unit rule (rail emblem 21x24 for 7x8 and 14 px icons, saved list 48-art portraits in 30 px, watch strip icons at 14, 18, 22 px, map banners 11x12 emblems and 13 px icons, the map share strip; codex, dock, settings, finder, story and toasts not checked). Guides to re-shoot: world, world-hand, civ, star, galaxy, hole.
- 2026-11-27 second pass landed: the whole HUD on the unit (rail emblem drawn at 14x16, icons 18 px, saved rows at 21 art, watch strip icons all 18 px and an area line in whole pixels, banners and share strip emblems square). At UI scale 1.25 the HUD had nine pixel ratios and now has one. Card: galaxy portrait (morphology and member stars; the sparkline moved into History), moon portrait, both stars of a binary in one frame, the hole's whole ring over a lensed sky, the Done box folds over 280 ms (was one 165 px step), the pending cost survives a reload (`PageState.hand.pending`, unit-tested only). Full suite 3,301 pass, LONG 6 pass, trace unchanged.
- Left: the galaxy portrait was tuned on one elliptical (other types on synthetic stars only); a feeding hole at 21 art is a smudge; rail rows are about 2 px taller; the welcome panel ignores the UI scale; glow shadows and the phone font size are not tokens; no browser reload check of the pending budget; ask, toasts and the map share strip were not on screen in the shots. Every guide picture is stale until the guide round's re-shoot.
- 2026-11-27 Whole-pixel pass landed: rounded line heights and spacing tokens, no percentage centring on the dock and watch strip, `scripts/artProbe.ts` (ratios 1, 1.5, 2 x UI scales 1, 1.25, 1.5). Full suite 3,311 / 3 / 0, build green; judged on a re-shoot (fonts served) of the rail, card and dock: the look holds. Left: (a) odd device-pixel units (ratio 1.5; ratio 1 at scale 1.5; ratio 2 at 1.25): 9-art icons half a device pixel off vertically, needs a per-row parity design; (b) the guide shoot still names `civ-spark` at y .5 on rail rows (map-view, rail, saved, story, timeline) and x .5 in dock-watch; (c) the probe hides toasts, hints, the breadcrumb and the speed pill and never opens the ask panel. Guides are re-shot after the clock patch (LB-128).
