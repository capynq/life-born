---
id: LB-131
title: Play-check leftovers: labels late in a run, the ask over the watched world, a tall home card, hover names on the globe
kind: task
status: backlog
priority: P2
size: M
area: [ui]
depends: []
owner:
created: 2026-11-28
done:
---
## Why

## Done when

## Notes
## Notes
- 2026-11-28 From the Milestone 1 play-check (LB-130; screenshots were in `tmp/play1/shots`). Not fixed: a galaxy label with no visible galaxy and overlapping galaxy labels late in a run; civ banners covering planet names; an ask and its toasts covering the watched world and pushing the strip to mid-screen at 1280x800; the home-world card is 768 px tall, so Follow and More sit below the fold at 800; no hover names for countries and cities on the close-up globe (the card portrait has them); a `[?]` tooltip that stays while its button is still visible (keyboard focus) at 1440; a neutron star is a 4 px dot at zoom 406 with no portrait; a click on a hole in a crowded core can pick a neutron star; `}` at the top band gives no feedback; the finder header wraps one word; the canvas is 1281x801; a guide opened over an open look-back window closes second on Esc; below the system zoom an unselected body under the pointer still slides while time runs, and a hole in a crowded core can lose the first wheel notch to a neighbour under the pointer; only three `[?]` guides were opened by hand in the check; the art probe was not re-run after the look-back and card-head layout changes.
- 2026-11-28 Added after the second fix round: the `past` guide picture shows a world with two tiny countries (re-shoot from a world with larger past countries); Help covers the breadcrumb and the pause pill while open (a dimmed modal); nine art-probe offenders at device ratio 2 with UI scale 1.25 (rail eye, card-tab icon, hand emblem, card civ emblem and meter bar, watch-head emblem, civ banners, saved unsave and portrait); `civ-spark` off whole pixels in the `map-view` and `rail` guide shots; after a mouse click in the look-back, arrows step the look-back, not an open guide. Fixed and removed from this list: the guide over the look-back on Esc, the first-notch loss in a crowded core, the name pencil.
- 2026-11-28 From the independent re-check: (1) look-back, countries near a pole show only as a sliver on the limb and their crowns are off the disc, because the globe turns but does not tilt (war save, Caluzu eras 1 to 3: 3, 7 and 4 countries, no crown visible); early eras with one small country show a few pixels round the crown (Aepali 1 and 2, Sathevi 1 and 2): tilt the look-back globe toward the countries, or zoom it. (2) At the top clock a selected star near a screen edge can leave the follow box before the first wheel notch and then never takes the follow. (3) A click in a crowded core can select a neighbour of the star clicked.
- 2026-12-24 Each point checked on today's game (b8d5c48 with LB-144 step B and LB-147). "Mended" is in the patch of this date, not landed yet.
  - Mended: a galaxy name without a galaxy, and peoples' banners over names and share rings: `mapTags.ts` owns the room for both. Banners over planet names inside a system were already gone.
  - Mended: pointing at a country or city on the close-up globe tells its name.
  - Mended: the look-back globe tilts to its countries as well as turning. A people spread over a whole side still has a crown or two near the rim.
  - Mended: a click takes only what is seen under the pointer, so a crowded core no longer gives the neighbour, or a neutron star behind a hole.
  - Gone: a selected star that leaves the follow box at the top clock (four stars near the edges, all followed to the middle); the tall home card (a low card now); the canvas and window size (1281x801 at 1280x800 is one art pixel of cover, nothing scrolls); tips and toasts over the rail at 760 px; the bar's icons over the clock's track at UI scale 1.5 (also at 1024 and 1280 wide); the finder header (one line at 1280); the `[?]` tooltip that stays (gone after a click and after Esc); the `past` guide picture (its countries are large).
  - Gone by the code, not seen: a neutron star's portrait and close-up (`neutronPortrait.ts`, `neutronFrame.ts`); the `late` save holds none.
  - Left: Help over the breadcrumb and the pause pill (a dimmed window with its own close button); `}` at the top band does nothing (the clock's marker already stands in the last band).
  - Not checked: an ask over the watched world at 1280x800 (none was open in the saves I ran); the art probe and `civ-spark`; an unselected body sliding under the pointer; the arrow keys after a click in the look-back.
