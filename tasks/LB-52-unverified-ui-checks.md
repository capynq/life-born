---
id: LB-52
title: Browser checks for the UI changes nobody looked at
kind: task
status: done
priority: P3
size: M
area: [ui, render]
depends: []
owner:
created: 2026-11-21
done: 2026-11-26 2218205
---
## Why

Several changes from the afternoon list were never checked by eye: the release hint after Let go, the Show where glide, the 5 s name hint, the hidden-tab red-giant story, the autosave toggle and Forget button, and the collision flash at close zoom.

## Done when

- Each item has a browser shot and a verdict.
- Codex leftovers from LB-1: a saved-body toast and Story row seen live, the new-entry dot on the Codex button, at least five Saved rows fitting before the list scrolls, and the Codex at 1024x768 after the last fix round.
- Also checked: the companion light on night sides (it reads as speckle), focus switching that once showed 30 of 36 frames off-canvas (not reproduced), and faint dotted arcs at the frame edges.

## Notes

- Source: morning questions file, afternoon check-in (unverified by eye) and the 2026-11-18 open decisions (companion light, focus switching).
- 2026-11-26 Browser checks (look52, headless Chrome at 1280x800 and 1024x768; shots in the job tmp look52/shots):
  - OK: the release hint (now "Unsave", 17fc945), Show where glide, the 5 s name hint, autosave toggle and Forget, the collision flash at close zoom (injected; a bounded disc, no wash), the saved-body toast, Story rows for saved bodies, the Codex new-entry dot.
  - Fixed here: five Saved rows before scroll, and toasts under the open Codex.
  - Looks: the companion light on night sides reads as a faint lit wedge, not speckle (the speckle is dithered clouds at the terminator); the dotted arcs at frame edges are the dim habitable band and orbit rings.
  - Not reproduced: focus switching off-canvas (0 of 32 frames for the followed target).
  - Hidden tab: a giant phase that falls entirely inside the hidden window gets no Story row (Flag.Giant is read from frames). Kept as is: logic over story log, the card is true.
  - Moved to LB-99: the onboarding hint is clipped under the open Codex at 1024x768; the FIRST ZOOM-IN title card overlaps the PAUSED pill; the Welcome card still says "resumes at 1x, not the 64x" after LB-118.
