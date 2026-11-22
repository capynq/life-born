---
id: LB-86
title: Wording, units and controls
kind: task
status: backlog
priority: P2
size: M
area: [ui, help]
depends: []
owner:
created: 2026-11-22
done:
---
## Why
Batch F of the 2026-11-22 swarm audit (docs/design/2026-11-22-swarm-audit.md). What the player sees today: Time units are written four ways. 'Saved' and 'Your stars', 'Story' and 'event log', 'Nebulae' and 'Clouds' name the same things, and 'green band' means two things. Key 0 also clears the selection, Enter on a galaxy is undocumented, the close-up chip promises one Esc but needs two, and B saves the planet where Help says it saves the star.

## Done when
- One glossary and one formatter, and Help says what each key really does.
- Rule: A glossary table in docs plus the formatter from C.
- Every item in Notes is fixed, or dropped with a reason written here.

## Notes
Scope: page only, help hashes re-pinned once.

Items (severity, recheck verdict, audit id):
- medium, confirmed, L17-2+L08-14+L17-3: Time units cased four ways; loss-span text drops the number
- medium, confirmed, L17-4: Caps and sentence case mixed inside one card line
- medium, confirmed, L17-6: Jargon a newcomer will not know: [Fe/H], Z☉, Type Ia, AU
- medium, confirmed, L17-7: "Saved" and "Your stars" name the same panel; card says Bookmark
- medium, confirmed, L17-8: "Story", "event log" and "log" name one panel and another
- medium, confirmed, L17-9: Dive in, Close-up and Zoom back out name the same moves (LB-77)
- medium, confirmed, L17-10: Setting is "Nebulae" in Settings, but "Clouds" on the card and under C
- medium, confirmed, L17-11: "Green band" means water in one toast and metals in the legend
- medium, confirmed, L17-12: "Gas & dust", "Gas clouds" and "GAS CLOUD" name one body
- medium, confirmed, L17-19: Decorative layers are as bright as real orbits; no shared dim rule
- medium, confirmed, CARD-8+L17-5: Metals and mass named several ways; strip shows 0.0 for pristine
- medium, confirmed, L13-4: B on a planet card bookmarks the planet, while help says it saves the star
- low, confirmed, L17-1: Speed uses both "x" and "×" across HUD, Settings and help
- low, confirmed, L17-13: Kind and stage names disagree for white dwarfs and pulsars
- low, partly true, L17-14: "System" and "star" name one object; blocked-dive tip names a star
- low, partly true, L17-15: Hotkey hints use three separators and two bracket styles
- low, confirmed, L17-16: Four icon-only close buttons have no tooltip; pill aria differs
- low, confirmed, L17-17: Disabled Story rows, name and slider give no reason
- low, confirmed, L17-20: Symbols ☉, ○ and ┄ fall outside the pixel font
- low, partly true, L17-21: HUD lines may cut off with an ellipsis; focus line drops names
- low, partly true, L17-23: Dash, period and button-style drift across text
- low, confirmed, L17-24: Number formats differ within the planet card
- low, confirmed, L17-25: Idle tour caption says move the mouse; any key also takes over
- low, confirmed, L17-26: Stats line shows "STEP" with no explanation
- low, partly true, L17-27: Era and panel names differ between title card, Story and Timeline
- low, confirmed, L17-28: Help key "Space ×N" does not match the HUD readout "Space ×1.3"
- low, confirmed, CARD-10: Two minus glyphs on the same card set
- low, confirmed, CARD-11+L17-22: Singular and rounding slips in spin and mass lines
- low, partly true, L16-6: Card's star words count different kinds
- low, partly true, L10-13+L16-10: Galaxy glosses claim arms and mergers the sim does not measure (LB-36)
- low, confirmed, L07-1: Key 0 also clears the selection and follow; Help says only "reset view"
- low, confirmed, L07-2: Enter on a galaxy starts a follow flight; Help's Enter row never mentions galaxies
