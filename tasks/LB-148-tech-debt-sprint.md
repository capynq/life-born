---
id: LB-148
title: Tech debt sprint
kind: task
status: doing
priority: P1
size: L
area: [render, app, ui, scripts, tests]
depends: [LB-147]
owner: claude
created: 2026-12-24
done:
---
## Why

Owner: "reorganize our code structure, to keep it solid and encapsulated ... no more than few files in single directory, and it should be unified and kept in some generic methods ... more deterministic rules on amount of code and methods used per file, on bad practices usage, find some way to simplify navigation by project for agents". Approved on 2026-12-24 with all six parts: "Start after those" (after LB-147 and step B1 of LB-144). All other work pauses while it runs.

Measured before it (24 Dec): 312 files lie flat in `src/render`, 270 in `src/ui`, 229 in `src/app`, 521 in `tests`; 65 functions over 80 lines, 26 over 120 (longest 398); 142 functions with more than 7 parameters; 25 files with more than one class; 147 of 343 per-frame functions allocate (a script's count, not checked by hand).

## Done when

- [ ] **Folders:** at most about 12 files directly in a folder, by concern, each folder with a small public face; tests mirror `src`. Pure moves by script, in commits of their own.
- [ ] **Shared methods:** one version each of the maths helpers, growing arrays, caches that drop the oldest, plurals and numbers, page elements. In sim code only where the result is the same bit for bit.
- [ ] **Rules in `bun run check`:** 12 files a folder, 80 lines and 7 parameters a function, 25 functions and one class a file, nesting 4, no wall clock or `Math.random` in sim code. What breaks a limit today stands on a list that can only shrink.
- [ ] **Stability:** an error in the worker or in one phase of a frame no longer stops the game; queues of a hidden tab are capped; the page's storage returns what was last written; a lost canvas comes back; failed saves are told again.
- [ ] **Speed:** the pick snapshot and the worst per-frame functions reuse their memory. An allocation profile and a soak of some hours before and after; no scene slower.
- [ ] **Navigation:** a local search index for agents (no outside service, no new dependency) and a generated map of the folders; the area notes name the new paths.
- [ ] The look, the sim (all goldens) and saves are unchanged.

## Notes

Order: folders first, then the rest on the new paths. Haiku does the scripted moves, Sonnet the logic and the reviews. Each commit passes the full tests.
