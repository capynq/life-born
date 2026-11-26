---
id: LB-37
title: Opening: check the web threads and first-star glow in a browser
kind: bug
status: doing
priority: P3
size: S
area: [opening, render]
depends: []
owner: claude
created: 2026-11-21
done:
---
## Why

Opening2 shipped faint web threads, so the open question is whether they read as threads and whether the first star brightens.

## Done when

- A shot at first light shows whether the threads read as threads and whether the first star brightens.
- Fix only what fails, and re-pin pixel tests on purpose.

## Notes

- Source: woolly plan, "Opening weak spots" (G2f) and the opening2 notes.
- 23 Nov: the threads ran in every era and showed as a repeated straight-line web in empty late views (owner report); 45339f2 limits them to the dark ages with a 3 s fade at first light. What is left here: whether they read as threads in the dark ages.
