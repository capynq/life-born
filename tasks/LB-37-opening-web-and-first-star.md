---
id: LB-37
title: Opening: check the web threads and first-star glow in a browser
kind: bug
status: done
priority: P3
size: S
area: [opening, render]
depends: []
owner:
created: 2026-11-21
done: 2026-11-26 3e42cae
---
## Why

Opening2 shipped faint web threads, so the open question is whether they read as threads and whether the first star brightens.

## Done when

- A shot at first light shows whether the threads read as threads and whether the first star brightens.
- Fix only what fails, and re-pin pixel tests on purpose.

## Notes

- Source: woolly plan, "Opening weak spots" (G2f) and the opening2 notes.
- 23 Nov: the threads ran in every era and showed as a repeated straight-line web in empty late views (owner report); 45339f2 limits them to the dark ages with a 3 s fade at first light. What is left here: whether they read as threads in the dark ages.
- 26 Nov (fate26), seeds 1 and 2, dark ages at 8, 20 and 32 game-s and first light at 35 to 36 game-s (`out/p1`, `out/p2`). First star: yes, it brightens. The 7x7 mean around it (sum of RGB) goes 189 to 328 at 1.5 s, 206 at 3 s, 101 at 5 s and settles at 77; seed 2 gives 291, 367, then 84 (`out/p1/first-1500.png`). Threads: too faint. At THREAD_CAP 0.1 they only read as threads at 5x brightness (`out/p1/dark-t20-amp.png`); at normal brightness the web is near invisible (`out/p1/dark-t20.png`). Raised THREAD_CAP to 0.16: faint filaments that read as a web (`out/p1c/dark-t20.png`); 0.25 was too hard, angular constellation lines (`out/p1b/dark-t20.png`). Re-pinned `cosmos-opening` cloud rgba: normal zoom 0.5 1614125794 to 1349185353, normal zoom 0.9 1249158035 to 273070473 (pixels, zoom 1.6 and vivid unchanged).
