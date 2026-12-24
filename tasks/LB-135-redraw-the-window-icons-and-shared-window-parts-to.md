---
id: LB-135
title: Redraw the window icons and shared window parts to match the bottom bar
kind: task
status: review
priority: P1
size: L
area: [ui]
depends: []
owner: claude
created: 2026-12-23
done:
---
## Why

Owner, 2026-12-23: "some UI icons we made earlier are looking much less detailed than what you did in that session. Let's update all of them in complex with common windows blocks so be consistent."

## Done when

- Every small icon in the windows (civilisations, eras, world events, card, traffic, glyphs) is drawn in the bar icons' tones and light, one drawing for one idea across bar and windows.
- No text sign stands in for a picture (the times sign on a close button, star, up and down marks, arrows).
- Window frame, heading, tabs, buttons, choices, meters, rows and `[?]` are one set, used by every window.
- `artProbe` lists nothing at ratios 1 and 2; guide pictures shot again; before and after shown to the owner.

## Log

- 2026-12-23 Started. Old set: 25 civilisation, 8 era, 10 world event and 36 card icons, 9 x 9 in a palette of their own (`PAL` in `src/ui/civIcons.ts`).
- 2026-12-23 Owner: "You can totally simplify and redraw layout as one of the options so we can make game more enjoyable". Layout options are drawn as pictures first; the owner picks before any window is rebuilt.
- 2026-12-23 Two layouts drawn, A tidy and B bolder. **Owner: "build recommended", so B**: one low card on the bottom bar for whatever is selected, a rail of flags, the right side open. Pictures and notes: `docs/design/2026-12-23-low-card/`. It replaces the card's World and Civilisation tabs with a row of pictures (star, worlds, shield, moons).
- Build order: view centre above the card; the rest of the icons; settings and shared parts; the low card for a people and a world, then star, hole, moon, galaxy, cloud and rogue; rail of flags; watch mode and questions in the card; guide pictures.
- 2026-12-23 Rail, top line and settings built, reviewed and corrected; the view is centred on the free part above the card (`src/app/viewRoom.ts`). Not committed. Left: the low card's last fixes, watch mode and questions inside the card, guide pictures.
- 2026-12-23 The low card is built for every kind; under review. The question and the watch life line are moving into it.
- 2026-12-23 Questions and watching live inside the low card (`askDesk.ts`, `askCard.ts`, `lifeCard.ts`, `lifeTrack.ts`); the old ask panel and watch strip are deleted; text signs are pictures. In review; then the four weak icons, guide pictures, and "watch strip" in CLAUDE.md and the handoff.
- 2026-12-23 Review of questions and watching: ten faults, all fixed; the four weak icons redrawn. Open: artProbe at ratio 1.5, a card for each star of a pair, guide pictures, docs.
