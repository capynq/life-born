---
id: LB-130
title: Milestone 1 play-check: a fresh universe from the bang to 60 game-minutes in a real browser
kind: task
status: review
priority: P1
size: M
area: [ui, qa]
depends: []
owner:
created: 2026-11-27
done:
---
## Why

Milestone 1 (docs/milestone-1-playable.md, items 8 to 10): nobody has played the whole build end to end since the views, the clock and the powers landed, and the production build has never been played.

## Done when

- A fresh universe is played from the bang to about 60 game-minutes in headless Chrome at 1280x800 and 1440x900: no page errors, no window under another, and select, zoom, follow, card tabs, the clock, watch mode, look back, the powers, and saving and loading a file all work.
- Frame time is measured in the close-up of a home world and on the galaxy map with 15 or more civilisations.
- The production build boots and plays without dev hooks.
- Every finding is fixed or filed with a priority.

## Notes
- 2026-11-28 **Play-check done** (seed 2, fresh, 6 gravity threads, headless Chrome, 1280x800@1 and 1440x900@2; 130 screenshots in `tmp/play1/shots`). No blocker. 0 console errors, 0 page errors and 0 failed requests, dev and production. Played to about 74 game-min: bodies 1,927 / 3,037 / 3,961 at 20 / 40 / 60 game-min, 22 civilisations alive at 74. Frame times (headless, indicative): galaxy map with 17 civilisations median 16.7 ms, p95 33.3; close-up Countries median 16.7, p95 16.7; watch mode with the strip median 16.7, max 50. Sim at the default clock 27.8 to 30 steps a second at 74 game-min. Save and load of a file identical (1.04 MB at 74 game-min). The production build boots and plays, with no dev hooks. Only three `[?]` guides were opened by hand.
  - **Major, being fixed:** (1) wheel zoom on a selected star that is not followed drifts off the pointer while time runs; (2) Esc with a power preview open drops the follow and flies out instead of closing the preview; (3) Settings sits over the breadcrumb and the pill, see-through; (4) Countries view paints nothing on a home world whose oceans were delivered by impacts (Zathezar d: 3 countries, 100 towns, two crowns and no colour).
  - **Minor, the cheap ones being fixed:** old "At 1x" wording in the fate picker and an empty HUD box before the bang; the empty dock mark slot looks like a missing icon; the look-back window changes width per chip; stale tooltips after a card or finder closes; "0 mo" on a paused age; a card id wrapping to a second line; no hover names on the close-up globe; an empty gap on the card after committing Warmer.
  - **Minor, filed here, not being fixed now:** a galaxy label with no visible galaxy and overlapping galaxy labels late; civ banners covering planet names; an ask and its toasts covering the watched world and pushing the strip to mid-screen at 1280; the home-world card is 768 px tall so Follow and More sit below the fold at 800; a neutron star is still a 4 px dot at zoom 406; a click on a hole in a crowded core can pick a neutron star; `}` at the top band gives no feedback; the finder header wraps one word; the canvas is 1281x801.
- 2026-11-28 **Fixes landed (176d5d3):** all four majors and the cheap minors; full suite 3,390 pass, build green. (1) Wheel: a selected star or hole takes the follow on the first notch; drift per notch 142 px before, 0 after (default clock and paused). Side effect: the wheel zooms about the selected star, not toward the pointer, and Esc gains a stop-follow step. (2) Esc closes an open power preview first. (3) Settings and Help are solid and sit below the top band. (4) The Countries view was never blank: all 1,374 owned cells were painted but read as terrain; it now outlines every country, draws a plain sea and a flatter fill, and keeps a country whole as a tint where its land is drawn as water. The Countries view hides life blooms and the civ tint on purpose (owner may flip). Leftovers moved to LB-131. Handed to the owner for their own play.
- 2026-11-28 **Smoke of the merged tree (6a26e96):** 0 console errors, page errors or failed requests; `LONG_GOLDEN` passes. Holds: Esc closes only a preview; Settings is solid and clear of the top band; Countries reads as a political map on 7 worlds in the close-up; all 18 guides open and step, every picture loads. Found, being fixed in a second round: (1) look-back faces draw as plain ocean with no countries or crowns on the first 7 of Hasavi's 14 eras (regression from 176d5d3); (2) at 180 Myr/s a selected star still leaves the screen at notch 2 and never takes the follow; in a crowded core a neighbour under the pointer keeps the wheel for 4 notches (star slides 440 px); (3) the Settings guide closes with Settings on any mouse click inside it; (4) Esc closes a preview before a window opened over it; `/` over the look-back opens Help; (5) the name pencil sits at .44 px; a card portrait in Countries can still read as desert; guide popovers clip wide highlights and the ask text. Help still covers the breadcrumb and the pill while open (a dimmed modal; left as is).
- 2026-11-28 **Second fix round landed (e1fabe6):** suite 3,402 pass, build green, no pin moved. The look-back globe was not losing paint: it spun a full turn every 24 s and past countries sit on one side; it now faces them and sways only while every crown stays on the disc (Hasavi's 14 eras at both sizes: country ink and every crown in every sample). Below the system zoom a selected body takes the follow on the first notch even with a neighbour under the pointer (follow on notch 1 at 2.8 Myr/s, 180 Myr/s and 1 kyr/s, plain and in a crowded core). A click inside a guide no longer closes Settings or the look-back; Esc closes the top window before a preview; the sand country colour is lavender (owner may revert, `COUNTRY_HEX` in `src/render/worldInk.ts`). This round was checked in its builder's browser, not by a second independent smoke. Handed to the owner.
- 2026-11-28 **Independent re-check on 8649d10** (not the builder): wheel on a click-selected star at 180 Myr/s and 2.8 Myr/s, sparse and crowded core, both sizes, 12 runs: follow taken on notch 1 every time, 0 px jump at the wheel, never off screen; `wheelDriftProbe --only star --clocks fast` three times: maxJump 0, follow star, never off. `LONG_GOLDEN` 9 pass on 8649d10. 0 console or page errors. Look-back on Aepali, Sathevi and Caluzu (40 eras): every era with countries shows country colour except polar ones, filed on LB-131. Still open: a star that has drifted out of the follow box before the first notch (near a screen edge at the top clock) does not take the follow.
