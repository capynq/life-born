---
id: LB-86
title: Wording, units and controls
kind: task
status: done
priority: P2
size: M
area: [ui, help]
depends: []
owner:
created: 2026-11-22
done: 2026-11-22 17fc945
---
## Why
Batch F of the 2026-11-22 swarm audit (docs/design/2026-11-22-swarm-audit.md). What the player sees today: Time units are written four ways. 'Saved' and 'Your stars', 'Story' and 'event log', 'Nebulae' and 'Clouds' name the same things, and 'green band' means two things. Key 0 also clears the selection, Enter on a galaxy is undocumented, the close-up chip promises one Esc but needs two, and B saves the planet where Help says it saves the star.

## Done when
- One glossary and one formatter, and Help says what each key really does.
- Rule: A glossary table in docs plus the formatter from C.
- Every item in Notes is fixed, or dropped with a reason written here.

## Notes
Scope: page only, help hashes re-pinned once.

Items (severity, recheck verdict, audit id), each with what became of it:
- medium, confirmed, L17-2+L08-14+L17-3: Time units cased four ways; loss-span text drops the number → fixed: caps in data lines, `Myr` style in sentences, one formatter set in timeScale; a zero loss span reads "at once", the span keeps its number
- medium, confirmed, L17-4: Caps and sentence case mixed inside one card line → fixed: a line is a caps data line or a sentence line, never both (docs/design/2026-11-22-wording.md)
- medium, confirmed, L17-6: Jargon a newcomer will not know: [Fe/H], Z☉, Type Ia, AU → fixed: metals read `× SUN` with [Fe/H] and the tier in a tooltip; AU, Z☉, M☉, Type Ia and standard candle are gone from text
- medium, confirmed, L17-7: "Saved" and "Your stars" name the same panel; card says Bookmark → fixed: Saved, Save and Unsave everywhere; the HUD autosave flash reads AUTOSAVED. Left: src/save/away.ts says "your stars" (save code, out of scope)
- medium, confirmed, L17-8: "Story", "event log" and "log" name one panel and another → fixed: Story is the Codex tab, Dev log the debug panel only; the milestone clears when Story opens. Left: both buttons use the log icon (dev-only)
- medium, confirmed, L17-9: Dive in, Close-up and Zoom back out name the same moves (LB-77) → fixed: Frame selection (Enter), Step out (Esc, Backspace), Zoom; title card reads FIRST ZOOM-IN with a body-neutral subtitle
- medium, confirmed, L17-10: Setting is "Nebulae" in Settings, but "Clouds" on the card and under C → moot: C toggles a planet's cloud layer, not the Nebulae haze, so the names are already distinct; the glossary keeps Clouds and Nebulae apart
- medium, confirmed, L17-11: "Green band" means water in one toast and metals in the legend → fixed: green ring is the P marker (legend swatch now grass), habitable zone is the water band, Rocky-world band is the metals band
- medium, confirmed, L17-12: "Gas & dust", "Gas clouds" and "GAS CLOUD" name one body → fixed: Gas cloud in the legend, card, HUD and help
- medium, confirmed, L17-19: Decorative layers are as bright as real orbits; no shared dim rule → parked: one shared dim level is a render change with its own pixel re-pin; moved to LB-85
- medium, confirmed, CARD-8+L17-5: Metals and mass named several ways; strip shows 0.0 for pristine → fixed: strip cells read <0.001 for pristine; metals and mass use one name each (SUN, × SUN)
- medium, confirmed, L13-4: B on a planet card bookmarks the planet, while help says it saves the star → fixed: help says B saves the selected body; the card button is Save or Unsave
- low, confirmed, L17-1: Speed uses both "x" and "×" across HUD, Settings and help → fixed: × for speed in the HUD, controls, tips and help
- low, confirmed, L17-13: Kind and stage names disagree for white dwarfs and pulsars → fixed: the stage line is dropped when it repeats the kind
- low, partly true, L17-14: "System" and "star" name one object; blocked-dive tip names a star → fixed: the blocked Enter tip reads "Select a body or galaxy first"; Back to system labels no longer exist
- low, partly true, L17-15: Hotkey hints use three separators and two bracket styles → fixed: Label (Key) for controls, ` · ` for clauses, via keyTip
- low, confirmed, L17-16: Four icon-only close buttons have no tooltip; pill aria differs → fixed: card, help and settings close buttons have tips (the Dev log close uses a native title); the pause pill names Space
- low, confirmed, L17-17: Disabled Story rows, name and slider give no reason → fixed: disabled Story rows, a gone star's name and the Dev log rows say why; the ended slider already did
- low, confirmed, L17-20: Symbols ☉, ○ and ┄ fall outside the pixel font → fixed: ☉ ○ ┄ ◀ ▾ ▸ ← → ★ ◆ replaced by in-font words and marks
- low, partly true, L17-21: HUD lines may cut off with an ellipsis; focus line drops names → fixed: HUD lines still fit (no ellipsis measured); the focus line keeps `BARRED SPIRAL`
- low, partly true, L17-23: Dash, period and button-style drift across text → fixed: no em dashes, no trailing periods in empty states, `Skip tips`
- low, confirmed, L17-24: Number formats differ within the planet card → fixed: two significant figures for radius, mass and orbit; the year line is always EARTH YEARS
- low, confirmed, L17-25: Idle tour caption says move the mouse; any key also takes over → fixed: tour caption, Settings tip and help say "move the mouse or press a key"
- low, confirmed, L17-26: Stats line shows "STEP" with no explanation → fixed: Stats reads FRAME TIME in ms
- low, partly true, L17-27: Era and panel names differ between title card, Story and Timeline → fixed: one era table (ERA_TITLES) feeds the HUD, title card, timeline and toast; the panel is Timeline
- low, confirmed, L17-28: Help key "Space ×N" does not match the HUD readout "Space ×1.3" → fixed: the help key reads SPACE ×1.3, as the HUD does
- low, confirmed, CARD-10: Two minus glyphs on the same card set → fixed: one minus glyph on the temperature row
- low, confirmed, CARD-11+L17-22: Singular and rounding slips in spin and mass lines → fixed: "1 second", "once a second"; mass reads `MASS 8.2 SUN, AS A STAR`
- low, partly true, L16-6: Card's star words count different kinds → fixed: the mass line reads STELLAR MASS and the outer-halo line counts MEMBERS, each with a tip
- low, partly true, L10-13+L16-10: Galaxy glosses claim arms and mergers the sim does not measure (LB-36) → fixed: glosses moved to a tooltip and claim only what is measured; a spiral reads as a disc until LB-36
- low, confirmed, L07-1: Key 0 also clears the selection and follow; Help says only "reset view" → fixed: help row `0` says it also clears selection and follow
- low, confirmed, L07-2: Enter on a galaxy starts a follow flight; Help's Enter row never mentions galaxies → fixed: the Enter row says a galaxy is flown to and followed
- Done in 17fc945: 29 fixed, L17-10 moot, L17-19 moved to LB-85. Verify: full 2,248 / 3 skip / 1 timing-only (galaxy-centre, passes alone); build OK.
